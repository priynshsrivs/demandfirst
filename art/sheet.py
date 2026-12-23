import sys, numpy as np
from PIL import Image
p=Image.open("out/photo.png").convert("RGBA"); x=np.asarray(Image.open("out/xray_raw.png").convert("RGB"),np.float32)/255
def comp(bg):
    b=Image.new("RGBA",p.size,bg); b.alpha_composite(p); return b.convert("RGB")
def grade(x):
    d=np.clip(x[...,0],0,1); d=1-np.exp(-d*1.9); l=np.clip(x[...,1],0,1.2); t=np.clip(x[...,2],0,1)
    c=lambda h: np.array([int(h[i:i+2],16) for i in (1,3,5)])/255
    plate,deep,mid,hi=c("#0C1311"),c("#1E5A4C"),c("#62C3A9"),c("#EAF7F2")
    out=plate+(deep-plate)*np.clip(d*1.35,0,1)[...,None]; out=out+(mid-out)*np.clip(np.clip(d-.45,0,1)*1.3,0,1)[...,None]
    out=out+(c("#A9BDB6")-out)*np.clip(t*.92,0,1)[...,None]; out=out+(mid-out)*np.clip(l*1.25,0,1)[...,None]; out=out+(hi-out)*np.clip((l-.42)*1.5,0,1)[...,None]
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8))
g=grade(x); g.save("out/xray_g.png"); W=p.width; s=Image.new("RGB",(W*3,p.height)); s.paste(comp("#F6F8F7"),(0,0)); s.paste(comp("#0F1614"),(W,0)); s.paste(g,(W*2,0)); s.resize((2400,1000),Image.LANCZOS).save("out/sheet.png"); print(p.size)
