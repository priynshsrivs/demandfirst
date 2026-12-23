# Cuts a hoodie from flat pattern pieces (cm), sews it around a hidden form with
# Blender's cloth solver and saves the draped mesh. UV = pattern space, so any line
# drawn on the flat pattern can be found again on the 3D garment.
import bpy, math, sys, time, json
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

H = float(sys.argv[1]) if len(sys.argv) > 1 else 1.4
OUT = sys.argv[2] if len(sys.argv) > 2 else "hoodie_sim"
FR_SEW, FR_DOWN, FR_END = 40, 60, 125
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, FR_END

def bez(*p, n=80):
    t = np.linspace(0, 1, n)[:, None]; p = [np.array(q, float) for q in p]
    if len(p) == 2: return p[0]*(1-t)+p[1]*t
    if len(p) == 3: return p[0]*(1-t)**2+2*p[1]*(1-t)*t+p[2]*t**2
    return p[0]*(1-t)**3+3*p[1]*(1-t)**2*t+3*p[2]*(1-t)*t**2+p[3]*t**3
def length(c): return float(np.linalg.norm(np.diff(c, axis=0), axis=1).sum())
def resample(c, n):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s = np.linspace(0, d[-1], n+1)
    return np.c_[np.interp(s, d, c[:, 0]), np.interp(s, d, c[:, 1])]
def inside(poly, pts):
    x, y = pts[:, 0], pts[:, 1]; r = np.zeros(len(pts), bool); j = len(poly)-1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        with np.errstate(divide='ignore', invalid='ignore'):
            c = ((yi > y) != (yj > y)) & (x < (xj-xi)*(y-yi)/(yj-yi)+xi)
        r ^= c; j = i
    return r
def dist_to_poly(poly, pts):
    a = poly; b = np.roll(poly, -1, 0); ab = b-a; best = np.full(len(pts), 1e9)
    for i in range(len(a)):
        t = np.clip(((pts-a[i])@ab[i])/(ab[i]@ab[i]+1e-12), 0, 1)[:, None]
        best = np.minimum(best, np.linalg.norm(pts-(a[i]+t*ab[i]), axis=1))
    return best

class Panel:
    def __init__(s, name, edges, counts, place, rest=lambda p: p, flip=False, inner=None):
        s.name, s.place, s.rest, s.flip = name, place, rest, flip
        loop, s.edge = [], {}
        for (en, curve), n in zip(edges, counts):
            pts = resample(curve, n); start = len(loop); loop += [tuple(q) for q in pts[:-1]]
            s.edge[en] = list(range(start, start+n+1))
        m = len(loop)
        for en in s.edge: s.edge[en] = [i % m for i in s.edge[en]]
        b = np.array(loop); lo, hi = b.min(0), b.max(0)
        gx = np.arange(lo[0], hi[0]+H, H); gy = np.arange(lo[1], hi[1]+H, H*0.866)
        g = np.array([(x+(H/2 if k % 2 else 0), y) for k, y in enumerate(gy) for x in gx])
        g = g[inside(b, g)]; g = g[dist_to_poly(b, g) > H*0.55]
        cons = [(i, (i+1) % m) for i in range(m)]; extra = np.empty((0, 2)); s.inner = []
        if inner is not None:
            pts = [resample(np.array([a, c], float), max(2, int(round(np.hypot(c[0]-a[0], c[1]-a[1])/H)))) for a, c in zip(inner[:-1], inner[1:])]
            extra = np.r_[tuple(q[:-1] for q in pts)+(np.array([inner[-1]], float),)]
            on = [int(np.argmin(np.linalg.norm(b-q, axis=1))) for q in (extra[0], extra[-1])]   # the two ends sit on the hem
            mid = extra[1:-1]; g = g[np.min(np.linalg.norm(g[:, None]-mid[None], axis=2), axis=1) > H*0.6]
            ids = [on[0]]+[m+i for i in range(len(mid))]+[on[1]]; s.inner = ids; cons += list(zip(ids[:-1], ids[1:])); extra = mid
        allp = np.r_[b, extra, g]
        v, _, f, *_ = delaunay_2d_cdt([Vector(q) for q in allp], cons, [], 1, 1e-6)
        assert len(v) == len(allp), (name, len(v), len(allp))
        s.uv = np.array([tuple(q) for q in v]); s.faces = [tuple(q)[::-1] if flip else tuple(q) for q in f]

