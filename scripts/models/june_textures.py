"""June's colours. Her figure ("Casual NPC Woman | Free Low-Poly 3D Model" by Stan, Sketchfab, CC BY 4.0) is flat-shaded
from a 16x16 palette texture: every part of her points its UVs at the middle of one swatch. So she is repainted by
repainting the swatches she uses, and the model itself is untouched:

    pink shirt (1,15)/(2,14)  -> Daniel's heavy brown wool coat
    white front (0,0)         -> the cream knit sweater under it
    lilac trousers (5,12)     -> faded jeans; the belt (5,11) dark leather
    black flats (12,1)        -> brown leather boots
    dark hair (13,2)          -> auburn going grey; brows (13,3) a shade darker
    skin (13,13)              -> a touch warmer and less pale (outdoors all summer)

Swatches are (column, row) from the top left, 16 px each.

    python scripts/models/june_textures.py [palette.jpeg]   -> public/models/june_palette.png
"""
import sys

from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'scripts/models/.cache/npc/textures/6_characters_baseColor.jpeg'
OUT = 'public/models/june_palette.png'

COLOURS = {
    (1, 15): (92, 72, 52),     # coat
    (2, 14): (78, 60, 43),     # coat, the shaded panels
    (0, 0): (212, 199, 172),   # sweater
    (5, 12): (78, 92, 112),    # jeans
    (5, 11): (58, 40, 28),     # belt
    (12, 1): (88, 56, 34),     # boots
    (13, 2): (104, 62, 44),    # hair
    (13, 3): (78, 48, 34),     # brows
    (13, 13): (236, 192, 158), # skin
}

im = Image.open(SRC).convert('RGB')
px = im.load()
for (cx, cy), rgb in COLOURS.items():
    for y in range(cy * 16, cy * 16 + 16):
        for x in range(cx * 16, cx * 16 + 16):
            px[x, y] = rgb
im.save(OUT)
print(OUT, im.size)
