"""June's textures, repainted from the model's own maps (Woman character by Incod ART 3D, CC BY 4.0) to fit the game:
auburn hair going grey instead of black, brown leather boots instead of red plaid sneakers, faded and muddy jeans,
a cream knit sweater instead of the black tank top, and a brown wool coat (worn as a shell over the body, built in
the game from the body mesh). The skin keeps its painting, a little weathered.

    python scripts/models/june_textures.py [woman-character.zip]   -> public/models/june_*.jpg
"""
import io
import random
import sys
import zipfile

import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else '../woman-character.zip'
OUT = 'public/models/'
z = zipfile.ZipFile(SRC)
rng = np.random.default_rng(7)


def tex(name):
    return np.asarray(Image.open(io.BytesIO(z.read(f'textures/femeie_1_{name}_Diffuse.png'))).convert('RGB')).astype(np.float32) / 255


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def noise(h, w, scale, seed):
    r = np.random.default_rng(seed)
    small = r.random((max(2, h // scale), max(2, w // scale))).astype(np.float32)
    return np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255


def save(a, name, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(OUT + name, quality=88)
    print(OUT + name, im.size)


def grade(L, dark, light):
    dark, light = np.array(dark, np.float32) / 255, np.array(light, np.float32) / 255
    return dark + (light - dark) * L[..., None]


# skin: as painted, warmed a touch and roughened (weather, a smear of grey mud here and there)
skin = tex('Body')
h, w, _ = skin.shape
mud = (noise(h, w, 24, 1) > 0.88) * noise(h, w, 4, 2) * 0.22
# (a little darker and warmer than painted: under a flashlight at arm's length the pale skin went chalk white)
skin = skin * np.array([0.9, 0.84, 0.78]) * (0.95 + noise(h, w, 2, 3)[..., None] * 0.08)
skin = skin * (1 - mud[..., None]) + np.array([0.42, 0.39, 0.34]) * mud[..., None]
# the hair painted on the scalp (top left of the atlas): black there too, so the same auburn as the hair cards
Ls = lum(skin)
scalp = np.zeros_like(Ls, bool); scalp[: int(h * 0.2), : int(w * 0.45)] = True
scalp &= Ls < 0.3
skin[scalp] = grade(np.clip(Ls[scalp] * 3, 0, 1), (30, 14, 9), (120, 66, 40))
save(skin, 'june_body.jpg')
# the eyelashes are a strip of the body atlas cut out by its opacity map (drawn solid they were black crescents)
Image.open(io.BytesIO(z.read('textures/femeie_1_Body_Opacity.png'))).convert('L').resize((512, 512), Image.LANCZOS).save(OUT + 'june_lash_alpha.png')
print(OUT + 'june_lash_alpha.png')


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


# hair: a soft auburn-brown going grey. The source is near-black with thin bright strand lines; stretched to full range
# those lines read as wood grain, and its UV islands sit at different brightness (a hard seam over the crown). So: the
# brightness of each island is evened out (divided by its local mean), the strands are softened and kept low-contrast,
# and the dark end is lifted so the underside of the bob isn't a black hole round her face.
hair = tex('Hair')
L = lum(hair)
h, w = L.shape
isl = blur(L, 2) > 0.035                                      # painted islands vs the empty background
islf = isl.astype(np.float32)
local = blur(L * islf, 40) / np.maximum(blur(islf, 40), 1e-3)  # each island's own mean brightness, smoothly
Ln = np.where(isl, L / np.maximum(local, 1e-3), 1.0)
Ln = np.clip(Ln * 0.5 + blur(Ln / 2.2, 1.2) * 2.2 * 0.5, 0, 2.2) / 2.2   # strands softened
Ln = np.clip(0.45 + (Ln - Ln[isl].mean()) * 1.3, 0, 1)
col = grade(Ln, (40, 23, 15), (124, 74, 46)) * (0.96 + noise(h, w, 24, 11)[..., None] * 0.08)
streak = np.asarray(Image.fromarray((rng.random((h, 10)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
greyA = np.clip((streak - 0.78) * 3, 0, 1)[..., None] * 0.35
grey = grade(Ln, (110, 102, 96), (178, 170, 162))
save(col * (1 - greyA) + grey * greyA, 'june_hair.jpg')

# boots: the sneaker's plaid uppers become brown leather; its white rubber a dark sole; the laces stay tan
sh = tex('Shoes')
L = lum(sh)
sat = sh.max(-1) - sh.min(-1)
# the plaid smoothed out of the shading (seams, stitching and creases stay)
Lb = np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))).astype(np.float32) / 255
Ls = np.clip(L * 0.35 + Lb * 0.65, 0, 1)
leather = grade(np.clip((Ls - 0.25) * 1.6, 0, 1), (38, 22, 13), (122, 78, 46)) * (0.92 + noise(*L.shape, 3, 4)[..., None] * 0.14)
rubber = grade(L, (18, 15, 13), (52, 46, 40))
white = ((L > 0.72) & (sat < 0.12))[..., None]
boots = np.where(white, rubber, leather)
mudB = (noise(*L.shape, 10, 5) > 0.7)[..., None] * 0.3
save(boots * (1 - mudB) + np.array([0.38, 0.33, 0.27]) * mudB, 'june_boots.jpg')

# jeans: faded, a little greyer, mud splashed up from below
jn = tex('Bottom')
L = lum(jn)
jn = jn * 0.8 + L[..., None] * 0.2
jn = jn * np.array([0.98, 1.0, 0.96]) + 0.04
mudJ = (noise(*L.shape, 14, 6) > 0.62) * noise(*L.shape, 3, 7) * 0.55
save(jn * (1 - mudJ[..., None]) + np.array([0.4, 0.36, 0.3]) * mudJ[..., None], 'june_jeans.jpg')

# sweater: a cream fisherman's knit where the black tank top was (its own seams and folds kept as shading)
top = tex('Top')
L = lum(top)
L = np.clip((L - L.min()) / (np.percentile(L, 99) - L.min() + 1e-6), 0, 1)
h, w = L.shape
yy, xx = np.mgrid[0:h, 0:w]
knit = 0.88 + 0.12 * np.abs(np.sin(xx * 0.55)) * (0.7 + 0.3 * np.sin(yy * 0.9 + np.sin(xx * 0.2) * 2))
save(grade(0.55 + L * 0.45, (120, 108, 86), (214, 202, 176)) * knit[..., None], 'june_sweater.jpg')

# coat: Daniel's heavy brown wool, a herringbone weave (tiles anywhere: the shell uses the body's UVs)
S = 512
yy, xx = np.mgrid[0:S, 0:S]
herring = (((xx // 6) % 2) * 2 - 1) * ((yy + xx) % 12 < 6) * 0.05 + 0.5
wool = grade(np.clip(herring + (noise(S, S, 2, 8) - 0.5) * 0.25 + (noise(S, S, 32, 9) - 0.5) * 0.2, 0, 1), (38, 30, 23), (90, 74, 56))
save(wool, 'june_coat.jpg')

# gloves: the studded leather fingerless gloves become plain charcoal knit ones (their seams and folds kept as shading,
# the studs and the punk patches smoothed out)
gl = tex('Glove')
L = lum(gl)
Lb = blur(L, 5)
Lg = np.clip((L * 0.3 + Lb * 0.7 - 0.02) * 3.2, 0, 1)
h, w = L.shape
yy, xx = np.mgrid[0:h, 0:w]
rib = 0.9 + 0.1 * np.abs(np.sin(xx * 0.9))
save(grade(0.35 + Lg * 0.65, (26, 24, 24), (78, 72, 66)) * rib[..., None] * (0.94 + noise(h, w, 3, 12)[..., None] * 0.1), 'june_gloves.jpg', 512)