seg = lambda L: max(3, int(round(L/H)))
W, HEM, UA, SHX, SHY, NX, NY = 30, 29, 38, 25.2, 61.0, 9.2, 66.0
def body(neck_y):
    neck = bez((NX, NY), (NX-0.6, neck_y+(NY-neck_y)*0.35), (NX*0.55, neck_y), (0, neck_y))
    arm = bez((W, UA), (W-4.6, UA+5), (SHX-1.9, UA+13), (SHX, SHY))
    m = lambda c: (c*[-1, 1])[::-1]
    side = bez((HEM, 0), (W, UA)); sh = bez((SHX, SHY), (NX, NY))
    return [("hem", bez((-HEM, 0), (HEM, 0))), ("sideR", side), ("armR", arm), ("shR", sh), ("neckR", neck), ("neckL", m(neck)), ("shL", m(sh)), ("armL", m(arm)), ("sideL", m(side))]
fE, bE = body(56.0), body(63.6)
nHem, nSide, nArm, nSh = seg(58), seg(length(fE[1][1])), seg(length(fE[2][1])), seg(length(fE[3][1]))
nNF, nNB = seg(length(fE[4][1])), seg(length(bE[4][1]))
Z0, A, B = 0.815, 0.232, 0.150
def place_body(sign):
    def f(p):
        x, y = p; phi = x/30*(math.pi/2)*0.985; s = min(1, max(0, (y-43)/23))
        return (A*math.sin(phi)*(1-0.05*s), sign*(-B)*math.cos(phi)*(1-0.62*s*s), Z0+y/100)
    return f
front = Panel("front", fE, [nHem, nSide, nArm, nSh, nNF, nNF, nSh, nArm, nSide], place_body(1), inner=[(-17, 0), (-17, 7.5), (-11, 19.5), (11, 19.5), (17, 7.5), (17, 0)])
back = Panel("back", bE, [nHem, nSide, nArm, nSh, nNB, nNB, nSh, nArm, nSide], place_body(-1), flip=True)

TH0 = math.radians(48)
elbow = lambda t: -max(0.0, t-0.27)*math.tan(math.radians(11))
SW, CW, CAP, SL = 23.5, 14.0, 8.5, 51.0
def sleeve(sgn):
    capF = bez((-SW, 0), (-SW+8, 0.4), (-9.5, CAP), (0, CAP)); capB = bez((0, CAP), (9.5, CAP), (SW-8, 0.4), (SW, 0))
    edges = [("capF", capF[::-1]), ("underF", bez((-SW, 0), (-CW, -SL))), ("cuff", bez((-CW, -SL), (CW, -SL))), ("underB", bez((CW, -SL), (SW, 0))), ("capB", capB[::-1])]
    tip = np.array([sgn*(A*math.sin(SHX/30*math.pi/2*.985)*.95+0.008), 0, Z0+SHY/100])
    d = np.array([sgn*math.sin(TH0), 0, -math.cos(TH0)]); n = np.array([sgn*math.cos(TH0), 0, math.sin(TH0)]); bn = np.array([0, 1, 0])
    def f(p):
        x, y = p; k = min(1, max(0, -y/SL)); w = SW+(CW-SW)*k; r = w/math.pi/100; psi = x/w*math.pi*0.97
        return tuple(tip+d*(CAP-y)/100+n*(r*math.cos(psi)-r*0.75)+bn*(r*math.sin(psi)+elbow((CAP-y)/100)))
    return edges, f, (tip, d, n, bn)
