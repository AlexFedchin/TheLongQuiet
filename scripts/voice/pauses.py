"""The Long Quiet — pause director: gives every take pauses that follow the punctuation of its line.

TTS puts roughly the same ~0.5 s after every sentence, and sometimes none at all ("Fix the relay. Please.
We'll talk later." came out without a single gap), while "..." and written beats get no more than a full stop.
That even beat sounds robotic. Each pause the model made is kept as it is when it fits its punctuation; it is
only lengthened when too short (a "..." must hesitate, ". ..." is a real beat, Daniel is slower), inserted
where missing, or capped when absurd. Speech is never stretched or pitch-shifted: silence is inserted or
removed at the quietest point of a gap (so breaths survive), with short fades where a cut falls between words.

Where the boundaries are in time comes from Whisper word timestamps, cached per take in
.cache/align/<id>.json (the only step that needs the GPU). Without an alignment the existing gaps are matched
to the punctuation when their count fits; otherwise the take is left as it is.

    <venv-qwen>/python scripts/voice/pauses.py            align takes that have no alignment yet, then export
    <venv-qwen>/python scripts/voice/pauses.py --export   export only (no Whisper; uses cached alignments)
    ... --no-retime                                         export the raw takes (to compare)

Per-line overrides in direction.json: "pauses": [0.9, 0.3] sets the internal pauses in order (seconds),
"lead": 0.4 puts silence before the first word. Lines written with a leading "..." get a short lead anyway.
"""
import hashlib
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import CACHE, NAME, TAKES, direction_for, load_direction, load_lines  # noqa: E402

ALIGN = os.path.join(CACHE, 'align')
WHISPER = os.environ.get('WHISPER_MODEL', r'F:\LastBastion\last-bastion\scripts\audio\.cache\models\whisper\large-v3-turbo.pt')

# allowed pause length (seconds) per boundary type, before the character factor
RANGE = {',': (0.12, 0.45), ';': (0.25, 0.7), ':': (0.2, 0.6), 'dash': (0.18, 0.6), '.': (0.32, 0.85),
         '!': (0.28, 0.75), '?': (0.36, 0.9), '...': (0.7, 1.3), 'beat': (0.95, 1.7)}
FACTOR = {'J': 1.0, 'D': 1.4, 'S': 1.0, 'T': 1.1}
LEAD = 0.35            # lines written as "...I heard it."
MIN_GAP = 0.08


def words_of(text):
    return re.findall(r"[A-Za-z0-9']+", text.lower().replace('’', "'"))


def boundaries(text):
    """[(index of the word before the boundary, type)] for boundaries inside the line (not at its end)."""
    t = text.replace('…', '...').strip()
    t = re.sub(r'^(\.\.\.|\s)+', '', t)
    out = []
    for m in re.finditer(r'([.?!]\s*\.\.\.|\.\.\.|[.?!]+|\s[—–]|\s-\s|,|;|:)(?=\s*[^\s.?!,;:—–])', t):
        s = m.group(1).strip()
        kind = ('beat' if re.match(r'[.?!]\s*\.\.\.', s) else '...' if s == '...' else
                'dash' if s in ('—', '–', '-') else s[-1])
        out.append((len(words_of(t[:m.start()])) - 1, kind))
    return [(i, k) for i, k in out if i >= 0]


def leading_hesitation(text):
    return bool(re.match(r'^\s*(\.\.\.|…)', text))


def rms_frames(a, sr, hop):
    n = len(a) // hop
    return np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, 1) + 1e-12)


def silence_regions(a, sr, min_s=0.12):
    hop = int(0.01 * sr)
    r = rms_frames(a, sr, hop)
    thr = max(0.006, 0.06 * np.percentile(r, 95))
    sil, out, i = r < thr, [], 0
    while i < len(r):
        if sil[i]:
            j = i
            while j < len(r) and sil[j]:
                j += 1
            if i > 0 and j < len(r) and (j - i) * 0.01 >= min_s:
                out.append((i * hop, j * hop))
            i = j
        else:
            i += 1
    return out, r, hop, thr


def word_times(text, whisper_words):
    """Map each word of the line to (start, end) seconds using Whisper's words (difflib alignment)."""
    import difflib
    tw = words_of(text)
    ww = [(re.sub(r"[^a-z0-9']", '', w['word'].lower()), w['start'], w['end']) for w in whisper_words]
    ww = [w for w in ww if w[0]]
    sm = difflib.SequenceMatcher(a=tw, b=[w[0] for w in ww], autojunk=False)
    times = [None] * len(tw)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag in ('equal', 'replace'):
            for k in range(i2 - i1):
                j = j1 + min(k, j2 - j1 - 1) if j2 > j1 else None
                if j is not None:
                    times[i1 + k] = (ww[j][1], ww[j][2])
    return times


