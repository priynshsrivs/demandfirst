# Turns the seam lines into the 500 stitches the page draws, one per buyer.
import json, numpy as np, random
from PIL import Image, ImageDraw
L=json.load(open("out/lines.json")); a=Image.open("out/photo.png").convert("RGBA").getchannel("A").resize((1000,1250),Image.LANCZOS); m=np.asarray(a)>110
# outer contour by square tracing
H,W=m.shape; ys,xs=np.where(m); start=(int(ys[0]),int(xs[0])); D=[(0,-1),(-1,-1),(-1,0),(-1,1),(0,1),(1,1),(1,0),(1,-1)]
def at(p): return 0<=p[0]<H and 0<=p[1]<W and m[p]
path=[start]; cur=start; back=0
for _ in range(30000):
    for i in range(1,9):
        k=(back+i)%8; n=(cur[0]+D[k][0],cur[1]+D[k][1])
        if at(n):
            pr=(cur[0]+D[(k-1)%8][0],cur[1]+D[(k-1)%8][1]); back=D.index((pr[0]-n[0],pr[1]-n[1])); cur=n; break
    path.append(cur)
    if cur==start and len(path)>50: break
sil=np.array(path,float)[:,::-1]
k=np.ones(9)/9; pad=np.r_[sil[-4:],sil,sil[:4]]; sil=np.c_[np.convolve(pad[:,0],k,"valid"),np.convolve(pad[:,1],k,"valid")]
def vis(pts):
    out,cur=[],[]
    for x,y,v in pts:
        if v: cur.append((x,y))
        else:
            if len(cur)>2: out.append(np.array(cur))
            cur=[]
    if len(cur)>2: out.append(np.array(cur))
    return out
lines=[("silhouette",sil)]
for n in ("front.neckR","front.neckL","front.armR","front.armL","front.hem","sleeveR.cuff","sleeveL.cuff","pocket","letter0","letter1","letter2","hoodR.face","hoodL.face"):
    for seg in vis([(x,y,1) for x,y,_ in L["seams"][n]] if n=="pocket" else L["seams"][n]): lines.append((n,seg))
ln=[np.linalg.norm(np.diff(p,axis=0),axis=1).sum() for _,p in lines]; w=[1.0 if n[0]=="silhouette" else 1.0 for n in lines]
N=500; tot=sum(ln); cnt=[max(2,int(round(N*l/tot))) for l in ln]
while sum(cnt)!=N: i=int(np.argmax(cnt)); cnt[i]+=1 if sum(cnt)<N else -1
marks=[]
for (n,p),c,l in zip(lines,cnt,ln):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    for i in range(c):
        t=(i+.5)*l/c; x,y=np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1]); x2,y2=np.interp(t+3,s,p[:,0]),np.interp(t+3,s,p[:,1]); x1,y1=np.interp(t-3,s,p[:,0]),np.interp(t-3,s,p[:,1]); marks.append([round(float(x),1),round(float(y),1),round(float(np.degrees(np.arctan2(y2-y1,x2-x1))),0)])
print(len(marks),"step",tot/N,dict(zip([n for n,_ in lines],cnt)))
json.dump({"marks":marks,"points":L["points"]},open("out/marks.json","w"))
im=Image.new("RGB",(1000,1250),"#F4F6FB"); dr=ImageDraw.Draw(im); h=tot/N*.36
for x,y,g in marks: c,s=np.cos(np.radians(g))*h,np.sin(np.radians(g))*h; dr.line([(x-c,y-s),(x+c,y+s)],fill="#14203A",width=4)
for k,(x,y,v) in L["points"].items(): dr.ellipse([x-5,y-5,x+5,y+5],fill="#B3261E"); dr.text((x+8,y-6),k,fill="#B3261E")
im.save("out/marks.png")