def cuff(sgn, fr):
    tip, d, n, bn = fr; r = CW/math.pi/100
    def f(p):
        x, y = p; psi = x/CW*math.pi*0.97
        return tuple(tip+d*(CAP+SL-y)/100+n*(r*math.cos(psi)-r*0.75)+bn*(r*math.sin(psi)+elbow((CAP+SL-y)/100)))
    return [("bottom", bez((-CW, -7), (CW, -7))), ("sB", bez((CW, -7), (CW, 0))), ("top", bez((CW, 0), (-CW, 0))), ("sF", bez((-CW, 0), (-CW, -7)))], f
panels, sleeves = [front, back], {}
nCuff, nRibH = seg(2*CW), max(4, seg(7))
for sgn, nm in ((1, "R"), (-1, "L")):
    e, f, fr = sleeve(sgn); nU = seg(length(e[1][1]))
    p = Panel("sleeve"+nm, e, [nArm, nU, nCuff, nU, nArm], f, flip=(sgn < 0)); panels.append(p)
    ce, cf = cuff(sgn, fr)
    c = Panel("cuff"+nm, ce, [nCuff, nRibH, nCuff, nRibH], cf, rest=lambda q: (q[0]*0.68, q[1]), flip=(sgn < 0)); panels.append(c); sleeves[nm] = fr
def rib(sign):
    g = place_body(sign)
    return Panel("ribF" if sign > 0 else "ribB", [("bottom", bez((-HEM, -7), (HEM, -7))), ("sR", bez((HEM, -7), (HEM, 0))), ("top", bez((HEM, 0), (-HEM, 0))), ("sL", bez((-HEM, 0), (-HEM, -7)))],
                 [nHem, nRibH, nHem, nRibH], g, rest=lambda q: (q[0]*0.76, q[1]), flip=(sign < 0))
panels += [rib(1), rib(-1)]
neckB = bez((0, 0), (8, -1.4), (16, -1.0), (24.5, 1.5)); crown = bez((24.5, 1.5), (31.5, 12), (31.5, 36.0), (14, 37.6)); crown = np.r_[crown, bez((14, 37.6), (6, 38.1), (0, 36.6))[1:]]
nCr, nFace = seg(length(crown)), seg(36.6)
crownP = resample(crown, 160)
def hood(sgn):
    c, sn = math.cos(math.radians(14)), math.sin(math.radians(14))
    def f(p):
        dcr = float(np.min(np.linalg.norm(crownP-np.array(p), axis=1))); R = 11.5
        k = min(dcr, R)/R; x = 0.004+0.118*math.sqrt(max(0, 1-(1-k)**2))
        # pull the panel in where it wraps over, keeping lengths close to the flat piece
        u, v = p[0]/100-0.135, p[1]/100
        w = max(0, 1-dcr/R); top = max(0, min(1, (p[1]-20)/18)); bk = max(0, min(1, (p[0]-10)/14))
        v -= 0.034*w*top; u -= 0.034*w*bk
        nk = max(0, 1-p[1]/9.0); x = x*(1-nk*0.35)
        return (sgn*x, 0.005+u*c-v*sn*0.55, 1.462+v*c+u*sn*0.9)
    return f
neck = resample(neckB, nNF+nNB)
for sgn, nm in ((1, "R"), (-1, "L")):
    panels.append(Panel("hood"+nm, [("neck", neckB), ("crown", crown), ("face", bez((0, 36.6), (0, 0)))], [nNF+nNB, nCr, nFace], hood(sgn), flip=(sgn < 0)))

# ---- one mesh, sewing springs as loose edges
off, verts, rest, faces, uvs, pid = {}, [], [], [], [], []
for k, p in enumerate(panels):
    off[p.name] = len(verts)
    verts += [p.place(q) for q in p.uv]; uvs += [tuple(q) for q in p.uv]; pid += [k]*len(p.uv)
    rest += [(p.rest(q)[0]/100+k*2.0, p.rest(q)[1]/100, 0) for q in p.uv]
    faces += [tuple(i+off[p.name] for i in f) for f in p.faces]
