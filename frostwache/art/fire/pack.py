"""Picture book for the fire in fx.js from the raw frames of sim.c.
   python3 art/fire/pack.py <folder with flame.raw pool.raw blast.raw>
Grey sheet of 2048 x 2048, 16 cells a row: 64 looping frames of a flame, 64 of a
pool, 32 of a blast (heat), the same 32 (soot). Heat is stored as its root."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

src = Path(sys.argv[1])
sheet = np.zeros((2048, 2048), np.float32)


def put(frames, top):
    n, h, w = frames.shape
    for i, f in enumerate(frames):
        sheet[top + i // 16 * h:top + (i // 16 + 1) * h, i % 16 * w:(i % 16 + 1) * w] = f


edge = np.minimum(np.arange(128), np.arange(128)[::-1]) / 5
edge = np.clip(edge, 0, 1)
for name, top in (('flame', 0), ('pool', 768)):
    a = np.fromfile(src / f'{name}.raw', 'f4').reshape(-1, 2, 192, 128)[:, 0]
    loop = a[:64].copy()
    for i in range(16):  # run the tail into the start
        k = i / 16
        loop[i] = a[64 + i] * (1 - k) + a[i] * k
    peak = np.percentile(loop, 99.7)
    print(name, 'peak', peak)
    tall = np.clip(np.minimum(np.arange(192), np.arange(192)[::-1]) / 5, 0, 1)
    put(np.sqrt(np.clip(loop / peak, 0, 1)) * edge * tall[:, None], top)
a = np.fromfile(src / 'blast.raw', 'f4').reshape(-1, 2, 128, 128)
put(np.sqrt(np.clip(a[:, 0] / np.percentile(a[:6, 0], 99.5), 0, 1)) * edge * edge[:, None], 1536)
put(np.clip(a[:, 1], 0, 1) * edge * edge[:, None], 1792)
out = Path(__file__).resolve().parents[2] / 'game/assets/textures/fire.webp'
Image.fromarray((sheet * 255 + .5).astype(np.uint8)).convert('RGB').save(out, quality=82, method=6)
print(out, out.stat().st_size // 1024, 'KB')
