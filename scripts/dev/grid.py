# Unlabelled contact sheet with N columns (for animation frames): python scripts/dev/grid.py out.png cols img1 img2 ...
import sys
from PIL import Image
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; s = min(1, 1500 / (w * cols))
W, H = int(w * s), int(h * s)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, H * rows))
for i, im in enumerate(ims): sheet.paste(im.resize((W, H)), ((i % cols) * W, (i // cols) * H))
sheet.save(out)
