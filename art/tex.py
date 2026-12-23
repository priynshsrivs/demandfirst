# Paints the garment's textures in flat pattern space: masks and height for the
# photo render, seams/stitches/demand text for the X-ray. 1 cm = PX pixels.
import json, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC = sys.argv[1]; PX = 36; M = 2.0
d = np.load(SRC+".npz"); names = json.loads(str(d["names"])); edges = json.loads(str(d["edges"])); uv = d["uv"].astype(float); pid = d["pid"]
box = {n: (uv[pid == k].min(0), uv[pid == k].max(0)) for k, n in enumerate(names)}
size = {n: b[1]-b[0]+2*M for n, b in box.items()}
org, x = {}, 0.0
for n in ("front", "back", "sleeveR", "sleeveL"): org[n] = (x, 0.0); x += size[n][0]
W = x; row1 = max(size[n][1] for n in ("front", "back", "sleeveR", "sleeveL")); x = 0.0
for n in ("hoodR", "hoodL"): org[n] = (x, row1); x += size[n][0]
y = row1
for n in ("ribF", "ribB", "cuffR", "cuffL"): org[n] = (x, y); y += size[n][1]
Hh = max(y, row1+size["hoodR"][1]); WP, HP = int(round(W*PX)), int(round(Hh*PX))
def px(n, p):
    p = np.atleast_2d(np.asarray(p, float)); o = np.array(org[n]); q = (p-box[n][0]+M+o)*PX
    return np.c_[q[:, 0], HP-q[:, 1]]
def line(n, e): return uv[edges[n][e]]
def offset(c, o):
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]+1e-9
    return c+np.c_[-t[:, 1], t[:, 0]]*o
def walk(c, step):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; q = np.arange(0, s[-1], step)
    return np.c_[np.interp(q, s, c[:, 0]), np.interp(q, s, c[:, 1])]
new = lambda: Image.new("L", (WP, HP), 0)
tup = lambda a: [tuple(q) for q in a]
letters, thread, ribs, height_lines = new(), new(), new(), new()
xs, xt, xtext = new(), new(), new()
outline = {n: np.concatenate([line(n, e)[:-1] for e in edges[n]]) for n in names}
pocket = uv[d["pocket"]]
# ---- lettering
V = [(0, 9), (4.4, 9), (4.4, 7.6), (3.75, 7.6), (4.95, 3.1), (6.15, 7.6), (5.5, 7.6), (5.5, 9), (9.9, 9), (9.9, 7.6), (9.05, 7.6), (6.35, 0), (3.55, 0), (0.85, 7.6), (0, 7.6)]
I = [(0, 9), (4.6, 9), (4.6, 7.5), (3.55, 7.5), (3.55, 1.5), (4.6, 1.5), (4.6, 0), (0, 0), (0, 1.5), (1.05, 1.5), (1.05, 7.5), (0, 7.5)]
T = [(0, 9), (9, 9), (9, 6.2), (7.6, 6.2), (7.6, 7.4), (5.75, 7.4), (5.75, 1.5), (6.8, 1.5), (6.8, 0), (2.2, 0), (2.2, 1.5), (3.25, 1.5), (3.25, 7.4), (1.4, 7.4), (1.4, 6.2), (0, 6.2)]
k = 0.86; total = (9.9+1.0+4.6+1.0+9.0)*k; base = 39.6; ox = -total/2; glyphs = []
for g, w in ((V, 9.9), (I, 4.6), (T, 9.0)): glyphs.append(np.array(g)*k+[ox, base]); ox += (w+1.0)*k
dl = ImageDraw.Draw(letters)
for g in glyphs: dl.polygon(tup(px("front", g)), fill=255)
# ---- topstitching: panel, edge, distances from the seam
ST = [(p, e, (0.55,)) for p in ("front", "back") for e in ("shR", "shL", "armR", "armL")]+[(p, e, (0.45, 0.95)) for p in ("front", "back") for e in ("neckR", "neckL")]
ST += [(p, "hem", (0.45, 0.95)) for p in ("front", "back")]+[(p, "cuff", (0.45, 0.95)) for p in ("sleeveR", "sleeveL")]+[(p, e, o) for p in ("hoodR", "hoodL") for e, o in (("crown", (0.55,)), ("face", (2.3, 2.7)), ("neck", (0.45,)))]
dt, dx, dh = ImageDraw.Draw(thread), ImageDraw.Draw(xt), ImageDraw.Draw(height_lines)
def stitch(n, c, w=0.10):
    q = px(n, walk(c, 0.04)); on, off = 8, 3
    for i in range(0, len(q)-on, on+off):
        seg = tup(q[i:i+on]); dt.line(seg, fill=255, width=int(w*PX)); dx.line(seg, fill=255, width=int(0.09*PX))