E = lambda pn, en, rev=False: [i+off[pn] for i in ([*P[pn].edge[en]][::-1] if rev else P[pn].edge[en])]
P = {p.name: p for p in panels}
seams = {}
def sew(name, a, b):
    assert len(a) == len(b), (name, len(a), len(b)); seams[name] = list(zip(a, b))
for s in "RL":
    sew("side"+s, E("front", "side"+s), E("back", "side"+s)); sew("shoulder"+s, E("front", "sh"+s), E("back", "sh"+s))
    up = (s == "R")   # armR runs underarm to tip, armL runs tip to underarm
    sew("armF"+s, E("front", "arm"+s, up), E("sleeve"+s, "capF"))
    sew("armB"+s, E("back", "arm"+s, up), E("sleeve"+s, "capB", True))
    sew("under"+s, E("sleeve"+s, "underF"), E("sleeve"+s, "underB", True))
    sew("cuffseam"+s, E("sleeve"+s, "cuff"), E("cuff"+s, "top", True)); sew("cuffside"+s, E("cuff"+s, "sF"), E("cuff"+s, "sB", True))
    sew("ribside"+s, E("ribF", "s"+s), E("ribB", "s"+s))
    hn = E("hood"+s, "neck"); nf = E("front", "neck"+s, s == "R"); nb = E("back", "neck"+s, s == "L")
    sew("neckF"+s, nf, hn[:nNF+1]); sew("neckB"+s, nb, hn[nNF:])
sew("hemF", E("front", "hem"), E("ribF", "top", True)); sew("hemB", E("back", "hem"), E("ribB", "top", True)); sew("crown", E("hoodR", "crown"), E("hoodL", "crown"))
gaps = {k: float(np.mean([np.linalg.norm(np.array(verts[a])-np.array(verts[b])) for a, b in v])) for k, v in seams.items()}
print("verts", len(verts), "faces", len(faces), "gaps cm", {k: round(v*100, 1) for k, v in gaps.items()}, flush=True)
edges = [e for v in seams.values() for e in v]
me = bpy.data.meshes.new("hoodie"); me.from_pydata(verts, edges, faces); me.update()
ob = bpy.data.objects.new("hoodie", me); scene.collection.objects.link(ob)
ob.shape_key_add(name="Basis"); rk = ob.shape_key_add(name="Flat"); rk.data.foreach_set("co", np.array(rest, np.float32).ravel()); rk.value = 0

# ---- hidden form
def ell(name, c, r, seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg//2, radius=1, location=c); o = bpy.context.object; o.name = name; o.scale = r; return o
def join_remesh(objs, name, vox, sm):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = o.modifiers.new("r", "REMESH"); m.mode = 'VOXEL'; m.voxel_size = vox; bpy.ops.object.modifier_apply(modifier="r")
    m = o.modifiers.new("s", "SMOOTH"); m.factor = 0.5; m.iterations = sm; bpy.ops.object.modifier_apply(modifier="s"); return o
torso = join_remesh([ell("a", (0, 0.0, 1.25), (0.178, 0.118, 0.19)), ell("b", (0, 0.0, 1.05), (0.160, 0.108, 0.20)), ell("c", (0, 0.0, 0.90), (0.176, 0.118, 0.17)),
    ell("c2", (0, 0.0, 0.76), (0.166, 0.112, 0.17)), ell("d", (0.10, 0.008, 1.385), (0.105, 0.075, 0.062)), ell("e", (-0.10, 0.008, 1.385), (0.105, 0.075, 0.062)), ell("f", (0, 0.005, 1.46), (0.062, 0.064, 0.10))], "torso", 0.012, 14)
head = ell("head", (0, 0.012, 1.628), (0.097, 0.114, 0.152))
arms = []
for sgn in (1, -1):
    J = Vector((sgn*0.172, 0.005, 1.372))
    d = Vector((sgn*math.sin(TH0), 0, -math.cos(TH0)))
    bend = lambda t: Vector((0, elbow(t), 0))
    parts = [ell("u", J+d*t+bend(t), (r, r, r), 20) for t, r in [(0.0, .056), (.04, .057), (.08, .056), (.12, .054), (.16, .052), (.20, .050), (.24, .047), (.28, .045), (.32, .043), (.36, .040), (.40, .037), (.44, .034), (.48, .032), (.52, .0300), (.56, .0295), (.60, .029), (.64, .0285), (.68, .028), (.72, .028), (.76, .028), (.80, .028)]]
    a = join_remesh(parts, "arm", 0.010, 8); scene.cursor.location = J; bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); arms.append(a)
    a.rotation_mode = 'XYZ'
    turn = TH0-math.radians(15.5)
    for fr, v in ((1, 0), (FR_SEW, 0), (FR_DOWN, sgn*turn)):
        a.rotation_euler = (math.radians(-5)*(1 if fr == FR_DOWN else 0), v, 0); a.keyframe_insert("rotation_euler", frame=fr)
