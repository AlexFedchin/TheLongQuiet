"""The Long Quiet — in-game art generated locally with SDXL (diffusers).

Paintings, snapshots and children's drawings used as textures, plus the loading-screen key art.
Candidates go to scripts/art/.cache/out/; the chosen ones are copied to public/art/ by pick.py
(or by hand). Text is never generated here — signs and labels are drawn in the game.

    <venv>/python scripts/art/generate.py [shot ...] [--seeds N]
"""
import argparse
import os
import time

import torch

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.environ.get('SDXL_MODELS', r'F:\LastBastion\last-bastion\scripts\art\.cache\models')
OUT = os.path.join(HERE, '.cache', 'out')

PAINT = 'flat vector illustration, layered silhouettes, soft gradients, limited warm palette, screen print poster, minimal, clean shapes'
NEG_PAINT = 'text, letters, watermark, logo, signature, photo, photorealistic, 3d render, people, blurry, lowres, noisy'

# name: (engine, width, height, prompt, style, negative)
SHOTS = {
    'keyart': ('sdxl', 1344, 768,
               'wide landscape of a mountain basin at sunset, layered blue and purple mountain ridges, a tiny fire lookout tower on a far peak, dark pine forest in the foreground, a small log cabin with one lit window in a meadow, orange and pink sky',
               PAINT + ', national park travel poster art', NEG_PAINT),
    'poster': ('sdxl', 832, 1088,
               'pine forest and mountains at sunset with a large setting sun, vertical poster composition, empty band at the bottom',
               PAINT + ', vintage 1970s forest service poster', NEG_PAINT),
    'calendar': ('sdxl', 1024, 768,
                 'calm alpine lake reflecting pine trees and snowy peaks, morning light',
                 'gouache painting, 1980s wall calendar art, soft brush strokes, muted warm colors', NEG_PAINT),
    'dock_polaroid': ('realvis', 832, 832,
                      'faded 1979 polaroid snapshot, a father and a small girl seen from behind standing at the end of a wooden dock on a mountain lake, pine forest, summer',
                      'washed out colors, light leak, film grain, soft focus, vintage photograph', 'text, watermark, faces, modern, sharp, oversaturated, deformed'),
    'coast_photo': ('realvis', 960, 768,
                    'faded 1987 snapshot of two people seen from behind sitting on a driftwood log on a grey pacific beach, overcast, waves',
                    'washed out colors, film grain, vintage photograph, soft', 'text, watermark, faces, modern, sharp, oversaturated, deformed'),
    'drawing_tower': ('sdxl', 1024, 768,
                      "child's crayon drawing on lined notebook paper, a tall radio tower with zigzag lines, two stick figures holding hands, a big one and a small one, green pine trees, yellow sun",
                      'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_castle': ('sdxl', 1024, 768,
                       "child's crayon drawing on paper, a church steeple sticking out of a blue lake, little fish, mountains, a stick figure on the shore",
                       'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_cabin': ('sdxl', 1024, 768,
                      "child's crayon drawing on paper, a little brown log cabin with smoke from the chimney, a dad and a girl, a deer, pine trees, stars at night",
                      'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    # six more for the board in the mine (nine drawings, none the same)
    'drawing_lookout': ('sdxl', 1024, 768,
                        "child's crayon drawing on paper, a tall fire lookout tower on top of a pointy mountain, a woman with brown hair waving from the window, big binoculars, blue sky, fluffy clouds, a bird",
                        'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_fishing': ('sdxl', 1024, 768,
                        "child's crayon drawing on paper, a wooden dock on a blue lake, a big stick figure and a small stick figure fishing with long rods, a huge orange fish jumping, yellow sun with rays",
                        'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_deer': ('sdxl', 1024, 768,
                     "child's crayon drawing on paper, a brown deer and a baby deer in a green meadow, yellow and orange trees, purple flowers, a rainbow",
                     'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_cart': ('sdxl', 1024, 768,
                     "child's crayon drawing on paper, a little rusty mine cart on railroad tracks going into a black hole in a grey mountain, rocks, a small stick figure girl with a yellow flashlight",
                     'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_towers': ('sdxl', 1024, 768,
                       "child's crayon drawing on dark blue paper, three tall radio towers with red lights on top on three hills, a big yellow moon with a face, lots of stars, black pine trees",
                       'naive art by an eight year old, wax crayon texture, scribbly, white paper', 'text, letters, watermark, photo, realistic, adult art, digital'),
    'drawing_adult': ('sdxl', 1024, 768,
                      "a careful drawing by an adult imitating a child's crayon drawing, a little girl with yellow pigtails holding a flashlight, standing by a pine tree, heavy pressed crayon lines, colouring kept neatly inside the lines, stiff and too tidy",
                      'crayon on white paper, slightly sad, deliberate strokes', 'text, letters, watermark, photo, realistic, digital, painting'),
}


def load(engine):
    from diffusers import StableDiffusionXLPipeline, AutoencoderKL, DPMSolverMultistepScheduler
    vae = AutoencoderKL.from_pretrained(os.path.join(MODELS, 'sdxl-vae-fix'), torch_dtype=torch.float16)
    pipe = StableDiffusionXLPipeline.from_pretrained(os.path.join(MODELS, engine), vae=vae, torch_dtype=torch.float16, variant='fp16')
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    return pipe


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shots', nargs='*')
    ap.add_argument('--seeds', type=int, default=2)
    ap.add_argument('--seed', type=int, default=7)
    a = ap.parse_args()
    names = a.shots or list(SHOTS)
    for engine in ('sdxl', 'realvis'):
        todo = [n for n in names if SHOTS[n][0] == engine]
        if not todo:
            continue
        pipe = load(engine)
        os.makedirs(OUT, exist_ok=True)
        for n in todo:
            _, w, h, prompt, style, neg = SHOTS[n]
            for k in range(a.seeds):
                seed = a.seed + k
                path = os.path.join(OUT, f'{n}_{seed}.png')
                if os.path.exists(path):
                    continue
                t0 = time.time()
                g = torch.Generator('cpu').manual_seed(seed)
                img = pipe(prompt, prompt_2=prompt + ', ' + style, negative_prompt=neg, width=w, height=h,
                           num_inference_steps=30, guidance_scale=6.0 if engine == 'sdxl' else 4.5, generator=g).images[0]
                img.save(path)
                print(f'{n} seed {seed}: {time.time() - t0:.1f} s', flush=True)
        del pipe
        torch.cuda.empty_cache()


if __name__ == '__main__':
    main()
