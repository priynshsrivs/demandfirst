# Photo render, X-ray render and projected seam lines of the draped hoodie.
# One mesh, one camera, one texture space, so every layer registers exactly.
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
argv = sys.argv[1:]; SCALE = float(argv[0]) if argv else 0.4; WHAT = argv[1] if len(argv) > 1 else "photo,xray,lines"; HERE = os.path.dirname(os.path.abspath(__file__)); OUTD = os.path.join(HERE, "out")
d = np.load("final.npz"); A = json.load(open("atlas.json")); names = json.loads(str(d["names"])); edges = json.loads(str(d["edges"])); uv = d["uv"].astype(float); pid = d["pid"]; weld = d["weld"]; faces = d["faces"]
wc = np.zeros((weld.max()+1, 3)); wc[weld] = d["co"]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
org = np.array([A["org"][names[k]] for k in pid]); lo = np.array([A["box"][names[k]][0] for k in pid]); auv = (uv-lo+A["M"]+org)/[A["W"], A["H"]]
def smooth(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)
def make(name, verts, tris, uvs, mats, matidx):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in t) for t in tris]); me.update()
    lay = me.uv_layers.new(name="UV"); lay.data.foreach_set("uv", np.asarray(uvs, np.float32).ravel())
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set("material_index", np.asarray(matidx, np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(tris), bool)); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
# ---------------------------------------------------------------- materials
def img(path, colour=False):
    i = bpy.data.images.load(os.path.join(HERE, path)); i.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; return i
MASK, HGT, XR = img("mask.png"), img("height.png"), img("xray.png")
def srgb(h): c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]; return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def fabric(name, base, thread, letter, rib=1.0, sheen=.16, inside=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    b.inputs["Roughness"].default_value = .93; b.inputs["Specular IOR Level"].default_value = .10; b.inputs["Sheen Weight"].default_value = sheen; b.inputs["Sheen Roughness"].default_value = .45; b.inputs["Sheen Tint"].default_value = srgb("#AEB9D2")
    u = N.new("ShaderNodeUVMap"); u.uv_map = "UV"
    grain = N.new("ShaderNodeTexNoise"); grain.inputs["Scale"].default_value = 1500 if not inside else 900; grain.inputs["Detail"].default_value = 3
    blot = N.new("ShaderNodeTexNoise"); blot.inputs["Scale"].default_value = 26; blot.inputs["Detail"].default_value = 4
    for n in (grain, blot): L.new(u.outputs[0], n.inputs["Vector"])
    vary = N.new("ShaderNodeMix"); vary.data_type = 'RGBA'; vary.blend_type = 'MULTIPLY'; vary.inputs[0].default_value = 1; vary.inputs[6].default_value = srgb(base)
    mr = N.new("ShaderNodeMath"); mr.operation = 'MULTIPLY_ADD'; mr.inputs[1].default_value = .55; mr.inputs[2].default_value = .72
    mix0 = N.new("ShaderNodeMath"); mix0.operation = 'MULTIPLY_ADD'; mix0.inputs[1].default_value = .65; L.new(grain.outputs[0], mix0.inputs[0]); hf = N.new("ShaderNodeMath"); hf.operation = 'MULTIPLY'; hf.inputs[1].default_value = .35; L.new(blot.outputs[0], hf.inputs[0]); L.new(hf.outputs[0], mix0.inputs[2])
    L.new(mix0.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], vary.inputs[7]); col = vary.outputs[2]
    bump2 = N.new("ShaderNodeBump"); bump2.inputs["Strength"].default_value = .28 if not inside else .6; bump2.inputs["Distance"].default_value = .0010 if not inside else .002; L.new(grain.outputs[0], bump2.inputs["Height"])
    if not inside:
        t = N.new("ShaderNodeTexImage"); t.image = MASK; t.interpolation = 'Cubic'; L.new(u.outputs[0], t.inputs[0]); s = N.new("ShaderNodeSeparateColor"); L.new(t.outputs[0], s.inputs[0])
        for ch, c in ((1, thread), (0, letter)):
            x = N.new("ShaderNodeMix"); x.data_type = 'RGBA'; L.new(s.outputs[ch], x.inputs[0]); L.new(col, x.inputs[6]); x.inputs[7].default_value = srgb(c); col = x.outputs[2]
        dk = N.new("ShaderNodeMix"); dk.data_type = 'RGBA'; dk.blend_type = 'MULTIPLY'; sub = N.new("ShaderNodeMath"); sub.operation = 'MULTIPLY'; sub.inputs[1].default_value = .0; L.new(s.outputs[2], sub.inputs[0]); L.new(sub.outputs[0], dk.inputs[0]); L.new(col, dk.inputs[6]); dk.inputs[7].default_value = (.5, .5, .5, 1); col = dk.outputs[2]
        h = N.new("ShaderNodeTexImage"); h.image = HGT; h.interpolation = 'Cubic'; L.new(u.outputs[0], h.inputs[0]); bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .95; bump.inputs["Distance"].default_value = .0085; L.new(h.outputs[0], bump.inputs["Height"]); L.new(bump2.outputs[0], bump.inputs["Normal"]); L.new(bump.outputs[0], b.inputs["Normal"])
    else: L.new(bump2.outputs[0], b.inputs["Normal"])
    L.new(col, b.inputs["Base Color"]); return m