for o in [torso, head]+arms:
    o.modifiers.new("Collision", "COLLISION"); c = o.collision; c.thickness_outer = 0.006; c.thickness_inner = 0.05; c.cloth_friction = 12; c.damping = 0.6

def frame_co(o):
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); em = ev.to_mesh(); co = np.empty(len(em.vertices)*3, np.float32); em.vertices.foreach_get("co", co); ev.to_mesh_clear(); return co.reshape(-1, 3)
def cloth(o, sewing):
    m = o.modifiers.new("Cloth", "CLOTH"); cs, cc = m.settings, m.collision_settings
    cs.quality = 8; cs.mass = 0.25; cs.air_damping = 2.0
    g = o.vertex_groups.new(name="rib"); g.add(ribv, 1.0, 'REPLACE'); cs.vertex_group_structural_stiffness = "rib"
    cs.tension_stiffness = 22; cs.compression_stiffness = 9; cs.tension_stiffness_max = 70; cs.compression_stiffness_max = 40
    cs.shear_stiffness = 6; cs.bending_stiffness = 0.45; cs.vertex_group_bending = "rib"; cs.bending_stiffness_max = 1.4
    cs.tension_damping = cs.compression_damping = 6; cs.shear_damping = 5; cs.bending_damping = 0.8
    cc.use_collision = True; cc.distance_min = 0.004; cc.collision_quality = 3; cc.use_self_collision = True; cc.self_distance_min = 0.0035; cc.self_friction = 6
    if not sewing: cs.vertex_group_shrink = "rib"; cs.shrink_min = -0.03; cs.shrink_max = 0.17
    if sewing: cs.use_sewing_springs = True; cs.sewing_force_max = 12; cs.rest_shape_key = rk
    return m
