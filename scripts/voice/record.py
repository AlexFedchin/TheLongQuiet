"""The Long Quiet — voice recording with Qwen3-TTS (local GPU).

1. VoiceDesign creates one reference performance per character from a written persona.
2. The Base model voice-clones every line from that reference, so each character keeps one voice.
3. Takes are trimmed, loudness-matched and written as OGG to public/voice/ + public/voice/lines.json.

Runtime radio/tape processing happens in the game (Web Audio), not here.

Run with a Python env that has qwen_tts + torch (CUDA):
    <venv>/python scripts/voice/record.py [--refs] [--only june|daniel] [--takes N]
Resumable: takes already on disk are kept. Delete scripts/voice/.cache/refs to redesign voices.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
import torch

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
CACHE = os.path.join(HERE, '.cache')
REFS = os.path.join(CACHE, 'refs')
TAKES = os.path.join(CACHE, 'takes')
OUT = os.path.join(ROOT, 'public', 'voice')
MODELS = os.environ.get('QWEN_TTS_MODELS', r'F:\LastBastion\last-bastion\scripts\audio\.cache\models')

PERSONA = {
    'J': ('A woman in her late forties with a warm, low, slightly husky voice and a soft American West accent. '
          'Dry sense of humor, kind but guarded, a little tired. She speaks naturally and conversationally, '
          'unhurried, close to the microphone, like someone talking over a two-way radio late in the day.'),
    'D': ('A man in his fifties with a deep, rough, worn voice. American. Exhausted and grieving, speaking quietly '
          'and slowly, very close to the microphone, his voice catching and breaking, like an old cassette recording '
          'made alone at night in a cave.'),
}
REF_TEXT = {
    'J': ("Kestrel Cabin, this is Halvorsen Lookout. You read me? Good. The sun goes down fast in the basin, "
          "so keep that flashlight on you. I mean it."),
    'D': ("Lil, if you can hear this, follow the light home. Dad's still here. I'm right here. "
          "I'm not going anywhere, sweetheart."),
}
NAME = {'J': 'june', 'D': 'daniel'}


def load(name):
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(os.path.join(MODELS, name), device_map='cuda:0', dtype=torch.bfloat16, attn_implementation='sdpa')


def spoken(text):
    t = text.replace('…', '...')
    t = re.sub(r'^(\.\.\.|\s)+', '', t)               # leading trail-ins
    t = re.sub(r'\s*\.\.\.\s*', '... ', t).strip()
    t = t.replace('146.52', 'one four six point five two')
    t = re.sub(r"'(\d\d)\b", lambda m: 'nineteen ' + m.group(1), t)
    if t and not re.search(r'[.!?]$', t):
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


def main():
    args = sys.argv[1:]
    only = args[args.index('--only') + 1] if '--only' in args else None
    os.makedirs(REFS, exist_ok=True)
    os.makedirs(TAKES, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    lines = json.load(open(os.path.join(CACHE, 'lines.json'), encoding='utf8'))
    if only:
        lines = [l for l in lines if NAME[l['who']] == only]

    # 1) reference voices
    need = [w for w in ('J', 'D') if not os.path.exists(os.path.join(REFS, NAME[w] + '.wav'))]
    if need or '--refs' in args:
        design = load('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
        for who in (need or ('J', 'D')):
            best = None
            for k in range(3):
                torch.manual_seed(1000 + k)
                w, sr = design.generate_voice_design(text=REF_TEXT[who], language='English', instruct=PERSONA[who])
                a = trim(np.asarray(w[0], dtype=np.float32), sr)
                sf.write(os.path.join(REFS, f'{NAME[who]}_cand{k}.wav'), a, sr)
                dur = len(a) / sr
                score = -abs(dur - (5.5 if who == 'J' else 7.0))  # prefer natural pacing
                if best is None or score > best[0]:
                    best = (score, a, sr)
            sf.write(os.path.join(REFS, NAME[who] + '.wav'), best[1], best[2])
            print('reference voice', NAME[who], f'{len(best[1]) / best[2]:.1f}s', flush=True)
        del design
        torch.cuda.empty_cache()

    # 2) clone every line
    todo = [l for l in lines if not os.path.exists(os.path.join(TAKES, l['id'] + '.wav'))]
    print('lines to record:', len(todo), flush=True)
    if todo:
        base = load('Qwen3-TTS-12Hz-1.7B-Base')
        prompts = {}
        for who in ('J', 'D'):
            prompts[who] = base.create_voice_clone_prompt(ref_audio=os.path.join(REFS, NAME[who] + '.wav'), ref_text=REF_TEXT[who])[0]
        for who in ('J', 'D'):
            batch = [l for l in todo if l['who'] == who]
            for i in range(0, len(batch), 6):
                chunk = batch[i:i + 6]
                texts = [spoken(l['text']) for l in chunk]
                wavs, sr = base.generate_voice_clone(text=texts, language=['English'] * len(chunk), voice_clone_prompt=[prompts[who]] * len(chunk))
                for l, w in zip(chunk, wavs):
                    a = trim(np.asarray(w, dtype=np.float32), sr)
                    sf.write(os.path.join(TAKES, l['id'] + '.wav'), a, sr)
                print(f'  {NAME[who]} {min(i + 6, len(batch))}/{len(batch)}', flush=True)
        del base
        torch.cuda.empty_cache()

    # 3) export OGG + index
    index = {}
    for l in json.load(open(os.path.join(CACHE, 'lines.json'), encoding='utf8')):
        p = os.path.join(TAKES, l['id'] + '.wav')
        if not os.path.exists(p):
            continue
        a, sr = sf.read(p, dtype='float32')
        a = loudness(a, -17.0 if l['who'] == 'J' else -19.0)
        out = os.path.join(OUT, l['id'] + '.ogg')
        sf.write(out, a, sr, format='OGG', subtype='VORBIS')
        index[l['who'] + '|' + l['text']] = {'file': l['id'] + '.ogg', 'dur': round(len(a) / sr, 2)}
    json.dump(index, open(os.path.join(OUT, 'lines.json'), 'w', encoding='utf8'), indent=0, ensure_ascii=False)
    print('exported', len(index), 'lines to', OUT, flush=True)


if __name__ == '__main__':
    main()