def plan(a, sr, line, d, align=None):
    """List of (cut_start, cut_end, new_length) in samples, or None when the boundaries can't be placed."""
    text = re.sub(r'^(\.\.\.|…|\s)+', '', line['text'])
    b = boundaries(line['text'])
    if not b:
        return []
    regions, r, hop, thr = silence_regions(a, sr)
    places = []
    if align:
        times = word_times(text, align)
        for i, _ in b:
            if i + 1 >= len(times) or times[i] is None or times[i + 1] is None:
                return None
            t0, t1 = times[i][1], times[i + 1][0]
            lo, hi = int((min(t0, t1) - 0.06) * sr), int((max(t0, t1) + 0.06) * sr)
            inside = [g for g in regions if g[1] > lo and g[0] < hi]
            if inside:
                places.append(max(inside, key=lambda g: g[1] - g[0]))
            else:  # no silence there: cut at the quietest 10 ms between the two words
                f0, f1 = max(0, lo // hop), max(lo // hop + 1, min(len(r), hi // hop))
                c = (f0 + int(np.argmin(r[f0:f1]))) * hop + hop // 2
                places.append((c, c))
    else:
        strong = [x for x in b if x[1] != ',']
        if len(regions) == len(b):
            pass
        elif len(regions) == len(strong):
            b = strong
        else:
            return None
        places = regions
    custom = d.get('pauses')
    rng = np.random.default_rng(int(hashlib.sha1(line['id'].encode()).hexdigest()[:8], 16))
    out = []
    for n, ((_, kind), (s, e)) in enumerate(zip(b, places)):
        have = (e - s) / sr
        lo, hi = (x * FACTOR[line['who']] for x in RANGE[kind])
        if custom and n < len(custom):
            sec = float(custom[n])
        elif e == s:                       # no pause at all: insert one near the short end of the range
            sec = lo * float(rng.uniform(1.0, 1.3))
        else:                              # the model's own pause, unless it is out of range
            sec = min(max(have, lo * float(rng.uniform(1.0, 1.15))), hi)
        out.append((s, e, max(MIN_GAP, sec)))
    return out


def apply(a, sr, cuts, lead=0.0):
    """Rebuild the take with each (s, e) pause set to new_length seconds. Silence is inserted or removed at the
    quietest point of the pause (its edges, decay and breaths stay); a cut between touching words gets fades."""
    hop = int(0.005 * sr)
    fade = int(0.006 * sr)
    out, pos = [np.zeros(int(lead * sr), np.float32)] if lead > 0 else [], 0
    for s, e, sec in sorted(cuts):
        if s < pos:
            continue
        delta = int(sec * sr) - (e - s)
        if abs(delta) < int(0.02 * sr):
            continue
        if e - s >= 4 * hop:   # quietest 5 ms inside the pause, away from its edges
            m0, m1 = s + (e - s) // 4, e - (e - s) // 4
            n = max(1, (m1 - m0) // hop)
            fr = np.abs(a[m0:m0 + n * hop]).reshape(n, hop).mean(1)
            c = m0 + int(np.argmin(fr)) * hop + hop // 2
        else:
            c = (s + e) // 2
        if delta > 0:
            left = a[pos:c].copy()
            right = a[c:c + fade].copy()
            if len(left) > fade:
                left[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
            right *= np.linspace(0, 1, len(right), dtype=np.float32)
            out += [left, np.zeros(delta, np.float32), right]
            pos = c + len(right)
        else:
            r0 = max(s + (e - s) // 8, c + delta // 2)
            r1 = min(e - (e - s) // 8, r0 - delta)
            left = a[pos:r0].copy()
            right = a[r1:r1 + fade].copy()
            if len(left) > fade:
                left[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
            right *= np.linspace(0, 1, len(right), dtype=np.float32)
            out += [left, right]
            pos = r1 + len(right)
    out.append(a[pos:])
    return np.concatenate(out).astype(np.float32)


def alignment_path(line_id):
    return os.path.join(ALIGN, line_id + '.json')


def load_alignment(line_id, wav_path):
    p = alignment_path(line_id)
    if not os.path.exists(p):
        return None
    j = json.load(open(p, encoding='utf8'))
    return j['words'] if j.get('size') == os.path.getsize(wav_path) else None  # stale after a re-record


def retime(a, sr, line, direction=None, align=None):
    d = direction_for(line, direction or load_direction())
    cuts = plan(a, sr, line, d, align)
    lead = float(d.get('lead', LEAD if leading_hesitation(line['text']) else 0.0))
    if cuts is None:
        return (apply(a, sr, [], lead) if lead else a), False
    return apply(a, sr, cuts, lead), True


def align_takes():
    import soundfile as sf
    import whisper
    from scipy.signal import resample_poly
    os.makedirs(ALIGN, exist_ok=True)
    todo = []
    for l in load_lines():
        p = os.path.join(TAKES, l['id'] + '.wav')
        if os.path.exists(p) and load_alignment(l['id'], p) is None and boundaries(l['text']):
            todo.append((l, p))
    print('takes to align:', len(todo), flush=True)
    if not todo:
        return
    model = whisper.load_model(WHISPER, device='cuda')
    for n, (l, p) in enumerate(todo, 1):
        a, sr = sf.read(p, dtype='float32')
        if a.ndim > 1:
            a = a.mean(1)
        if sr != 16000:
            a = resample_poly(a, 16000, sr).astype(np.float32)
        res = model.transcribe(a, language='en', fp16=True, word_timestamps=True)
        words = [{'word': w['word'], 'start': round(w['start'], 3), 'end': round(w['end'], 3)}
                 for s in res['segments'] for w in s.get('words', [])]
        json.dump({'size': os.path.getsize(p), 'words': words}, open(alignment_path(l['id']), 'w', encoding='utf8'))
        print(f"  [{n}/{len(todo)}] {NAME[l['who']]} {l['text'][:60]}", flush=True)


if __name__ == '__main__':
    from common import export
    args = sys.argv[1:]
    if '--export' not in args and '--no-retime' not in args:
        align_takes()
    export(retime='--no-retime' not in args)