def plain(name, colour, rough, metal=0): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = srgb(colour); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; return m
def xray(name, text, seams=1.0, density=.030):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); out = N.new("ShaderNodeOutputMaterial"); g = N.new("ShaderNodeNewGeometry")
    dt = N.new("ShaderNodeVectorMath"); dt.operation = 'DOT_PRODUCT'; L.new(g.outputs["Normal"], dt.inputs[0]); L.new(g.outputs["Incoming"], dt.inputs[1]); ab = N.new("ShaderNodeMath"); ab.operation = 'ABSOLUTE'; L.new(dt.outputs["Value"], ab.inputs[0]); mx = N.new("ShaderNodeMath"); mx.operation = 'MAXIMUM'; mx.inputs[1].default_value = .13; L.new(ab.outputs[0], mx.inputs[0]); dv = N.new("ShaderNodeMath"); dv.operation = 'DIVIDE'; dv.inputs[0].default_value = density; L.new(mx.outputs[0], dv.inputs[1])
    cc = N.new("ShaderNodeCombineColor"); L.new(dv.outputs[0], cc.inputs[0])
    if seams or text:
        u = N.new("ShaderNodeUVMap"); u.uv_map = "UV"; t = N.new("ShaderNodeTexImage"); t.image = XR; t.interpolation = 'Cubic'; L.new(u.outputs[0], t.inputs[0]); s = N.new("ShaderNodeSeparateColor"); L.new(t.outputs[0], s.inputs[0])
        a = N.new("ShaderNodeMath"); a.operation = 'MULTIPLY'; a.inputs[1].default_value = .34*seams; L.new(s.outputs[0], a.inputs[0]); b = N.new("ShaderNodeMath"); b.operation = 'MULTIPLY_ADD'; b.inputs[1].default_value = .75*seams; L.new(s.outputs[1], b.inputs[0]); L.new(a.outputs[0], b.inputs[2]); L.new(b.outputs[0], cc.inputs[1])
        if text: f = N.new("ShaderNodeMath"); f.operation = 'SUBTRACT'; f.inputs[0].default_value = 1; L.new(g.outputs["Backfacing"], f.inputs[1]); k = N.new("ShaderNodeMath"); k.operation = 'MULTIPLY'; L.new(f.outputs[0], k.inputs[0]); L.new(s.outputs[2], k.inputs[1]); k2 = N.new("ShaderNodeMath"); k2.operation = 'MULTIPLY'; k2.inputs[1].default_value = .7*text; L.new(k.outputs[0], k2.inputs[0]); L.new(k2.outputs[0], cc.inputs[2])
    e = N.new("ShaderNodeEmission"); L.new(cc.outputs[0], e.inputs[0]); tr = N.new("ShaderNodeBsdfTransparent"); ad = N.new("ShaderNodeAddShader"); L.new(e.outputs[0], ad.inputs[0]); L.new(tr.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], out.inputs[0]); return m
