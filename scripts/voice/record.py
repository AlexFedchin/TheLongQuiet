"""The Long Quiet — voice recording with Qwen3-TTS (local GPU).

1. VoiceDesign creates one reference performance per character from a written persona.
2. The Base model voice-clones every line from that reference, so each character keeps one voice.
3. Takes are trimmed, loudness-matched and written as OGG to public/voice/ + public/voice/lines.json.

Runtime radio/tape processing happens in the game (Web Audio), not here.

Run with a Python env that has qwen_tts + torch (CUDA):
    <venv>/python scripts/voice/record.py [--refs] [--only june|daniel]
Resumable: takes already on disk are kept. Delete scripts/voice/.cache/refs to redesign voices.
Afterwards run pauses.py (aligns the takes with Whisper and re-exports with punctuation-shaped pauses).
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
    'S': ('A man in his early thirties with a quiet, slightly husky baritone and a plain, neutral American accent. '
          'Thoughtful and a little worn down, dry understated humor, warm underneath. He speaks naturally and '
          'conversationally at an easy pace, close to the microphone, like someone talking into a handheld radio in the woods.'),
    'D': ('A man in his fifties with a deep, rough, worn voice. American. Exhausted and grieving, speaking quietly '
          'and slowly, very close to the microphone, his voice catching and breaking, like an old cassette recording '
          'made alone at night in a cave.'),
}


REF_PACE = {'J': 2.6, 'D': 2.0, 'S': 2.7}  # words per second of the reference read; Daniel is meant to be slow


def pitch_movement(a, sr):
    """Spread of the pitch contour in semitones (std); ~1 is monotone, 2.5+ is lively speech."""
    hop, win = int(0.01 * sr), int(0.04 * sr)
    lo, hi = int(sr / 400), int(sr / 60)
    f = []
    for i in range(0, len(a) - win, hop):
        x = a[i:i + win] - a[i:i + win].mean()
        if (x * x).sum() < 1e-4 * win:
            continue
        c = np.correlate(x, x, 'full')[win - 1:]
        c = c / c[0]
        k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.5:
            f.append(sr / k)
    if len(f) < 20:
        return 0.0
    f = np.array(f)
    return float(np.std(12 * np.log2(f / np.median(f))))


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
    chars = [w for w in ('J', 'D', 'S') if not only or NAME[w] == only]
    need = [w for w in chars if not os.path.exists(os.path.join(REFS, NAME[w] + '.wav'))]
    if need or '--refs' in args:
        design = load('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
        for who in (need or chars):
            best = None
            for k in range(6):
                torch.manual_seed(1000 + k)
                w, sr = design.generate_voice_design(text=REF_TEXT[who], language='English', instruct=PERSONA[who])
                a = trim(np.asarray(w[0], dtype=np.float32), sr)
                sf.write(os.path.join(REFS, f'{NAME[who]}_cand{k}.wav'), a, sr)
                # cloning copies the reference's tempo and melody: prefer a calm conversational pace for the
                # character and a voice that moves in pitch (a flat reference gives flat clones)
                wps = len(REF_TEXT[who].split()) / (len(a) / sr)
                score = -abs(wps - REF_PACE[who]) + 0.25 * pitch_movement(a, sr)
                print(f'  {NAME[who]} candidate {k}: {wps:.2f} words/s, pitch movement {pitch_movement(a, sr):.1f} st', flush=True)
                if best is None or score > best[0]:
                    best = (score, a, sr)
            sf.write(os.path.join(REFS, NAME[who] + '.wav'), best[1], best[2])
            print('reference voice', NAME[who], f'{len(best[1]) / best[2]:.1f}s', flush=True)
        del design
        torch.cuda.empty_cache()
    if '--refs-only' in args:  # game lines are cast to Chatterbox / VoxCPM2 (README, Casting); Qwen only designs voices
        return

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
                # non_streaming_mode: give the model the whole line up front. The default (False) feeds the text in step
                # with the audio, so it can't plan a sentence's intonation and every line comes out flat and list-like.
                wavs, sr = base.generate_voice_clone(text=texts, language=['English'] * len(chunk), voice_clone_prompt=[prompts[who]] * len(chunk),
                                                     non_streaming_mode=True)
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
