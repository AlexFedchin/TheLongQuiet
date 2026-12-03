"""The Long Quiet — option 3: VoxCPM2 (OpenBMB, Apache-2.0, 2B, ~8 GB). Cloning + a plain-English direction.

Clones the character reference (.cache/refs/june.wav) and steers the read with the line's "style" from
direction.json, e.g. "(trembling, on the verge of tears, slow)". Uses VoxCPM2's isolated-reference cloning
(reference_wav_path only), so the reference's own calm delivery doesn't override the direction.

    <voxcpm venv>/python scripts/voice/engines/voxcpm.py [--all|--ids a,b] [--takes N]
Env: VOXCPM_MODEL = local folder with the VoxCPM2 weights (default scripts/voice/.cache/tools/VoxCPM2,
falls back to the Hugging Face id openbmb/VoxCPM2). On Windows torch.compile is off (needs Triton).
"""
import os
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path[:] = [p for p in sys.path if os.path.abspath(p or '.') != _here]  # this file would shadow the engine's package
sys.path.insert(0, os.path.join(_here, '..'))
from common import NAME, REF_TEXT, REFS, TOOLS, plain, run_engine  # noqa: E402

LOCAL = os.environ.get('VOXCPM_MODEL', os.path.join(TOOLS, 'VoxCPM2'))
model = None


def setup():
    global model
    from voxcpm import VoxCPM
    src = LOCAL if os.path.isdir(LOCAL) else 'openbmb/VoxCPM2'
    model = VoxCPM.from_pretrained(src, load_denoiser=False, optimize=os.name != 'nt')


def generate(line, k):
    d = line['dir']
    style = d.get('style', '').strip().strip('()')
    # in prompt (continuation) mode the model reads a "(style)" prefix aloud: there the calm reference alone sets the tone
    if d.get('voxcpm_mode') == 'prompt':
        style = ''
    text = (f'({style})' if style else '') + plain(line['spoken'])
    import torch
    torch.manual_seed(3000 + k)  # voxcpm has no seed argument
    ref = os.path.join(REFS, NAME[line['who']] + '.wav')
    # "voxcpm_mode": "prompt" also continues from the reference recording and its transcript, so the read inherits the
    # reference's relaxed delivery (Sam's everyday lines; the isolated-reference mode let the style push him too hard)
    extra = dict(prompt_wav_path=ref, prompt_text=REF_TEXT[line['who']]) if d.get('voxcpm_mode') == 'prompt' else {}
    wav = model.generate(text=text, reference_wav_path=ref, cfg_value=float(d.get('voxcpm_cfg', 2.0)), inference_timesteps=10, **extra)
    return wav, model.tts_model.sample_rate


if __name__ == '__main__':
    run_engine('voxcpm', generate, sys.argv[1:], setup)