for n, e, offs in ST:
    for o in offs: stitch(n, offset(line(n, e), o))
pk = [np.array(pocket)]
P = [(-17, 0), (-17, 7.5), (-11, 19.5), (11, 19.5), (17, 7.5), (17, 0)]
ctr = np.array([0, 9.0])
def seg(a, b, o):
    c = np.linspace(a, b, 40); t = np.array(b, float)-a; t /= np.linalg.norm(t); nrm = np.array([t[1], -t[0]]); return c+nrm*o
for i, offs in ((0, (0.4,)), (1, (0.5, 1.1)), (2, (0.45, 0.95)), (3, (0.5, 1.1)), (4, (0.4,))):
    for o in offs: stitch("front", seg(P[i], P[i+1], o))
# ---- rib knit runs along the length of cuffs and hem
dr = ImageDraw.Draw(ribs)
for n in ("ribF", "ribB", "cuffR", "cuffL"):
    lo, hi = box[n]
    for xx in np.arange(lo[0]-1, hi[0]+1, 0.46): a, b = px(n, [(xx, lo[1]-1)])[0], px(n, [(xx, hi[1]+1)])[0]; dr.line([tuple(a), tuple(b)], fill=255, width=int(0.24*PX))
ribs = ribs.filter(ImageFilter.GaussianBlur(2.6))
# ---- X-ray: seam allowance, overlock and outlines
ds = ImageDraw.Draw(xs)
SEW = {"front": ("sideR", "armR", "shR", "neckR", "neckL", "shL", "armL", "sideL", "hem"), "sleeveR": ("capF", "capB", "underF", "underB", "cuff"), "hoodR": ("neck", "crown"), "ribF": ("top", "sR", "sL"), "cuffR": ("top", "sF", "sB")}
SEW["back"] = SEW["front"]; SEW["sleeveL"] = SEW["sleeveR"]; SEW["hoodL"] = SEW["hoodR"]; SEW["ribB"] = SEW["ribF"]; SEW["cuffL"] = SEW["cuffR"]
for n, es in SEW.items():
    for e in es:
        c = line(n, e); a = px(n, c); b = px(n, offset(c, 0.95)); ds.polygon(tup(a)+tup(b[::-1]), fill=70)
for n, es in SEW.items():
    for e in es:
        c = line(n, e); ds.line(tup(px(n, offset(c, 0.06))), fill=255, width=5); ds.line(tup(px(n, offset(c, 0.95))), fill=150, width=2)
        w = walk(c, 0.18)
        if len(w) > 3:
            i, o = offset(w, 0.12), offset(w, 0.85); z = np.where((np.arange(len(w)) % 2 == 0)[:, None], i, o); ds.line(tup(px(n, z)), fill=135, width=2)
for n in ("hoodR", "hoodL"): ds.line(tup(px(n, offset(line(n, "face"), 0.05))), fill=255, width=6)
for n in ("ribF", "ribB"): ds.line(tup(px(n, offset(line(n, "bottom"), 0.05))), fill=255, width=6)
for n in ("cuffR", "cuffL"): ds.line(tup(px(n, offset(line(n, "bottom"), 0.05))), fill=255, width=6)
ds.line(tup(px("front", P)), fill=255, width=6)
for g in glyphs: ds.line(tup(px("front", np.r_[g, g[:1]])), fill=255, width=6)
hatch = new(); dhh = ImageDraw.Draw(hatch)
for q in np.arange(-60, 60, 0.42): dhh.line(tup(px("front", [(q, 30), (q+26, 56)])), fill=150, width=3)
xs = Image.fromarray(np.maximum(np.array(xs), np.where(np.array(letters) > 0, np.array(hatch), 0)))
# construction lines from the pattern: grain line and centre front
dg = ImageDraw.Draw(xs)
for n, a, b in (("front", (0, 1), (0, 38)), ("front", (0, 49), (0, 55.4)), ("sleeveR", (0, -50), (0, 7.5)), ("sleeveL", (0, -50), (0, 7.5))):
    w = px(n, np.linspace(a, b, int(abs(b[1]-a[1])/0.3)))
    for i in range(0, len(w)-4, 6): dg.line(tup(w[i:i+4]), fill=170, width=3)
