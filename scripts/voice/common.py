"""The Long Quiet — shared helpers for the voice pipeline (no torch here, so any env can import it).

Paths, text clean-up for TTS, trimming/loudness, the acting notes in direction.json, the runner every
alternative engine uses (scripts/voice/engines/*.py) and the OGG export into public/voice/.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
CACHE = os.path.join(HERE, '.cache')
REFS = os.path.join(CACHE, 'refs')            # one reference voice per character (june.wav, daniel.wav, sam.wav)
TAKES = os.path.join(CACHE, 'takes')          # the takes that get exported to the game
ENGINES = os.path.join(CACHE, 'engines')      # candidate takes per alternative engine: engines/<engine>/<id>_<k>.wav
TOOLS = os.path.join(CACHE, 'tools')          # engine repos + their venvs + weights (installed on the GPU PC)
OUT = os.path.join(ROOT, 'public', 'voice')
NAME = {'J': 'june', 'D': 'daniel', 'S': 'sam', 'T': 'sam'}  # T = Sam's thoughts: same voice, read close and quiet

# Same reference texts record.py used to design the voices (Seed-VC / cloning engines need the transcript).
REF_TEXT = {
    'J': ("Kestrel Cabin, this is Halvorsen Lookout. You read me? Good. The sun goes down fast in the basin, "
          "so keep that flashlight on you. I mean it."),
    'D': ("Lil, if you can hear this, follow the light home. Dad's still here. I'm right here. "
          "I'm not going anywhere, sweetheart."),
    'S': ("Kestrel to Halvorsen, checking in. The relay's up and the light's green. "
          "It's getting dark out here, so I'm heading back to the cabin now."),
}
REF_TEXT['T'] = REF_TEXT['S']

# IndexTTS2 emotion vector order
EMOTIONS = ['happy', 'angry', 'sad', 'afraid', 'disgusted', 'melancholic', 'surprised', 'calm']


DIGITS = 'zero one two three four five six seven eight nine'.split()


def spoken(text):
    """The line as the TTS should read it. Pauses are set afterwards by pauses.py, so written beats
    (". ..." / " — ") are reduced to plain punctuation instead of confusing the model."""
    t = text.replace('…', '...')
    t = re.sub(r'^(\.\.\.|\s)+', '', t)               # leading trail-ins (pauses.py adds a lead-in silence)
    t = re.sub(r'([.?!])\s*\.\.\.\s*', r'\1 ', t)      # "bear. ...Probably" -> "bear. Probably" (a beat, not "bear....")
    t = re.sub(r'\s*\.\.\.\s*', '... ', t).strip()
    t = re.sub(r'\s+[—–]\s+', ', ', t)                # dashes: the model reads them inconsistently; pauses.py times them
    t = t.replace('146.52', 'one four six point five two').replace('9/80', 'nine eighty').replace('D.A.', 'D. A.')
    t = re.sub(r"'(\d\d)\b", lambda m: 'nineteen ' + m.group(1), t)
    # compass bearings read digit by digit, the way they're called over a radio ("Relay A. 012." -> zero one two)
    t = re.sub(r'\b(\d{3})\.$', lambda m: ' '.join(DIGITS[int(c)] for c in m.group(1)) + '.', t)
    if t and not re.search(r'[.!?\]]$', t):
        t += '.'
    return t[0].upper() + t[1:] if t else t


def trim(a, sr, thr=0.012):
    idx = np.where(np.abs(a) > thr)[0]
    if len(idx) == 0:
        return a
    s = max(0, idx[0] - int(0.06 * sr))
    e = min(len(a), idx[-1] + int(0.18 * sr))
    return a[s:e]


def loudness(a, target_db=-18.0):
    rms = np.sqrt(np.mean(a ** 2) + 1e-12)
    g = 10 ** (target_db / 20) / rms
    out = a * g
    peak = np.max(np.abs(out)) + 1e-9
    if peak > 0.95:
        out *= 0.95 / peak
    return out


def mono(a):
    a = np.asarray(a, dtype=np.float32)
    return a.mean(axis=1) if a.ndim == 2 else a


def load_lines():
    p = os.path.join(CACHE, 'lines.json')
    if not os.path.exists(p):
        sys.exit('scripts/voice/.cache/lines.json missing: run  node scripts/voice/extract_lines.mjs  first')
    return json.load(open(p, encoding='utf8'))


def load_direction():
    return json.load(open(os.path.join(HERE, 'direction.json'), encoding='utf8'))


def direction_for(line, direction):
    """Acting notes for a line: the per-character default overlaid with the line's own entry."""
    d = dict(direction['defaults'][NAME[line['who']]])
    d.update(direction['lines'].get(line['id'], {}))
    d.pop('text', None)
    return d


def emo_vector(d):
    return [float(d.get('emotion', {}).get(k, 0.0)) for k in EMOTIONS]


def plain(text):
    """Text with the [tags] removed, for engines that don't understand them."""
    return re.sub(r'\s*\[[^\]]+\]\s*', ' ', text).strip()


