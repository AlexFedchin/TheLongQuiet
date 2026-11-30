"""The Long Quiet — send chosen takes from an alternative engine to the game.

    python scripts/voice/use.py --picks              use .cache/picks.json (saved from the bake-off page)
    python scripts/voice/use.py --engine indextts    take 0 of that engine for every line it has
    ... [--take 2] [--dry]

Chosen takes are copied into .cache/takes/<id>.wav (the Qwen3 takes are backed up once to .cache/takes_qwen/),
then public/voice/*.ogg + lines.json are re-exported. Lines with no pick keep their current take.
Needs only numpy + soundfile, any of the voice venvs will do.
"""
import json
import os
import shutil
import sys

from common import CACHE, ENGINES, TAKES, export

args = sys.argv[1:]
dry = '--dry' in args
choice = {}
if '--picks' in args:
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