NAVY = "#1D2740"; mats = {"body": fabric("body", NAVY, "#46547A", "#ECEAE1"), "inside": fabric("inside", "#2C3853", NAVY, NAVY, sheen=.35, inside=True), "cord": plain("cord", "#D9D6CB", .85), "metal": plain("metal", "#B9BDBD", .28, 1)}
xm = {"front": xray("xf", 1.0), "back": xray("xb", 0, .35, .022), "sleeve": xray("xs", .9), "hood": xray("xh", .9), "rib": xray("xr", 0, .8, .055), "pocket": xray("xp", 0, 1.0, .035), "cord": xray("xc", 0, 0, .10), "metal": xray("xm", 0, 0, .55)}
# ---------------------------------------------------------------- meshes
F = weld[faces]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, UF = F[ok], faces[ok]; fp = pid[UF[:, 0]]
# outward normals: compare each panel with the direction away from its own axis
v0, v1, v2 = wc[F[:, 0]], wc[F[:, 1]], wc[F[:, 2]]; fn = np.cross(v1-v0, v2-v0); fc = (v0+v1+v2)/3
for k, n in enumerate(names):
    s = fp == k; c = fc[s]
    if n.startswith(("front", "back", "rib")): out = c*[1, 1, 0]
    elif n.startswith("hood"): out = c-np.array([0, .01, 1.62])
    else: ax = np.linalg.lstsq(np.c_[c[:, 2], np.ones(len(c))], c[:, :2], rcond=None)[0]; out = np.c_[c[:, :2]-np.c_[c[:, 2], np.ones(len(c))]@ax, np.zeros(len(c))]
    if (fn[s]*out).sum() < 0: F[s] = F[s][:, ::-1]; UF[s] = UF[s][:, ::-1]
panel_kind = [("rib" if n.startswith(("rib", "cuff")) else "sleeve" if n.startswith("sleeve") else "hood" if n.startswith("hood") else n) for n in names]
order = ["front", "back", "sleeve", "hood", "rib"]; midx = np.array([order.index(panel_kind[k]) for k in fp])
body = make("hoodie", wc, F, auv[UF.ravel()], [mats["body"], mats["inside"]], np.zeros(len(F), int))
vn = np.zeros_like(wc); nn = np.cross(wc[F[:, 1]]-wc[F[:, 0]], wc[F[:, 2]]-wc[F[:, 0]])
for i in range(3): np.add.at(vn, F[:, i], nn)
vn /= np.linalg.norm(vn, axis=1)[:, None]+1e-12
# pocket: lifted copy of the front inside its outline, open at the two slants
PK = np.array(A["pocket"], float); fr = fp == names.index("front")
def inside(poly, p):
    r = np.zeros(len(p), bool); j = len(poly)-1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        with np.errstate(divide='ignore', invalid='ignore'): r ^= ((yi > p[:, 1]) != (yj > p[:, 1])) & (p[:, 0] < (xj-xi)*(p[:, 1]-yi)/(yj-yi)+xi)
        j = i
    return r
def segd(p, a, b): ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1)[:, None]; return np.linalg.norm(p-(a+t*ab), axis=1)
sel = fr & inside(PK, uv[UF].mean(1)); PU = UF[sel]; ids, inv = np.unique(PU, return_inverse=True); inv = inv.reshape(PU.shape); pu = uv[ids]
sewn = np.min([segd(pu, PK[a], PK[b]) for a, b in ((0, 1), (2, 3), (4, 5), (5, 0))], axis=0); slant = np.min([segd(pu, PK[a], PK[b]) for a, b in ((1, 2), (3, 4))], axis=0)
lift = .0022+.0040*smooth(sewn/4.5)+.0062*np.exp(-slant/1.6)*smooth(sewn/2.6); pv = wc[weld[ids]]+vn[weld[ids]]*lift[:, None]
pocket = make("pocket", pv, inv, auv[PU.ravel()], [mats["body"], mats["inside"]], np.zeros(len(inv), int))
def mods(o, thick):
    s = o.modifiers.new("sub", "SUBSURF"); s.levels = s.render_levels = 2; s.uv_smooth = 'PRESERVE_BOUNDARIES'; t = o.modifiers.new("sol", "SOLIDIFY"); t.thickness = thick; t.offset = -1; t.material_offset = 1; t.material_offset_rim = 0; return t
