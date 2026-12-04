"""The Long Quiet — send chosen takes from an alternative engine to the game.

    python scripts/voice/use.py --cast               every line from its cast engine (engine_for): best QA-passing take
    python scripts/voice/use.py --picks              use .cache/picks.json (saved from the bake-off page)
    python scripts/voice/use.py --engine indextts    take 0 of that engine for every line it has
    ... [--take 2] [--dry] [--ids a,b]   --ids: only these lines (the rest keep their current take)

Chosen takes are copied into .cache/takes/<id>.wav (the Qwen3 takes are backed up once to .cache/takes_qwen/),
then public/voice/*.ogg + lines.json are re-exported. Lines with no pick keep their current take.
Needs only numpy + soundfile, any of the voice venvs will do.
"""
import json
import os
import shutil
import sys

from common import CACHE, ENGINES, TAKES, engine_for, export, load_direction, load_lines

def brightness(path):
    """Median spectral centroid (Hz) of the voiced frames of a take."""
    import numpy as np
    import soundfile as sf
    a, sr = sf.read(path, dtype='float32')
    if a.ndim > 1:
        a = a.mean(1)
    n, hop = 1024, 512
    if len(a) < n:
        return 9e9
    fr = np.lib.stride_tricks.sliding_window_view(a, n)[::hop] * np.hanning(n)
    mag = np.abs(np.fft.rfft(fr, axis=1))
    rms = np.sqrt((fr ** 2).mean(1))
    keep = rms > rms.max() * 0.1
    f = np.fft.rfftfreq(n, 1 / sr)
    cen = (mag[keep] * f).sum(1) / (mag[keep].sum(1) + 1e-9)
    return float(np.median(cen))


args = sys.argv[1:]
dry = '--dry' in args
choice = {}
if '--cast' in args:
    direction = load_direction()
    qa = {}
    for e in os.listdir(ENGINES):
        p = os.path.join(ENGINES, e, 'qa.json')
        if os.path.exists(p):
            qa.update({(e, os.path.basename(r['take'])): r for r in json.load(open(p, encoding='utf8'))})
    for l in load_lines():
        e = engine_for(l, direction)
        folder = os.path.join(ENGINES, e)
        takes = sorted(f for f in os.listdir(folder) if f.startswith(l['id'] + '_') and f[len(l['id']) + 1:-4].isdigit()) if os.path.isdir(folder) else []
        # lowest word error wins; takes QA never saw rank last; ties go to the lowest take number.
        # "calm_pick" lines: of the takes with a clean transcript, the most relaxed one (lowest spectral centroid:
        # a pushed, louder voice is brighter)
        wer = lambda f: qa.get((e, f[:-4]), {}).get('wer', 9)
        if direction['lines'].get(l['id'], {}).get('calm_pick'):
            ranked = sorted(takes, key=lambda f: (wer(f) > 0.12, round(wer(f), 2) if wer(f) > 0.12 else 0, brightness(os.path.join(folder, f)), f))
        else:
            ranked = sorted(takes, key=lambda f: (wer(f), f))
        if ranked:
            choice[l['id']] = os.path.join(folder, ranked[0])
        else:
            print('NO TAKE for', l['id'], 'from', e)
    # takes picked by ear (bake-off page -> .cache/picks.json) beat the WER ranking, if still from the cast engine
    p = os.path.join(CACHE, 'picks.json')
    for line_id, v in (json.load(open(p, encoding='utf8')) if os.path.exists(p) else {}).items():
        src = os.path.join(ENGINES, *v.split('/'))
        if line_id in choice and v.split('/')[0] == os.path.basename(os.path.dirname(choice[line_id])) and os.path.exists(src):
            choice[line_id] = src
elif '--picks' in args:
    p = os.path.join(CACHE, 'picks.json')
    if not os.path.exists(p):
        sys.exit('no .cache/picks.json: press "Save picks" on the bake-off page and move the file there')
    for line_id, v in json.load(open(p, encoding='utf8')).items():
        if v != 'current':
            choice[line_id] = os.path.join(ENGINES, *v.split('/'))
elif '--engine' in args:
    engine = args[args.index('--engine') + 1]
    take = args[args.index('--take') + 1] if '--take' in args else '0'
    folder = os.path.join(ENGINES, engine)
    for f in os.listdir(folder):
        if f.endswith(f'_{take}.wav'):
            choice[f[:-len(f'_{take}.wav')]] = os.path.join(folder, f)
else:
    sys.exit(__doc__)
if '--ids' in args:
    only = set(args[args.index('--ids') + 1].split(','))
    choice = {k: v for k, v in choice.items() if k in only}

backup = os.path.join(CACHE, 'takes_qwen')
if not os.path.exists(backup) and os.path.isdir(TAKES) and not dry:
    shutil.copytree(TAKES, backup)
    print('backed up the Qwen3 takes to', backup)
os.makedirs(TAKES, exist_ok=True)
for line_id, src in sorted(choice.items()):
    if not os.path.exists(src):
        print('missing', src)
        continue
    print(('would use ' if dry else 'use ') + os.path.relpath(src, CACHE), '->', line_id)
    if not dry:
        shutil.copyfile(src, os.path.join(TAKES, line_id + '.wav'))
if not dry:
    export()