# ---- the demands that made this pool, woven in as rows
corpus = json.load(open("D:/AI/demandfirst/src/data/corpus.json", encoding="utf8")); texts = [r[1] for r in corpus["rows"] if r[0] == 0 and r[5] != 2]
random.Random(4).shuffle(texts); texts = [t for t in texts if len(t) < 74]
font = ImageFont.truetype("../fonts/ttf/anek-latin.ttf", int(1.34*PX))
font.set_variation_by_axes([560, 88]); it = iter(texts*20)
def rows(n, pitch, vertical=False, keep=None):
    lo, hi = box[n]; w, h = (hi-lo)
    a = Image.new("L", (int((h if vertical else w)*PX), int((w if vertical else h)*PX)), 0); da = ImageDraw.Draw(a); yy = 0.25*PX; r = 0
    while yy < a.height:
        xx = -((r*7.3) % 11)*PX
        while xx < a.width:
            s = next(it).replace("₹", "Rs "); da.text((xx, yy), s, font=font, fill=255); xx += da.textlength(s, font=font)+1.1*PX
        yy += pitch*PX; r += 1
    if vertical: a = a.rotate(-90, expand=True)
    if n.endswith('L'): a = a.transpose(Image.FLIP_LEFT_RIGHT)   # left pieces are mirrored on the body
    clip = new(); poly = Image.new("L", (WP, HP), 0); ImageDraw.Draw(poly).polygon(tup(px(n, outline[n])), fill=255)
    x0, y0 = px(n, [(lo[0], hi[1])])[0]; crop = poly.crop((int(x0), int(y0), int(x0)+a.width, int(y0)+a.height)).filter(ImageFilter.MinFilter(3))
    inner = crop.resize((crop.width//8, crop.height//8)).filter(ImageFilter.MinFilter(9)).resize(crop.size); inner = inner.point(lambda v: 255 if v > 200 else 0)
    return a, inner, (int(x0), int(y0))
for n, v in (("front", False), ("sleeveR", True), ("sleeveL", True), ("hoodR", False), ("hoodL", False)):
    a, inner, at = rows(n, 1.86, v); xtext.paste(a, at, inner)
allp = np.concatenate(glyphs); lo_, hi_ = allp.min(0)-0.9, allp.max(0)+0.9; grown = new(); ImageDraw.Draw(grown).polygon(tup(px('front', [(lo_[0], lo_[1]), (hi_[0], lo_[1]), (hi_[0], hi_[1]), (lo_[0], hi_[1])])), fill=255); xtext = Image.fromarray(np.where(np.array(grown) > 0, 0, np.array(xtext)).astype(np.uint8))
# ---- height map: seams sink, thread and lettering rise
L = np.array(letters, np.float32)/255; TH = np.array(thread.filter(ImageFilter.GaussianBlur(1.0)), np.float32)/255; RB = np.array(ribs, np.float32)/255
gro = new(); dgr = ImageDraw.Draw(gro)
for n, es in SEW.items():
    for e in es: dgr.line(tup(px(n, line(n, e))), fill=255, width=int(0.42*PX))
G = np.array(gro.filter(ImageFilter.GaussianBlur(4.5)), np.float32)/255
soft = np.array(letters.filter(ImageFilter.GaussianBlur(3.2)), np.float32)/255
yy, xx = np.mgrid[0:HP, 0:WP]; satin = 0.5+0.5*np.sin((xx*0.94+yy*0.34)*2*np.pi/(0.135*PX)); border = np.clip((np.array(letters.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(5)), np.float32)/255), 0, 1)
hgt = 0.40-0.30*G+0.10*TH+0.16*RB+0.22*soft+0.035*satin*L*(border > 0.55)+0.03*np.exp(-((border-0.72)/0.12)**2)*L
hgt = np.clip(hgt, 0, 1)
Image.fromarray((hgt*65535).astype(np.uint16)).save("height.png")
Image.merge("RGB", (letters.filter(ImageFilter.GaussianBlur(0.7)), thread.filter(ImageFilter.GaussianBlur(0.7)), ribs)).save("mask.png")
Image.merge("RGB", (xs.filter(ImageFilter.GaussianBlur(0.8)), xt.filter(ImageFilter.GaussianBlur(0.7)), xtext.filter(ImageFilter.GaussianBlur(0.6)))).save("xray.png")
json.dump({"W": W, "H": Hh, "M": M, "org": org, "box": {n: [b[0].tolist(), b[1].tolist()] for n, b in box.items()}, "letters": [g.tolist() for g in glyphs], "stitches": [[n, e, list(o)] for n, e, o in ST], "pocket": P}, open("atlas.json", "w"))
print("atlas", WP, HP)