sol = [mods(body, .0024), mods(pocket, .0022)]
# drawcords: from the hood's eyelets down the chest
def on_panel(nm, q):
    k = names.index(nm); fs = np.where(fp == k)[0]; a, b, c = (uv[UF[fs, i]] for i in range(3)); q = np.asarray(q, float); T = np.stack([b-a, c-a], -1); det = T[:, 0, 0]*T[:, 1, 1]-T[:, 0, 1]*T[:, 1, 0]; r = q-a
    s = (r[:, 0]*T[:, 1, 1]-r[:, 1]*T[:, 0, 1])/det; t = (T[:, 0, 0]*r[:, 1]-T[:, 1, 0]*r[:, 0])/det; w = np.c_[1-s-t, s, t]; i = int(np.argmax(w.min(1))); W = np.clip(w[i], 0, 1); W /= W.sum(); vi = F[fs[i]]
    n = (W[:, None]*vn[vi]).sum(0); return (W[:, None]*wc[vi]).sum(0), n/np.linalg.norm(n)
cords, metals = [], []
for sgn, nm, ln, sway in ((1, "R", 27.5, .5), (-1, "L", 30.5, -.2)):
    p0, n0 = on_panel("hood"+nm, (1.55, 3.4)); pts = [p0+n0*.0015, p0+n0*.0085+np.array([0, 0, -.004])]
    for t in np.linspace(0, 1, 12): p, n = on_panel("front", (sgn*(3.3+1.0*t+sway*math.sin(t*3.0)), 53.2-ln*t)); pts.append(p+n*(.0062+.0012*math.sin(t*5)))
    cu = bpy.data.curves.new("cord"+nm, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0026; cu.bevel_resolution = 5; cu.resolution_u = 14; sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.order_u = 4; sp.use_endpoint_u = True
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new("cord"+nm, cu); cu.materials.append(mats["cord"]); sc.collection.objects.link(o); cords.append(o)
    a, b = Vector(pts[-2]), Vector(pts[-1]); dr = (b-a).normalized(); bpy.ops.mesh.primitive_cylinder_add(radius=.0033, depth=.021, vertices=24, location=b+dr*.008); tip = bpy.context.object; tip.rotation_euler = dr.to_track_quat('Z', 'Y').to_euler(); tip.data.materials.append(mats["metal"]); metals.append(tip)
    bpy.ops.mesh.primitive_torus_add(major_radius=.0058, minor_radius=.0015, location=Vector(p0+n0*.0012), major_segments=36, minor_segments=10); r = bpy.context.object; r.rotation_euler = Vector(n0).to_track_quat('Z', 'Y').to_euler(); r.data.materials.append(mats["metal"]); metals.append(r)
for m in metals:
    for p in m.data.polygons: p.use_smooth = True
# ---------------------------------------------------------------- camera and light
ZC, FH, DIST = 1.250, 1.200, 4.6; cam = bpy.data.cameras.new("cam"); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.lens = 36*DIST/FH; co = bpy.data.objects.new("cam", cam); co.location = (0, -DIST, ZC+.10); co.rotation_euler = (Vector((0, 0, ZC))-co.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co
RX, RY = 2000, 2500; sc.render.resolution_x, sc.render.resolution_y = RX, RY; sc.render.resolution_percentage = int(SCALE*100)
def area(loc, size, power, colour=(1, 1, 1), aim=(0, 0, 1.25)): l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.size = size; l.color = colour; o = bpy.data.objects.new("a", l); o.location = loc; o.rotation_euler = (Vector(aim)-o.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
area((-2.0, -2.0, 2.7), .9, 95, (1, .97, .93)); area((2.4, -2.2, 1.5), 1.8, 20, (.90, .95, 1)); area((-1.7, 1.5, 1.9), .8, 100, (.93, .97, 1)); area((1.7, 1.4, 1.8), .8, 120, (.93, .97, 1)); area((0, .6, 3.0), 1.0, 40); area((0, -2.6, .3), 1.6, 6); area((0, -3.2, 1.75), .7, 9, aim=(0, 0, 1.62))
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.82, .88, .95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .16
sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for dv in pr.devices: dv.use = dv.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
if "photo" in WHAT:
    sc.cycles.samples = 220 if SCALE > .8 else 96; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .62
    sc.render.filepath = os.path.join(OUTD, "photo.png"); bpy.ops.render.render(write_still=True)
if "xray" in WHAT:
    for s in sol: s.show_viewport = s.show_render = False
    body.data.materials.clear()
    for n in order: body.data.materials.append(xm[n])
    body.data.polygons.foreach_set("material_index", midx.astype(np.int32)); body.data.update(); pocket.data.materials.clear(); pocket.data.materials.append(xm["pocket"])
    for c in cords: c.data.materials.clear(); c.data.materials.append(xm["cord"])
    for m in metals: m.data.materials.clear(); m.data.materials.append(xm["metal"])
    sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64; sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; w.node_tree.nodes["Background"].inputs[1].default_value = 0; sc.render.film_transparent = False; sc.render.image_settings.color_mode = 'RGB'
    sc.render.filepath = os.path.join(OUTD, "xray_raw.png"); bpy.ops.render.render(write_still=True)
if "lines" in WHAT:
    for s in sol: s.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); trees = []
    for o in (body, pocket): e = o.evaluated_get(dg); me = e.to_mesh(); trees.append(BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])); e.to_mesh_clear()
    eye = Vector(co.location)
    def proj(p, tree=0, tol=.012):
        q = trees[tree].find_nearest(Vector(p))[0]; c = world_to_camera_view(sc, co, q); dirv = (q-eye).normalized(); far = (q-eye).length; vis = 1
        for t in trees:
            h = t.ray_cast(eye, dirv); vis &= int(h[0] is None or h[3] > far-tol)
        return [round(c.x*1000, 1), round((1-c.y)*1250, 1), vis]
    def flat(nm, pts): return [proj(on_panel(nm, q)[0]) for q in pts]
    out = {"size": [1000, 1250], "seams": {}, "stitch": {}, "points": {}}
    for n in names:
        for e in edges[n]: out["seams"][f"{n}.{e}"] = [proj(wc[weld[i]]) for i in edges[n][e]]
    dense = lambda a, b: [tuple(np.array(a)+(np.array(b)-np.array(a))*t) for t in np.linspace(0, 1, max(3, int(np.hypot(*(np.array(b)-np.array(a)))/.7)))]
    out["seams"]["pocket"] = [p for a, b in zip(A["pocket"][:-1], A["pocket"][1:]) for p in flat("front", dense(a, b))]
    for i, g in enumerate(A["letters"]): out["seams"][f"letter{i}"] = [p for a, b in zip(g, g[1:]+g[:1]) for p in flat("front", dense(a, b))]
    P = {"hoodEdge": ("hoodR", (0.4, 20)), "drawcord": ("front", (3.9, 36)), "chest": ("front", (0, 43.5)), "pocketSlant": ("front", (13.5, 14.5)), "rib": ("ribF", (-18, -3.5)), "armhole": ("front", (-24.5, 50)), "side": ("front", (28.6, 22)), "cuff": ("cuffL", (0, -3.5)), "sleeve": ("sleeveL", (0, -24)), "shoulder": ("front", (17, 63.2)), "body": ("front", (-14, 28)), "neck": ("front", (0, 55.5)), "hem": ("front", (10, 0.6))}
    for k, (n, q) in P.items(): out["points"][k] = proj(on_panel(n, q)[0])
    json.dump(out, open(os.path.join(OUTD, "lines.json"), "w")); print("points", out["points"])
print("DONE")
