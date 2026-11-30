"""The Long Quiet — option 4: Step-Audio-EditX (StepFun, Apache-2.0). Edits the takes that are already in the game.

Instead of generating a new voice, it takes the current Qwen3 take of a line and changes it step by step:
the "edit" list in direction.json (emotions like sad / fear / depressed, styles like whisper / gentle /
older, speed slower / more slower; repeating an emotion makes it stronger), then a paralinguistic pass
that inserts the sounds from "tagged" ([sigh] [breath] [inhale] [exhale] [laugh] [chuckle] [cough]
[clears throat]). The timbre stays June's exact current voice, which none of the other engines can promise.

vLLM inside it is Linux-only: on Windows run this from WSL2 (the repo is reachable as /mnt/f/...).
Uses the AWQ 4-bit model in the repo's memory-efficient mode (~6-8 GB).

    <step-audio venv>/python scripts/voice/engines/stepedit.py [--all|--ids a,b] [--takes N]
Env: STEPEDIT_DIR (repo, default scripts/voice/.cache/tools/Step-Audio-EditX),
     STEPEDIT_MODEL (default <tools>/Step-Audio-EditX-AWQ-4bit), STEPEDIT_TOKENIZER (default <tools>/Step-Audio-Tokenizer),
     STEPEDIT_GPU_UTIL (vLLM KV-cache share, default 0.1).
"""
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from common import CACHE, TAKES, TOOLS, plain, run_engine, spoken  # noqa: E402

import soundfile as sf  # noqa: E402

REPO = os.environ.get('STEPEDIT_DIR', os.path.join(TOOLS, 'Step-Audio-EditX'))
MODEL = os.environ.get('STEPEDIT_MODEL', os.path.join(TOOLS, 'Step-Audio-EditX-AWQ-4bit'))
TOKENIZER = os.environ.get('STEPEDIT_TOKENIZER', os.path.join(TOOLS, 'Step-Audio-Tokenizer'))
SOURCE = os.path.join(CACHE, 'takes_qwen') if os.path.isdir(os.path.join(CACHE, 'takes_qwen')) else TAKES

EMOTIONS = {'happy', 'angry', 'sad', 'humour', 'confusion', 'disgusted', 'empathy', 'embarrass', 'fear',
            'surprised', 'excited', 'depressed', 'coldness', 'admiration'}
SPEED = {'faster', 'slower', 'more faster', 'more slower'}
# direction.json uses Chatterbox's tag names; these are Step-Audio-EditX's closest sounds
TAGS = {'sigh': 'sigh', 'sniff': 'breath', 'gasp': 'inhale', 'groan': 'exhale', 'chuckle': 'chuckle',
        'laugh': 'laugh', 'cough': 'cough', 'clear throat': 'clears throat', 'shush': None}
model = None


def setup():
    global model
    import torch  # noqa: F401
    sys.path.insert(0, REPO)
    os.chdir(REPO)
    os.environ.setdefault('VLLM_ATTENTION_BACKEND', 'TRITON_ATTN')
    import tts_infer
    sys.argv = ['tts_infer.py', '--model-path', MODEL, '--tokenizer-path', TOKENIZER, '--model-source', 'local',
                '--gpu-memory-utilization', os.environ.get('STEPEDIT_GPU_UTIL', '0.1'), '--enforce-eager',
                '--max-num-seqs', '1', '--cosyvoice-dtype', 'bfloat16', '--no-cosyvoice-cuda-graph']
    model = tts_infer.load_model(tts_infer.get_args())


def step_tags(tagged):
    def sub(m):
        t = TAGS.get(m.group(1).strip().lower(), m.group(1).strip().lower())
        return f'[{t}]' if t else ''
    return re.sub(r'\[([^\]]+)\]', sub, tagged)


def generate(line, k):
    import torch
    src = os.path.join(SOURCE, line['id'] + '.wav')
    if not os.path.exists(src):
        print(f"  skip {line['id']}: no current take to edit in {SOURCE}", flush=True)
        return None
    d = line['dir']
    text = plain(line['spoken'])
    steps = [('speed' if e in SPEED else 'emotion' if e in EMOTIONS else 'style', e) for e in d.get('edit', [])]
    if '[' in d.get('tagged', ''):
        steps.append(('paralinguistic', step_tags(spoken(d['tagged']))))
    if not steps:
        print(f"  skip {line['id']}: no edits in direction.json", flush=True)
        return None
    torch.manual_seed(4000 + k)
    with tempfile.TemporaryDirectory() as tmp:
        cur = src
        for n, (kind, info) in enumerate(steps):
            if kind == 'paralinguistic':
                audio, sr = model.edit(prompt_wav_path=cur, prompt_text=text, edit_type=kind, target_text=info)
            else:
                audio, sr = model.edit(prompt_wav_path=cur, prompt_text=text, edit_type=kind, edit_info=info)
            a = audio.squeeze().float().cpu().numpy()
            cur = os.path.join(tmp, f'step{n}.wav')
            sf.write(cur, a, sr)
    return a, sr


if __name__ == '__main__':
    run_engine('stepedit', generate, sys.argv[1:], setup)
