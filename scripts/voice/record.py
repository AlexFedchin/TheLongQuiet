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
import sys

import numpy as np
import soundfile as sf
import torch

from common import CACHE, NAME, OUT, REF_TEXT, REFS, TAKES, export, spoken, trim

MODELS = os.environ.get('QWEN_TTS_MODELS', r'F:\LastBastion\last-bastion\scripts\audio\.cache\models')

PERSONA = {
    'J': ('A woman in her late forties with a warm, low, slightly husky voice and a soft American West accent. '
          'Dry sense of humor, kind but guarded, a little tired. She speaks naturally and conversationally, '
          'unhurried, close to the microphone, like someone talking over a two-way radio late in the day.'),
    'D': ('A man in his fifties with a deep, rough, worn voice. American. Exhausted and grieving, speaking quietly '
          'and slowly, very close to the microphone, his voice catching and breaking, like an old cassette recording '
          'made alone at night in a cave.'),
}


def load(name):
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(os.path.join(MODELS, name), device_map='cuda:0', dtype=torch.bfloat16, attn_implementation='sdpa')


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
    export()


if __name__ == '__main__':
    main()
