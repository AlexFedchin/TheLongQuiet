"""The Long Quiet — option 2: Chatterbox Turbo (Resemble AI, MIT). Real sighs, sniffs and laughs from inline tags.

Turbo (default) reads the "tagged" text from direction.json: [sigh] [sniff] [gasp] [chuckle] [laugh] [groan]
[cough] [clear throat] [shush]. It ignores exaggeration/cfg. --classic uses the original Chatterbox model
instead: no tags, but an "exaggeration" knob for how dramatic the read is (and "cfg" to keep it from rushing).

    <chatterbox venv>/python scripts/voice/engines/chatterbox.py [--classic] [--all|--ids a,b] [--takes N]
Env: CHATTERBOX_CKPT = a local checkpoint folder (else the weights come from the Hugging Face cache).
"""
import os
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path[:] = [p for p in sys.path if os.path.abspath(p or '.') != _here]  # this file would shadow the chatterbox package
sys.path.insert(0, os.path.join(_here, '..'))
from common import NAME, REFS, plain, run_engine, spoken  # noqa: E402

import torch  # noqa: E402

CLASSIC = '--classic' in sys.argv
CKPT = os.environ.get('CHATTERBOX_CKPT')
model = None


def setup():
    global model
    if CLASSIC:
        from chatterbox.tts import ChatterboxTTS as M
    else:
        from chatterbox.tts_turbo import ChatterboxTurboTTS as M
    model = M.from_local(CKPT, 'cuda') if CKPT else M.from_pretrained(device='cuda')


def generate(line, k):
    d = line['dir']
    ref = os.path.join(REFS, NAME[line['who']] + '.wav')
    torch.manual_seed(2000 + k)
    if CLASSIC:
        wav = model.generate(plain(line['spoken']), audio_prompt_path=ref,
                             exaggeration=float(d.get('exaggeration', 0.5)), cfg_weight=float(d.get('cfg', 0.5)))
    else:
        wav = model.generate(spoken(d.get('tagged') or line['text']), audio_prompt_path=ref)
    return wav.squeeze(0).cpu().numpy(), model.sr


if __name__ == '__main__':
    run_engine('chatterbox-classic' if CLASSIC else 'chatterbox', generate, [a for a in sys.argv[1:] if a != '--classic'], setup)
