"""Copy chosen SDXL candidates into public/art/ at game resolution.

    <venv>/python scripts/art/pick.py                 # first seed of every shot
    <venv>/python scripts/art/pick.py poster=8 keyart=7
Also writes scripts/art/.cache/contact.jpg — a contact sheet of all candidates for review.
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(HERE, '.cache', 'out')
DST = os.path.join(ROOT, 'public', 'art')
SIZE = {'keyart': (1600, 914), 'poster': (512, 670), 'calendar': (512, 384), 'dock_polaroid': (256, 256),
        'coast_photo': (384, 307), 'drawing_tower': (512, 384), 'drawing_castle': (512, 384), 'drawing_cabin': (512, 384)}


def main():
    os.makedirs(DST, exist_ok=True)
    choice = dict(a.split('=') for a in sys.argv[1:] if '=' in a)
    files = sorted(glob.glob(os.path.join(SRC, '*.png')))
    # contact sheet
    thumbs = []
    for f in files:
        im = Image.open(f).convert('RGB')
        im.thumbnail((360, 260))
        canvas = Image.new('RGB', (370, 290), (27, 18, 32))
        canvas.paste(im, ((370 - im.width) // 2, 5))
        ImageDraw.Draw(canvas).text((8, 272), os.path.basename(f)[:-4], fill=(244, 234, 214))
        thumbs.append(canvas)
    if thumbs:
        cols = 4
        rows = (len(thumbs) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * 370, rows * 290), (27, 18, 32))
        for i, t in enumerate(thumbs):
            sheet.paste(t, ((i % cols) * 370, (i // cols) * 290))
        sheet.save(os.path.join(HERE, '.cache', 'contact.jpg'), quality=85)
    for shot, size in SIZE.items():
        seed = choice.get(shot)
        cands = [f for f in files if os.path.basename(f).startswith(shot + '_')]
        if not cands:
            continue
        pick = next((f for f in cands if f.endswith(f'_{seed}.png')), cands[0]) if seed else cands[0]
        im = Image.open(pick).convert('RGB')
        im = im.resize(size, Image.LANCZOS)
        im.save(os.path.join(DST, shot + '.jpg'), quality=88)
        print(shot, '<-', os.path.basename(pick))


if __name__ == '__main__':
    main()
