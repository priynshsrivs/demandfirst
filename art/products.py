# Renders the other products a pool can be about, in the same light as the hoodie.
# usage: python products.py <scale> <comma separated names or all>
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "prod"); SCALE = float(sys.argv[1]); WHICH = sys.argv[2]
R = 1280; os.makedirs(OUT, exist_ok=True)
# the site's own typeface, at one weight, as a plain font file
FONT = os.path.join(OUT, "geologica-700.ttf"); site = TTFont(os.path.join(HERE, "../src/assets/fonts/geologica-latin.woff2")); site.flavor = None; instantiateVariableFont(site, {"wght": 700}).save(FONT)
# slab letters shared with the hoodie's embroidery
V = [(0, 9), (4.4, 9), (4.4, 7.6), (3.75, 7.6), (4.95, 3.1), (6.15, 7.6), (5.5, 7.6), (5.5, 9), (9.9, 9), (9.9, 7.6), (9.05, 7.6), (6.35, 0), (3.55, 0), (0.85, 7.6), (0, 7.6)]
I = [(0, 9), (4.6, 9), (4.6, 7.5), (3.55, 7.5), (3.55, 1.5), (4.6, 1.5), (4.6, 0), (0, 0), (0, 1.5), (1.05, 1.5), (1.05, 7.5), (0, 7.5)]
T = [(0, 9), (9, 9), (9, 6.2), (7.6, 6.2), (7.6, 7.4), (5.75, 7.4), (5.75, 1.5), (6.8, 1.5), (6.8, 0), (2.2, 0), (2.2, 1.5), (3.25, 1.5), (3.25, 7.4), (1.4, 7.4), (1.4, 6.2), (0, 6.2)]
def lettering(d, x, y, h, fill):
    k = h/9
    for g, w in ((V, 9.9), (I, 4.6), (T, 9.0)): d.polygon([(x+px*k, y+(9-py)*k) for px, py in g], fill=fill); x += (w+1.0)*k
WIDE = (9.9+4.6+9.0+2.0)/9
def lin(h): c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]; return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def fresh():
    global sc; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def add(o): sc.collection.objects.link(o); return o
def image(im, name): p = os.path.join(OUT, name+".png"); im.save(p); return bpy.data.images.load(p)
def mat(name, colour, rough=.5, metal=0, coat=0, grain=0, scale=400, sheen=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(colour); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .2; b.inputs["Sheen Weight"].default_value = sheen
    if grain: tc = N.new("ShaderNodeTexCoord"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 2; L.new(tc.outputs["Object"], n.inputs["Vector"]); bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = grain; bp.inputs["Distance"].default_value = .0006; L.new(n.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], b.inputs["Normal"])
    return m
def picture(m, img, uv="UV"):
    N, L = m.node_tree.nodes, m.node_tree.links; u = N.new("ShaderNodeUVMap"); u.uv_map = uv; t = N.new("ShaderNodeTexImage"); t.image = img; t.interpolation = 'Cubic'; L.new(u.outputs[0], t.inputs[0]); L.new(t.outputs[0], N["Principled BSDF"].inputs["Base Color"]); return t
def smooth(o, angle=40):
    for p in o.data.polygons: p.use_smooth = True
    m = o.modifiers.new("edge", "EDGE_SPLIT"); m.split_angle = math.radians(angle)
def box(name, size, loc, material, bevel=.002, seg=3, rot=0):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts); bm.to_mesh(me); bm.free(); o = add(bpy.data.objects.new(name, me)); o.location = loc; o.rotation_euler.z = rot; me.materials.append(material)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.harden_normals = False
    for p in me.polygons: p.use_smooth = True
    w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = False; return o
