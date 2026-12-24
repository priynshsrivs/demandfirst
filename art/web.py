# Writes the pictures the site loads.   usage: python web.py ../src/assets
import os, sys
import numpy as np
from PIL import Image
hero, out = (os.path.join(sys.argv[1], d) for d in ("art", "products"))
for d in (hero, out): os.makedirs(d, exist_ok=True)
photo = Image.open("out/photo.png").convert("RGBA")
for w in (1200, 720):
    r = photo.resize((w, w*5//4), Image.LANCZOS); f = f"{hero}/hoodie-{w}"; r.save(f+".avif", quality=62, speed=3); r.save(f+".webp", quality=84, method=6); print("hero", w, os.path.getsize(f+".avif")//1024, os.path.getsize(f+".webp")//1024)
# the products: each on its own soft shadow, which has to end before the picture does
def ss(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)
def ready(n):
    if n == "hoodie":
        p = photo.crop(photo.getbbox()); h = 1230; p = p.resize((round(p.width*h/p.height), h), Image.LANCZOS); s = Image.new("RGBA", (1280, 1280)); s.paste(p, ((1280-p.width)//2, 25)); return s
    a = np.asarray(Image.open(f"prod/{n}-raw.png").convert("RGBA"), np.float32)/255; H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; edge = np.minimum.reduce([x, y, W-1-x, H-1-y])/W
    shade = (a[..., :3].max(-1) < .05) & (a[..., 3] < .97); k = np.where(shade, .8*ss(edge/.13), 1); a[..., 3] *= k; a[shade, :3] = np.array([18, 28, 58])/255; return Image.fromarray((a*255+.5).astype(np.uint8), "RGBA")
for n in ("hoodie", "tshirt", "bottle", "notebook", "keyboard", "package"):
    s = ready(n); row = []
    for w in (640, 320):
        r = s.resize((w, w), Image.LANCZOS)
        for ext, kw in (("avif", dict(quality=60, speed=3)), ("webp", dict(quality=82, method=6))): f = f"{out}/{n}-{w}.{ext}"; r.save(f, **kw); row.append(f"{w}{ext[0]} {os.path.getsize(f)/1024:.0f}")
    print(n, *row)
