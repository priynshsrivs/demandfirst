import os,json,sys
from PIL import Image, ImageEnhance
out=sys.argv[1]
p=Image.open("out/photo.png").convert("RGBA"); x=Image.open("out/xray_g.png").convert("RGB")
for name,im,qa,qw in (("hoodie",p,62,84),("xray",x,46,70)):
    for w in (1200,720):
        r=im.resize((w,w*5//4),Image.LANCZOS)
        r.save(f"{out}/{name}-{w}.avif",quality=qa,speed=3); r.save(f"{out}/{name}-{w}.webp",quality=qw,method=6)
        print(name,w,os.path.getsize(f"{out}/{name}-{w}.avif")//1024,"KB avif",os.path.getsize(f"{out}/{name}-{w}.webp")//1024,"KB webp")