def lathe(name, prof, material, seg=160):
    prof = np.array(prof, float); n = len(prof); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; vs, fs, uvs = [], [], []
    for i in range(seg+1):
        a = 2*math.pi*i/seg
        for r, z in prof: vs.append((r*math.cos(a), r*math.sin(a), z))
    for i in range(seg):
        for j in range(n-1): a, b = i*n+j, (i+1)*n+j; fs.append((a, b, b+1, a+1)); uvs += [(i/seg, prof[j][1]), ((i+1)/seg, prof[j][1]), ((i+1)/seg, prof[j+1][1]), (i/seg, prof[j+1][1])]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); l = me.uv_layers.new(name="UV"); l.data.foreach_set("uv", np.array(uvs, np.float32).ravel()); me.materials.append(material); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = add(bpy.data.objects.new(name, me)); smooth(o, 50); return o
def arc(cx, cz, r, a0, a1, n=10): return [(cx+r*math.cos(math.radians(a)), cz+r*math.sin(math.radians(a))) for a in np.linspace(a0, a1, n)]
def area(loc, size, power, aim=(0, 0, 0), colour=(1, 1, 1)): l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.size = size; l.color = colour; o = add(bpy.data.objects.new("a", l)); o.location = loc; o.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
def shoot(name, target, dist, yaw, pitch, frame, floor=True, k=1.0, exposure=0.0, world=.55):
    """frame: how much of the world, in metres, fits the picture's width"""
    t = Vector(target); y, p = math.radians(yaw), math.radians(pitch); eye = t+Vector((math.sin(y)*math.cos(p), -math.cos(y)*math.cos(p), math.sin(p)))*dist
    c = bpy.data.cameras.new("c"); c.sensor_width = 36; c.lens = 36*dist/frame; co = add(bpy.data.objects.new("c", c)); co.location = eye; co.rotation_euler = (t-eye).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; f = frame
    area(t+Vector((-1.5*f, -1.1*f, 2.0*f)), 1.1*f, 62*f*f*k, t, (1, .98, .95)); area(t+Vector((1.9*f, -1.6*f, .9*f)), 1.7*f, 20*f*f*k, t, (.93, .97, 1)); area(t+Vector((.6*f, 1.9*f, 1.4*f)), 1.2*f, 46*f*f*k, t)
    if floor: bpy.ops.mesh.primitive_plane_add(size=20*f, location=(0, 0, 0)); bpy.context.object.is_shadow_catcher = True
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.90, .94, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = world
    sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = 200 if SCALE > .8 else 64; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = R; sc.render.resolution_percentage = int(SCALE*100)
    sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = exposure; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = os.path.join(OUT, name+"-raw.png"); s = time.time(); bpy.ops.render.render(write_still=True); print(name, f"{time.time()-s:.1f}s", flush=True)

