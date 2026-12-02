#!/bin/sh
# Re-shoots the loading-screen key art from the game itself (Mirror Lake at dusk, 2560x1440) into public/art/keyart.jpg.
# Run `npx vite build` first (capture runs dist/).
set -e
LQ_SIZE=2560x1440 node scripts/shots.mjs keyart_hi "debug&nohud&cam=30,5,82&look=95,6,-80&h=19.55&freeze=1"
python -c "
from PIL import Image; im=Image.open('captures/keyart_hi.png').convert('RGB'); w,h=im.size
im.crop(((w-2560)//2,(h-1440)//2,(w-2560)//2+2560,(h-1440)//2+1440)).save('public/art/keyart.jpg',quality=88,optimize=True,progressive=True)"
