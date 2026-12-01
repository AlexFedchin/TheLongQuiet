# Contact sheet for reviewing captures: python scripts/dev/sheet.py out.jpg a.png b.png ... (2 columns, labelled)
import sys
from PIL import Image, ImageDraw

out, files = sys.argv[1], sys.argv[2:]
W, H, cols = 800, 450, 2
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, H * rows), (27, 18, 32))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((W, H))
    x, y = (i % cols) * W, (i // cols) * H
    sheet.paste(im, (x, y))
    d.rectangle([x, y, x + 260, y + 22], fill=(0, 0, 0))
    d.text((x + 6, y + 5), f.replace('\\', '/').split('/')[-1], fill=(255, 220, 160))
sheet.save(out, quality=88)