t0 = time.time()
ribv = [i for i, k in enumerate(pid) if panels[k].name.startswith(("cuff", "rib"))]
m1 = cloth(ob, True); m1.settings.effector_weights.gravity = 0.15; m1.point_cache.frame_start, m1.point_cache.frame_end = 1, FR_SEW
for f in range(1, FR_SEW+1): scene.frame_set(f)
co = frame_co(ob); pairs = [e for v in seams.values() for e in v]
print(f"sewn {time.time()-t0:.0f}s mean gap {np.mean([np.linalg.norm(co[a]-co[b]) for a, b in pairs])*100:.2f} max {np.max([np.linalg.norm(co[a]-co[b]) for a, b in pairs])*100:.2f} cm top z {co[:,2].max():.2f}", flush=True)
par = list(range(len(co)))
def find(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for a, b in pairs: par[find(a)] = find(b)
roots = sorted({find(i) for i in range(len(co))}); rid = {r: k for k, r in enumerate(roots)}; weld = np.array([rid[find(i)] for i in range(len(co))])
wc = np.zeros((len(roots), 3)); cnt = np.zeros(len(roots)); np.add.at(wc, weld, co); np.add.at(cnt, weld, 1); wc /= cnt[:, None]
wf = [tuple(int(weld[i]) for i in f) for f in faces]; keep = [i for i, f in enumerate(wf) if len(set(f)) == 3]
ob.hide_viewport = True; ob.modifiers.remove(m1); scene.collection.objects.unlink(ob)
me2 = bpy.data.meshes.new("welded"); me2.from_pydata(wc.tolist(), [], [wf[i] for i in keep]); me2.update()
o2 = bpy.data.objects.new("welded", me2); scene.collection.objects.link(o2)
# relax stretched triangles along the seams a little before draping
sm = o2.modifiers.new("sm", "SMOOTH"); sm.factor = 0.35; sm.iterations = 2
vg = o2.vertex_groups.new(name="seam"); vg.add(sorted({int(weld[i]) for e in pairs for i in e}), 1.0, 'REPLACE'); sm.vertex_group = "seam"
bpy.context.view_layer.objects.active = o2; o2.select_set(True); bpy.ops.object.modifier_apply(modifier="sm")
ribv = sorted({int(weld[i]) for i in ribv}); m2 = cloth(o2, False)
hoodv = [i for i, k in enumerate(pid) if panels[k].name.startswith("hood")]
pin = o2.vertex_groups.new(name="pin")
for i in hoodv:
    y = uvs[i][1]; w = max(0.0, min(1.0, (y-17)/16)); w = w*w*(3-2*w)
    if w > 0.01: pin.add([int(weld[i])], w*0.9, 'REPLACE')
m2.settings.vertex_group_mass = "pin"; m2.settings.pin_stiffness = 0.35; m2.point_cache.frame_start, m2.point_cache.frame_end = FR_SEW, FR_END
m2.settings.effector_weights.gravity = 1.0
for a in arms:
    a.animation_data_clear(); s_ = 1 if a.location.x > 0 else -1
    for fr, v in ((FR_SEW, 0), (FR_SEW+4, 0), (FR_DOWN+22, s_*(TH0-math.radians(15.5)))): a.rotation_euler = (0, v, 0); a.keyframe_insert("rotation_euler", frame=fr)
for f in range(FR_SEW, FR_END+1):
    scene.frame_set(f)
    if f % 15 == 0: c = frame_co(o2); print(f"f{f} {time.time()-t0:.0f}s z[{c[:,2].min():.2f},{c[:,2].max():.2f}] x[{c[:,0].min():.2f},{c[:,0].max():.2f}]", flush=True)
c = frame_co(o2)
adj = [set() for _ in range(len(c))]
for f in wf:
    if len(set(f)) == 3:
        for i in range(3): adj[f[i]].update((f[(i+1) % 3], f[(i+2) % 3]))
ws = np.zeros(len(c))
for a, b in seams["crown"]: ws[int(weld[a])] = 1.0
for _ in range(5): ws = np.array([max(ws[i], 0.78*max((ws[j] for j in adj[i]), default=0)) for i in range(len(c))])
face_v = {int(weld[i]) for nm in ("hoodR", "hoodL") for i in E(nm, "face")}
for _ in range(16):
    avg = np.array([c[list(adj[i])].mean(0) if ws[i] > 0.05 else c[i] for i in range(len(c))])
    for i in face_v:
        nb = [j for j in adj[i] if j in face_v]
        if ws[i] > 0.05 and len(nb) >= 2: avg[i] = c[nb].mean(0)
    c = c+(avg-c)*(0.55*ws)[:, None]
full = c[weld]
np.savez_compressed(OUT+".npz", co=full, weld=weld, uv=np.array(uvs, np.float32), pid=np.array(pid, np.int32), faces=np.array([faces[i] for i in keep], np.int32), seams=json.dumps({k: [[int(a), int(b)] for a, b in v] for k, v in seams.items()}), names=json.dumps([p.name for p in panels]), pocket=np.array(front.inner, np.int32), edges=json.dumps({p.name: {e: [int(i+off[p.name]) for i in ix] for e, ix in p.edge.items()} for p in panels}))
print("saved", OUT, flush=True)