def bottle():
    fresh(); s = .01; W, H = 2400, 1200; Z0, Z1 = 0.0, .27; im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im); cpp = 2*math.pi*4.1/W; hh = .27*100/H  # cm per pixel, both ways
    tmp = Image.new("L", (1400, 700), 0); lettering(ImageDraw.Draw(tmp), 40, 40, 380, 255); tmp = tmp.crop(tmp.getbbox()); w = 7.4; h = w/WIDE; tmp = tmp.resize((int(w/cpp), int(h/hh)), Image.LANCZOS); im.paste(tmp, (int(W*.75-tmp.width/2), int(H-(13.5+h/2)/hh)))
    for r in range(2): d.rectangle([W*.75-2.0/cpp, H-(10.2-r*.55)/hh, W*.75+2.0/cpp, H-(10.2-r*.55-.16)/hh], fill=255)
    coat = mat("coat", "#F7A90A", .42, 0, .12, .35, 2600); N, L = coat.node_tree.nodes, coat.node_tree.links; b = N["Principled BSDF"]; u = N.new("ShaderNodeUVMap"); u.uv_map = "UV"; mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1/.27, 1); L.new(u.outputs[0], mp.inputs[0]); t = N.new("ShaderNodeTexImage"); t.image = image(im, "bottle-mask"); t.image.colorspace_settings.name = 'Non-Color'; L.new(mp.outputs[0], t.inputs[0])
    for inp, a, c in (("Base Color", lin("#F7A90A"), lin("#C9CDD2")),): mx = N.new("ShaderNodeMix"); mx.data_type = 'RGBA'; L.new(t.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = a; mx.inputs[7].default_value = c; L.new(mx.outputs[2], b.inputs[inp])
    L.new(t.outputs[0], b.inputs["Metallic"])
    steel = mat("steel", "#D3D7DB", .24, 1); navy = mat("lid", "#1D2A4D", .46, 0, .1, .25, 2200)
    body = [(4.1, .75)]+[(4.1, z) for z in np.linspace(1, 18.4, 12)]+arc(1.5, 18.4, 2.6, 0, 62, 12)+[(2.62, 20.95), (2.5, 21.25), (2.46, 21.8)]
    lathe("body", [(r*s, z*s) for r, z in body], coat); lathe("base", [(r*s, z*s) for r, z in [(0, 0), (3.6, 0)]+arc(3.7, .3, .3, -90, 0, 6)+[(4.0, .74), (3.7, .76)]], steel); lathe("neck", [(r*s, z*s) for r, z in [(2.42, 21.6), (2.62, 21.7), (2.62, 22.35), (2.42, 22.45)]], steel)
    lid = lathe("lid", [(r*s, z*s) for r, z in [(2.3, 22.45), (2.95, 22.45), (3.02, 22.55), (3.02, 25.0)]+arc(2.62, 25.0, .4, 0, 90, 8)+[(0, 25.4)]], navy)
    for i in range(44): a = 2*math.pi*i/44; o = box("rib", (.12*s, .26*s, 2.0*s), (3.0*s*math.cos(a), 3.0*s*math.sin(a), 23.7*s), navy, .0005, 2, a)
    cu = bpy.data.curves.new("loop", 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0036; cu.bevel_resolution = 8; sp = cu.splines.new('BEZIER'); P = [(-2.0, 25.0), (-1.75, 27.0), (0, 27.75), (1.75, 27.0), (2.0, 25.0)]; sp.bezier_points.add(len(P)-1)
    for q, (x, z) in zip(sp.bezier_points, P): q.co = (x*s, 0, z*s); q.handle_left_type = q.handle_right_type = 'AUTO'
    cu.materials.append(navy); lo = add(bpy.data.objects.new("loop", cu)); lo.rotation_euler.z = math.radians(-24); lo.scale.y = 2.2
    shoot("bottle", (0, 0, .137), 1.5, 0, 8, .332, k=1.0)

def notebooks():
    fresh(); W, H = 1488, 2104; k = W/21.0; cover = Image.new("RGB", (W, H), "#1F7A5C"); d = ImageDraw.Draw(cover); cream = "#F4F1E6"; d.rectangle([0, 0, int(2.6*k), H], fill="#14523E"); lettering(d, int(5.2*k), int(4.0*k), int(4.6*k), cream)
    for i in range(3): d.rectangle([int(5.2*k), int((21.8+i*1.7)*k), int((17.6 if i < 2 else 13.2)*k), int((21.8+i*1.7)*k)+7], fill=cream)
    d.rectangle([int(5.2*k), int(10.4*k), int(8.2*k), int(10.4*k)+26], fill="#FFBF2F"); img = image(cover, "cover")
    page = Image.new("RGB", (64, 512), "#F6F3EA"); pd = ImageDraw.Draw(page); rnd = np.random.default_rng(3)
    for y in range(0, 512, 4): v = int(206+rnd.random()*34); pd.line([(0, y), (64, y)], fill=(v, v-3, v-10), width=2)
    pim = image(page, "pages"); top = mat("cover", "#1F7A5C", .55, 0, .06, .2, 1500); picture(top, img); edge = mat("cover-edge", "#1B6B50", .6); spine = mat("spine", "#14523E", .62, 0, 0, .3, 1800); pages = mat("pages", "#F3EFE4", .85); picture(pages, pim)
    rng = np.random.default_rng(5); z = 0; w, h, t = .210, .297, .0135
    for i in range(6):
        rot = math.radians([1.5, -2.2, 1.0, -.6, 2.6, -7.5][i]); dx, dy = [(0, 0), (.002, -.002), (-.002, .003), (.003, .001), (-.001, -.002), (.004, .004)][i]; M = Matrix.Translation((dx, dy, z)) @ Matrix.Rotation(rot, 4, 'Z'); parts = []
        p = box("pages", (w-.006, h-.006, t-.0028), (.001, 0, t/2), pages, 0); l = p.data.uv_layers.new(name="UV")
        for poly in p.data.polygons:
            for li in poly.loop_indices: c = p.data.vertices[p.data.loops[li].vertex_index].co; l.data[li].uv = ((c.x+c.y)*3, c.z/(t)+.5)
        parts.append(p); parts += [box("low", (w, h, .0014), (0, 0, .0007), edge, .0005, 2), box("spine", (.0016, h, t), (-w/2+.0004, 0, t/2), spine, .0006, 3)]
        c = box("top", (w, h, .0014), (0, 0, t-.0007), top, .0005, 2); l = c.data.uv_layers.new(name="UV")
        for poly in c.data.polygons:
            for li in poly.loop_indices: q = c.data.vertices[c.data.loops[li].vertex_index].co; l.data[li].uv = (q.x/w+.5, q.y/h+.5)
        parts.append(c)
        for o in parts: o.matrix_world = M @ o.matrix_world if False else M @ Matrix.Translation(o.location)
        z += t+.0002
    shoot("notebook", (0, 0, .030), 1.7, 26, 42, .425, k=.9)

def keyboard():
    fresh(); U = .01905; ROWS = [[1]*13+[2, 1], [1.5]+[1]*12+[1.5, 1], [1.75]+[1]*11+[2.25, 1], [2.25]+[1]*10+[1.75, 1, 1], [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1]]
    LEG = [["esc"]+list("1234567890-=")+["", ""], [""]+list("QWERTYUIOP[]")+["", ""], [""]+list("ASDFGHJKL;'")+["", ""], [""]+list("ZXCVBNM,./")+["", "", ""], [""]*10]
    W, D = 16*U+.013, 5*U+.013; case = mat("case", "#E9ECF1", .38, 0, .25, .12, 1800); dark = mat("plate", "#1B2540", .6); light = mat("alpha", "#F7F7F4", .62, 0, 0, .22, 2400); mod = mat("mod", "#22315A", .6, 0, 0, .22, 2400); hot = mat("hot", "#FBB117", .58, 0, 0, .22, 2400); ink = mat("ink", "#22315A", .6); pale = mat("pale", "#F7F7F4", .6); f = bpy.data.fonts.load(FONT); tilt = Matrix.Rotation(math.radians(5.5), 4, 'X') @ Matrix.Translation((0, 0, .013))
    def cap(w, material, x, y, row):
        me = bpy.data.meshes.new("k"); a, b = (w*U-.0011)/2, (U-.0011)/2; ta, tb = a-.0031, b-.0033; h = [.0098, .0088, .0080, .0084, .0084][row]; dy = .0009
        me.from_pydata([(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-ta, -tb+dy, h), (ta, -tb+dy, h), (ta, tb+dy, h), (-ta, tb+dy, h)], [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); me.materials.append(material); o = add(bpy.data.objects.new("k", me)); o.matrix_world = tilt @ Matrix.Translation((x, y, .0082)); bv = o.modifiers.new("b", "BEVEL"); bv.width = .0016; bv.segments = 5
        for p in me.polygons: p.use_smooth = True
        o.modifiers.new("w", "WEIGHTED_NORMAL"); return h
    c = box("case", (W, D, .017), (0, 0, 0), case, .0052, 8); c.matrix_world = tilt @ Matrix.Translation((0, 0, -.0005)); p = box("plate", (16*U+.0015, 5*U+.0015, .002), (0, 0, 0), dark, .0008, 2); p.matrix_world = tilt @ Matrix.Translation((0, 0, .0078))
    for r, row in enumerate(ROWS):
        x = -8*U; y = (2-r)*U
        for i, w in enumerate(row):
            s = LEG[r][i]; m = hot if (r == 0 and i == 0) or (r == 2 and w == 2.25) else mod if (w != 1 or i >= len(row)-1 or (r == 3 and i > 10) or r == 4) and w != 6.25 else light; h = cap(w, m, x+w*U/2, y, r)
            if s: tc = bpy.data.curves.new("t", 'FONT'); tc.body = s; tc.font = f; tc.size = .0068 if len(s) == 1 else .0046; tc.align_x = 'LEFT'; tc.materials.append(ink); to = add(bpy.data.objects.new("t", tc)); to.matrix_world = tilt @ Matrix.Translation((x+.0052, y-.0002 if len(s) == 1 else y, .0082+h+.00006))
            x += w*U
    cu = bpy.data.curves.new("cable", 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0021; cu.bevel_resolution = 6; sp = cu.splines.new('BEZIER'); P = [(-.06, D/2-.002, .018), (-.064, D/2+.03, .008), (-.02, D/2+.055, .0024), (.05, D/2+.034, .0024), (.12, D/2+.05, .0024)]; sp.bezier_points.add(len(P)-1)
    for q, v in zip(sp.bezier_points, P): q.co = v; q.handle_left_type = q.handle_right_type = 'AUTO'
    cu.materials.append(mod); add(bpy.data.objects.new("cable", cu)); shoot("keyboard", (0, .008, .008), 1.6, 24, 46, .385, k=.86)

def package():
    fresh(); w, d, h = .30, .22, .17; W, H = 1500, 850; face = Image.new("RGB", (W, H), "#C9975C"); g = np.asarray(face, np.float32); rnd = np.random.default_rng(1); n = np.asarray(Image.fromarray((rnd.random((425, 750))*255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)/255; g = g*(0.975+.05*n[..., None]); face = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)); front, top = face.copy(), face.resize((1500, 1100))
    dr = ImageDraw.Draw(front); lettering(dr, 1020, 560, 150, "#1D2A4D"); dr.rectangle([90, 470, 610, 770], fill="#FBFAF6")
    for i, x2 in enumerate((420, 560, 360)): dr.rectangle([130, 510+i*46, x2, 526+i*46], fill="#1D2A4D")
    x = 130
    for i in range(40): bw = int(3+rnd.random()*8); dr.rectangle([x, 660, x+bw, 738], fill="#1D2A4D"); x += bw+int(4+rnd.random()*6)
    dt = ImageDraw.Draw(top); dt.rectangle([0, 545, 1500, 553], fill="#8A6236"); tape = mat("tape", "#1D2A4D", .34, 0, .4); kraft = mat("kraft", "#C08E54", .82, 0, 0, .14, 2600); mats = {"front": mat("front", "#C08E54", .82, 0, 0, .14, 2600), "top": mat("top", "#C08E54", .82, 0, 0, .14, 2600)}; picture(mats["front"], image(front, "box-front")); picture(mats["top"], image(top, "box-top"))
    o = box("box", (w, d, h), (0, 0, h/2), kraft, .0035, 4); o.data.materials.append(mats["front"]); o.data.materials.append(mats["top"]); l = o.data.uv_layers.new(name="UV")
    for p in o.data.polygons:
        if p.normal.y < -.5: p.material_index = 1
        elif p.normal.z > .5: p.material_index = 2
        for li in p.loop_indices: c = o.data.vertices[o.data.loops[li].vertex_index].co; l.data[li].uv = (c.x/w+.5, c.z/h+.5) if abs(p.normal.y) > .5 else (c.x/w+.5, c.y/d+.5) if abs(p.normal.z) > .5 else (c.y/d+.5, c.z/h+.5)
    box("t1", (w+.0009, .048, .0005), (0, 0, h+.0002), tape, 0); box("t2", (.0005, .048, .055), (w/2+.0003, 0, h-.0272), tape, 0); box("t3", (.0005, .048, .055), (-w/2-.0003, 0, h-.0272), tape, 0)
    shoot("package", (0, 0, .072), 1.9, 28, 24, .47, k=.92)

def tshirt():
    fresh(); d = np.load(os.path.join(HERE, "final.npz")); names = json.loads(str(d["names"])); edges = json.loads(str(d["edges"])); uv = d["uv"].astype(float); pid = d["pid"]; weld = d["weld"]; faces = d["faces"]; wc = np.zeros((weld.max()+1, 3)); wc[weld] = d["co"]
    F = weld[faces]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, UF = F[ok], faces[ok]; fp = pid[UF[:, 0]]; HEM, SLV = 4.2, -13.5
    def keep(n, q):  # above zero: cloth. Below: cut away, for the hems and a wider neck than the hoodie has
        if n.startswith("sleeve"): return q[1]-SLV
        b = 12.0 if n == "front" else 3.2; return min(q[1]-HEM, 10.2*(math.hypot(q[0]/10.2, (q[1]-65.3)/b)-1))
    W, H = 1500, 1500; im = Image.new("RGB", (W, H), "#FBFBF8"); dr = ImageDraw.Draw(im); ft = ImageFont.truetype(FONT, 225); cx, cy = 750, 640; dr.text((cx, cy), "FEST", font=ft, fill="#1D2A4D", anchor="mm")
    for i in range(12): a = math.radians(i*30-90); dr.line([(cx+math.cos(a)*50, cy-222+math.sin(a)*50), (cx+math.cos(a)*92, cy-222+math.sin(a)*92)], fill="#FFB81C", width=20)
    dr.ellipse([cx-35, cy-257, cx+35, cy-187], fill="#FFB81C"); dr.rectangle([cx-215, cy+124, cx+215, cy+140], fill="#FFB81C"); front_img = image(im, "tee-front")
    white = mat("tee", "#F7F7F3", .9, 0, 0, .32, 1300, .12); fr = mat("tee-front", "#F7F7F3", .9, 0, 0, .32, 1300, .12); picture(fr, front_img); inside = mat("tee-in", "#DEDFDD", .95, 0, 0, .3, 1100); rib = mat("tee-rib", "#F0F0EC", .9, 0, 0, .3, 1300)
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in wc]; bm.verts.ensure_lookup_table(); ul = bm.loops.layers.uv.new("UV"); hl = bm.loops.layers.uv.new("HEM"); hem_loops = []
    C = wc[np.unique(F[np.isin(fp, [names.index("front"), names.index("back")])])].mean(0)
    for f, u, p in zip(F, UF, fp):
        n = names[p]
        if n not in ("front", "back", "sleeveR", "sleeveL"): continue
        try: fc = bm.faces.new([vs[i] for i in f])
        except ValueError: continue
        fc.material_index = 1 if n == "front" else 0; fc.smooth = True; fc.tag = n.startswith("sleeve")
        for lp, k in zip(fc.loops, u): lp[ul].uv = ((uv[k][0]+30)/60, (uv[k][1]-2)/60); lp[hl].uv = (uv[k][1]-(SLV if n.startswith("sleeve") else HEM), keep(n, uv[k]))
    # cut along a line of constant pattern height: split every edge that crosses it, then drop what lies below
    cuts = {}
    for e in list(bm.edges):
        v = [(l, q) for l in e.link_loops for q in (l, l.link_loop_next) ]
        if not e.link_loops: continue
        l = e.link_loops[0]; a, b = l[hl].uv.y, l.link_loop_next[hl].uv.y
        if (a > 0) != (b > 0) and abs(a) > 1e-6 and abs(b) > 1e-6: cuts[e] = (l.vert, a/(a-b))
    for e, (v, t) in cuts.items(): bmesh.utils.edge_split(e, v, t)
    bmesh.ops.connect_verts(bm, verts=[v for v in bm.verts if v.link_loops and any(abs(l[hl].uv.y) < 1e-4 for l in v.link_loops)])
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if np.mean([l[hl].uv.y for l in f.loops]) < 0], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new("tee"); seen = np.zeros(len(wc)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    s = sum((f.calc_center_median()-Vector(C)).dot(f.normal)*f.calc_area() for f in bm.faces)
    if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00002); bm.to_mesh(me); bm.free(); me.materials.append(white); me.materials.append(fr); me.materials.append(inside); o = add(bpy.data.objects.new("tee", me)); sb = o.modifiers.new("s", "SUBSURF"); sb.levels = sb.render_levels = 2; so = o.modifiers.new("t", "SOLIDIFY"); so.thickness = .0016; so.offset = -1; so.material_offset = 2; so.material_offset_rim = 0
    # stitched hems, drawn from the distance to the cut
    for m in (white, fr):
        N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]; u = N.new("ShaderNodeUVMap"); u.uv_map = "HEM"; sp = N.new("ShaderNodeSeparateXYZ"); L.new(u.outputs[0], sp.inputs[0]); prev = b.inputs["Normal"].links[0].from_socket; acc = None
        for at in (1.9, 2.4): q = N.new("ShaderNodeMath"); q.operation = 'COMPARE'; q.inputs[1].default_value = at; q.inputs[2].default_value = .07; L.new(sp.outputs[0], q.inputs[0]); acc = q if acc is None else (lambda z: (L.new(acc.outputs[0], z.inputs[0]), L.new(q.outputs[0], z.inputs[1]), z)[2])(N.new("ShaderNodeMath"))
        bp = N.new("ShaderNodeBump"); bp.invert = True; bp.inputs["Strength"].default_value = .8; bp.inputs["Distance"].default_value = .0016; L.new(acc.outputs[0], bp.inputs["Height"]); L.new(prev, bp.inputs["Normal"]); L.new(bp.outputs[0], b.inputs["Normal"])
    # ribbed collar around the neck opening
    vs3 = np.array([v.co[:] for v in me.vertices]); use = {}
    for p in me.polygons:
        for e in p.edge_keys: use[e] = use.get(e, 0)+1
    link = {}
    for (i, j), c in use.items():
        if c == 1: link.setdefault(i, []).append(j); link.setdefault(j, []).append(i)
    best = []
    while link:
        st = next(iter(link)); path = [st]; prev = None; cur = st
        while True:
            nx = [q for q in link.get(cur, []) if q != prev]
            if not nx: break
            prev, cur = cur, nx[0]
            if cur == st: break
            path.append(cur)
            if len(path) > 5000: break
        for q in path: link.pop(q, None)
        z = vs3[path][:, 2].mean()
        if len(path) > 40 and (not len(best) or z > vs3[best][:, 2].mean()): best = path
    P = vs3[best]; n = len(P); K = 7; print("neck ring", n, P.min(0).round(3), P.max(0).round(3))
    for _ in range(3): P = (np.roll(P, 1, 0)+2*P+np.roll(P, -1, 0))/4
    ctr = P.mean(0); tan = np.roll(P, -1, 0)-np.roll(P, 1, 0); tan /= np.linalg.norm(tan, axis=1)[:, None]; inn = ctr-P; inn[:, 2] *= .2; inn -= (inn*tan).sum(1)[:, None]*tan; inn /= np.linalg.norm(inn, axis=1)[:, None]; up = np.array([0, 0, 1.0]); vv, ff = [], []
    for j in range(K+1):
        t = j/K; w = .020*t; lift = .0024*math.sin(math.pi*min(1, t*1.0)); q = P+inn*(w*.86)+up*(w*.42)-inn*lift; vv.append(q)
    vv = np.concatenate(vv)
    for j in range(K):
        for i in range(n): a, b = j*n+i, j*n+(i+1) % n; ff.append((a, b, b+n, a+n))
    cm = bpy.data.meshes.new("collar"); cm.from_pydata(vv.tolist(), [], ff); cm.materials.append(rib); cm.update(); co = add(bpy.data.objects.new("collar", cm))
    for p in cm.polygons: p.use_smooth = True
    sb = co.modifiers.new("s", "SUBSURF"); sb.levels = sb.render_levels = 2; so = co.modifiers.new("t", "SOLIDIFY"); so.thickness = .0032; so.offset = 0
    shoot("tshirt", (0, 0, 1.135), 4.6, 0, 1.5, .80, floor=False, k=.60, world=.5)

JOBS = {"bottle": bottle, "notebook": notebooks, "keyboard": keyboard, "package": package, "tshirt": tshirt}
for j in (JOBS if WHICH == "all" else WHICH.split(",")): JOBS[j]()
