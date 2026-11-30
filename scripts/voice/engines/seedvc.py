"""The Long Quiet — option 3: Seed-VC (GPL-3.0 code, runs on ~4 GB). YOU act the line, it becomes June's / Daniel's voice.

Speech-to-speech: the timing, breaths, sighs and cracks in your own read are kept; only the timbre is swapped
for the character reference (.cache/refs/june.wav / daniel.wav). Record one file per line into
scripts/voice/.cache/performances/<line id>.wav (ids + notes are on the bake-off page; any of
wav/flac/mp3/ogg/m4a works). Lines without a performance are skipped.

    <seed-vc venv>/python scripts/voice/engines/seedvc.py [--v2] [--all|--ids a,b] [--takes N]
Env: SEEDVC_DIR (default scripts/voice/.cache/tools/seed-vc), SEEDVC_STEPS (diffusion steps, default 30).
--v2 uses the newer model, better at removing YOUR voice's traits (helpful for a man voicing June); it keeps
the delivery (--convert-style false), it only swaps timbre.
"""
import glob
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from common import NAME, PERFORMANCES, REFS, TOOLS, run_engine  # noqa: E402

import soundfile as sf  # noqa: E402

REPO = os.environ.get('SEEDVC_DIR', os.path.join(TOOLS, 'seed-vc'))
STEPS = os.environ.get('SEEDVC_STEPS', '30')
V2 = '--v2' in sys.argv


def source_for(line_id):
    for ext in ('wav', 'flac', 'mp3', 'ogg', 'm4a'):
        p = os.path.join(PERFORMANCES, f'{line_id}.{ext}')
        if os.path.exists(p):
            return p
    return None


def generate(line, k):
    src = source_for(line['id'])
    if not src:
        print(f"  skip {line['id']}: no performance recorded ({line['text'][:50]})", flush=True)
        return None
    ref = os.path.join(REFS, NAME[line['who']] + '.wav')
    with tempfile.TemporaryDirectory() as tmp:
        if V2:
            cmd = [sys.executable, 'inference_v2.py', '--source', src, '--target', ref, '--output', tmp,
                   '--diffusion-steps', STEPS, '--convert-style', 'false',
                   '--intelligibility-cfg-rate', '0.7', '--similarity-cfg-rate', '0.7']
        else:
            cmd = [sys.executable, 'inference.py', '--source', src, '--target', ref, '--output', tmp,
                   '--diffusion-steps', STEPS, '--inference-cfg-rate', '0.7', '--fp16', 'True']
        # extra takes (--takes N) differ only by diffusion noise; to vary the delivery, record another read
        subprocess.run(cmd, cwd=REPO, check=True)
        out = sorted(glob.glob(os.path.join(tmp, '*.wav')))
        if not out:
            raise RuntimeError('Seed-VC produced no output for ' + line['id'])
        a, sr = sf.read(out[-1], dtype='float32')
    return a, sr


if __name__ == '__main__':
    run_engine('seedvc' + ('-v2' if V2 else ''), generate, [a for a in sys.argv[1:] if a != '--v2'] + (
        [] if '--takes' in sys.argv else ['--takes', '1']))