# Casting rule (see README "Casting"): calm lines -> Chatterbox classic, emotional lines -> VoxCPM2.
# grade = the line's emotional intensity 1-5 in direction.json. Qwen3-TTS is retired.
CAST = {1: 'chatterbox-classic', 2: 'chatterbox-classic', 3: 'voxcpm', 4: 'voxcpm', 5: 'voxcpm'}
# Sam (S = spoken, T = thoughts) is VoxCPM2 at every grade: Chatterbox made his calm lines sound robotic.
# Grade 1-2 lines get a light style ("dry, a little tired") so the read stays understated.
CAST_WHO = {'S': 'voxcpm', 'T': 'voxcpm'}


def engine_for(line, direction):
    """The engine that voices this line in the game, from its grade (or an explicit "engine" override)."""
    e = direction['lines'].get(line['id'], {})
    if 'engine' in e:
        return e['engine']
    if 'grade' not in e:
        sys.exit(f"{line['id']} has no grade in direction.json: grade it 1-5 (see README, Casting)")
    return CAST_WHO.get(line['who']) or CAST[int(e['grade'])]


def run_engine(engine, generate, argv=None, setup=None):
    """Shared CLI for scripts/voice/engines/*.py.

    generate(line, k) -> (audio float32 mono, sample_rate) or None to skip; `line` carries id/who/text/
    spoken/dir. Candidates land in .cache/engines/<engine>/<id>_<k>.wav; existing files are kept (resumable),
    so deleting a bad take and re-running re-records only that one.

      default            the bake-off lines listed in direction.json, 3 takes each
      --all              every line in the script (1 take each unless --takes)
      --cast             the lines this engine is cast for (engine_for), 3 takes each
      --ids a,b          just these line ids
      --only june|daniel one character
      --takes N          takes per line
      --force            re-record even if the take exists
    """
    args = list(sys.argv[1:] if argv is None else argv)
    direction = load_direction()
    lines = load_lines()
    if '--ids' in args:
        ids = set(args[args.index('--ids') + 1].split(','))
        lines = [l for l in lines if l['id'] in ids]
    elif '--cast' in args:
        lines = [l for l in lines if engine_for(l, direction) == engine]
    elif '--all' not in args:
        bake = direction['bakeoff']
        lines = sorted([l for l in lines if l['id'] in bake], key=lambda l: bake.index(l['id']))
        missing = set(bake) - {l['id'] for l in lines}
        if missing:
            print('warning: bake-off ids not in the script any more (line text changed?):', ', '.join(sorted(missing)))
    if '--only' in args:
        who = args[args.index('--only') + 1]
        lines = [l for l in lines if NAME[l['who']] == who]
    takes = int(args[args.index('--takes') + 1]) if '--takes' in args else (1 if '--all' in args else 3)
    force = '--force' in args

    out_dir = os.path.join(ENGINES, engine)
    os.makedirs(out_dir, exist_ok=True)
    todo = [(l, k) for l in lines for k in range(takes)
            if force or not os.path.exists(os.path.join(out_dir, f"{l['id']}_{k}.wav"))]
    print(f'{engine}: {len(todo)} takes to record ({len(lines)} lines x {takes})', flush=True)
    if not todo:
        return
    if setup:
        setup()
    for n, (l, k) in enumerate(todo, 1):
        line = dict(l, spoken=spoken(l['text']), dir=direction_for(l, direction))
        res = generate(line, k)
        if res is None:
            continue
        a, sr = res
        a = trim(mono(a), sr)
        sf.write(os.path.join(out_dir, f"{l['id']}_{k}.wav"), a, sr)
        print(f"  [{n}/{len(todo)}] {l['id']}_{k}  {len(a) / sr:.1f}s  {l['text'][:60]}", flush=True)


def export(retime=True):
    """Loudness-match every take in .cache/takes and write public/voice/*.ogg + lines.json.
    retime: give the pauses the shape of the punctuation (pauses.py; uses cached Whisper alignments)."""
    os.makedirs(OUT, exist_ok=True)
    if retime:
        import pauses
        direction = load_direction()
    index, retimed, total = {}, 0, 0
    for l in load_lines():
        p = os.path.join(TAKES, l['id'] + '.wav')
        if not os.path.exists(p):
            continue
        a, sr = sf.read(p, dtype='float32')
        a = mono(a)
        if retime:
            a, ok = pauses.retime(a, sr, l, direction, pauses.load_alignment(l['id'], p))
            retimed += ok
        total += 1
        a = loudness(a, {'J': -17.0, 'S': -18.0, 'T': -19.5}.get(l['who'], -19.0))
        # libsndfile's Vorbis encoder overflows the stack on one big write (48 kHz VoxCPM2 takes): write in blocks
        with sf.SoundFile(os.path.join(OUT, l['id'] + '.ogg'), 'w', sr, 1, format='OGG', subtype='VORBIS') as f:
            for i in range(0, len(a), 4096):
                f.write(a[i:i + 4096])
        index[l['who'] + '|' + l['text']] = {'file': l['id'] + '.ogg', 'dur': round(len(a) / sr, 2)}
    json.dump(index, open(os.path.join(OUT, 'lines.json'), 'w', encoding='utf8'), indent=0, ensure_ascii=False)
    print('exported', len(index), 'lines to', OUT, f'(pauses retimed on {retimed}/{total})' if retime else '(raw pauses)', flush=True)
