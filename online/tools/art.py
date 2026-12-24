#!/usr/bin/env python3
"""Makes the web-sized copies of Math Gator's pictures. Needs Pillow."""
from pathlib import Path
from PIL import Image

ONLINE = Path(__file__).resolve().parent.parent
ORIGINALS = ONLINE.parent / 'games/math/public/assets'
ART = ONLINE / 'web/math-gator/art'
SPRITES = {name: 0.5 for name in ('alligator', 'apples', 'bird', 'gorilla', 'hero', 'heroine', 'monkey', 'orangutan', 'parrot')}
SPRITES['apple_green'] = 0.25


def shrunk(name, scale, mode):
    picture = Image.open(ORIGINALS / f'{name}.png').convert(mode)
    return picture.resize((round(picture.width * scale), round(picture.height * scale)), Image.LANCZOS)


ART.mkdir(exist_ok=True)
for name, scale in SPRITES.items():
    shrunk(name, scale, 'RGBA').quantize(256, method=Image.Quantize.FASTOCTREE).save(ART / f'{name}.png', optimize=True)
shrunk('background', 0.75, 'RGB').save(ART / 'background.jpg', quality=82, optimize=True)
