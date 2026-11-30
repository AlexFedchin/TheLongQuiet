"""The Long Quiet — option 1: IndexTTS 2.5 / 2 (bilibili). Voice cloning with SEPARATE emotion control.

The speaker reference (.cache/refs/june.wav) gives the voice; the emotion comes from direction.json: an
emotion vector (default), an emotional reference clip by ANY speaker ("emo_ref", e.g. a crying take from
another engine you liked), or the acting note as text (--emo-text, loads IndexTTS's small Qwen emotion model).

Runs inside the index-tts uv project (see scripts/voice/README.md):
    uv run --project <index-tts> python scripts/voice/engines/indextts.py [--all|--ids a,b] [--takes N] [--emo-text]
Env: INDEXTTS_DIR (default scripts/voice/.cache/tools/index-tts), INDEXTTS_VERSION 2.5 (default) or 2.
"""
import os
import sys
import tempfile

_here = os.path.dirname(os.path.abspath(__file__))
sys.path[:] = [p for p in sys.path if os.path.abspath(p or '.') != _here]  # this file would shadow the engine's package
sys.path.insert(0, os.path.join(_here, '..'))
from common import CACHE, NAME, REFS, TOOLS, emo_vector, plain, run_engine  # noqa: E402

import soundfile as sf  # noqa: E402
import torch  # noqa: E402

REPO = os.environ.get('INDEXTTS_DIR', os.path.join(TOOLS, 'index-tts'))
VERSION = os.environ.get('INDEXTTS_VERSION', '2.5')
EMO_TEXT = '--emo-text' in sys.argv
tts = None


def setup():
    global tts
    sys.path.insert(0, REPO)
    os.chdir(REPO)  # IndexTTS resolves some helper models relative to its repo
    if VERSION == '2':
        from indextts.infer_v2 import IndexTTS2
        ck = os.path.join(REPO, 'checkpoints_2')
        tts = IndexTTS2(cfg_path=os.path.join(ck, 'config.yaml'), model_dir=ck, use_fp16=True,
                        use_cuda_kernel=False, use_deepspeed=False)
    else:
        from indextts.infer_v2_5 import IndexTTS2
        ck = os.path.join(REPO, 'checkpoints')
        tts = IndexTTS2(cfg_path=os.path.join(ck, 'config.yaml'), model_dir=ck, use_bf16=True,
                        use_cuda_kernel=False, use_deepspeed=False, use_qwen_emo=EMO_TEXT)


def generate(line, k):
    d = line['dir']
    kw = dict(spk_audio_prompt=os.path.join(REFS, NAME[line['who']] + '.wav'),
              text=plain(line['spoken']), emo_alpha=float(d.get('alpha', 0.7)), verbose=False)
    if VERSION != '2':
        kw.update(lang='EN', duration_factor=float(d.get('pace', 1.0)))
    if EMO_TEXT and d.get('note'):
        kw.update(use_emo_text=True, emo_text=d['note'])
    elif d.get('emo_ref'):
        kw['emo_audio_prompt'] = os.path.join(CACHE, 'emo', d['emo_ref'])
    else:
        kw['emo_vector'] = tts.normalize_emo_vec(emo_vector(d), apply_bias=True)
    torch.manual_seed(1000 + k)
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, 'take.wav')
        tts.infer(output_path=out, **kw)
        a, sr = sf.read(out, dtype='float32')
    return a, sr


if __name__ == '__main__':
    run_engine('indextts' + ('-emotext' if EMO_TEXT else ''), generate, [a for a in sys.argv[1:] if a != '--emo-text'], setup)
