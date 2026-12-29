# The rider: a stocky man in an olive knit beanie, white shirt tucked into blue jeans with a brown belt, dark sneakers, red-brown beard.
# Built from lofted rings in the GAME's coordinates (hip middle = origin, y up, facing -z, +z = back, metres) so it drops onto the
# joints in lib/render/rider.js: shoulder (±.172, .425, 0), neck (0, .515, -.004), hip (±.088, -.005, 0), upper arm .30, forearm .27,
# thigh .44, knee→sole .46. Rest pose is an A-pose. Bones are flat (no parents): the game sets every bone's transform directly.
# Vertex colour 'Col' (linear) and '_AMAT' (kind, a, b) feed lib/render/vehiclemat.js: 6 cloth (a 0 cloth, 1 leather), 7 skin, 3 rubber, 2 metal, 4 plastic.
# usage: blender/run.sh blender/rider.py [-- export|render|all]
import bpy, bmesh, math, json, sys, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
MODE = (sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'all')
PI, TAU = math.pi, math.pi * 2
def B(p): return Vector((p[0], -p[2], p[1]))  # game (x, y up, z back) → Blender (x, y forward, z up); the glTF exporter turns it back
def lin(h):
    h = h.lstrip('#'); f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)
sub = lambda a, b: (a[0] - b[0], a[1] - b[1], a[2] - b[2]); add = lambda a, b, k=1: (a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k)
dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; cross = lambda u, v: (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
def unit(a): l = math.sqrt(dot(a, a)) or 1; return (a[0] / l, a[1] / l, a[2] / l)
def se(r, c, p): return r * math.copysign(abs(c) ** p, c)  # superellipse radius
def segdist(p, seg):
    a, b = seg; ab = sub(b, a); t = max(0, min(1, dot(sub(p, a), ab) / (dot(ab, ab) or 1))); q = add(a, ab, t); d = sub(p, q); return math.sqrt(dot(d, d))

# ---------------------------------------------------------------- colours and surface kinds
SKIN = '#c9987a'; BEARD = '#5e3620'; SHIRT = '#e4e7ea'; SHIRT_D = '#d3d7dc'; JEANS = '#4a6890'; JEANS_D = '#3d587c'; BELT = '#6a3a1a'; BUCKLE = '#b9b3a6'
BEANIE = '#5a5c42'; BEANIE_D = '#4b4d36'; SHOE_U = '#2a2e38'; SOLE = '#dcd8cf'; EYE = '#231d1b'; BROW = '#4b3322'; WATCH = '#2a2a2d'; LIP = '#b07a68'
CLOTH = (6, 0, 0); LEATHER = (6, 1, 0); SK = (7, 0, 0); RUB = (3, 0, 0); MET = (2, 0.2, 0); PLA = (4, 0, 0)

# ---------------------------------------------------------------- joints (game coords) and bones: (head, tail)
A = math.radians(40); AD = (math.sin(A), -math.cos(A), 0)  # A-pose: arms 40° out from vertical
HIPC = (0, 0, 0); NECK = (0, 0.515, -0.004); TOP = (0, 0.82, -0.004); FLOOR = -0.905
def J(s):
    ad = (s * AD[0], AD[1], 0); sh = (s * 0.172, 0.425, 0); el = add(sh, ad, 0.30); wr = add(el, ad, 0.27); tip = add(wr, ad, 0.19)
    hip = (s * 0.088, -0.005, 0); knee = (s * 0.095, -0.445, 0); ankle = (s * 0.100, -0.830, 0); toe = (s * 0.104, -0.895, -0.20)
    return dict(sh=sh, el=el, wr=wr, tip=tip, hip=hip, knee=knee, ankle=ankle, toe=toe, ad=ad)
BONES = {'spine': (HIPC, NECK), 'head': (NECK, TOP)}
for s, k in ((1, 'R'), (-1, 'L')):
    j = J(s); BONES['upper' + k] = (j['sh'], j['el']); BONES['lower' + k] = (j['el'], j['wr']); BONES['hand' + k] = (j['wr'], j['tip'])
    BONES['thigh' + k] = (j['hip'], j['knee']); BONES['shin' + k] = (j['knee'], j['ankle']); BONES['foot' + k] = (j['ankle'], j['toe'])

# ---------------------------------------------------------------- ring makers (lists of game-space points)
def ell(y, a, b, z=0, p=0.86, n=24, x0=0):
    """Horizontal superellipse ring: half width a, half depth b, centre (x0, y, z)."""
    out = []
    for k in range(n): w = (k + 0.5) / n * TAU; out.append((x0 + se(a, math.cos(w), p), y, z + se(b, math.sin(w), p)))
    return out
def tube(P0, P1, prof, n=20, p=1.0, ref=(0, 0, 1)):
    """Rings around the axis P0→P1. prof: (distance along, half width, half depth[, offset x, offset z]); local Z = `ref` made perpendicular."""
    Y = unit(sub(P1, P0)); Z = unit(sub(ref, (Y[0] * dot(ref, Y), Y[1] * dot(ref, Y), Y[2] * dot(ref, Y)))); X = cross(Y, Z); rings = []
    for d, rx, rz, *o in prof:
        ox, oz = (list(o) + [0, 0])[:2]; r = []
        for k in range(n): w = (k + 0.5) / n * TAU; u = se(rx, math.cos(w), p) + ox; v = se(rz, math.sin(w), p) + oz; r.append(add(add(add(P0, Y, d), X, u), Z, v))
        rings.append(r)
    return rings
def sphere(c, r, n=12, m=7, sc=(1, 1, 1)):
    rings = []
    for i in range(1, m): a = -PI / 2 + PI * i / m; rr = math.cos(a); rings.append([(c[0] + sc[0] * r * rr * math.cos(k / n * TAU), c[1] + sc[1] * r * math.sin(a), c[2] + sc[2] * r * rr * math.sin(k / n * TAU)) for k in range(n)])
    return rings
def section(z, hw, top, bot, x0, p=0.6, n=18):
    """Cross-section of a shoe: superellipse in x/y at depth z."""
    cy, ry = (top + bot) / 2, (top - bot) / 2
    return [(x0 + se(hw, math.cos(w), p), cy + se(ry, math.sin(w), p), z) for w in ((k + 0.5) / n * TAU for k in range(n))]

# ---------------------------------------------------------------- a mesh object: shells with colour, kind and bone weights per vertex
MAT = None
class Group:
    def __init__(self, name): self.name = name; self.v = []; self.f = []; self.col = []; self.mat = []; self.bones = []; self.sig = []
    def shell(self, rings, color, kind, bones, caps=(True, True), sigma=0.06):
        base = len(self.v); n = len(rings[0]); m = len(rings)
        for i, r in enumerate(rings):
            for j, p in enumerate(r): self.v.append(p); self.col.append(color(i, j, p) if callable(color) else color); self.mat.append(kind); self.bones.append(bones); self.sig.append(sigma)
        for i in range(m - 1):
            for j in range(n): self.f.append((base + i * n + j, base + i * n + (j + 1) % n, base + (i + 1) * n + (j + 1) % n, base + (i + 1) * n + j))
        if caps[0]: self.f.append(tuple(base + j for j in range(n)))
        if caps[1]: self.f.append(tuple(base + (m - 1) * n + j for j in range(n)))
    def build(self, rig):
        me = bpy.data.meshes.new(self.name); me.from_pydata([B(p) for p in self.v], [], self.f); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(self.col): col.data[i].color = lin(c)
        me.color_attributes.active_color = col; me.color_attributes.render_color_index = 0
        am = me.attributes.new('_AMAT', 'FLOAT_VECTOR', 'POINT')
        for i, k in enumerate(self.mat): am.data[i].vector = k
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(MAT)
        groups = {}
        for i, (p, bl, sg) in enumerate(zip(self.v, self.bones, self.sig)):
            ws = [(b, math.exp(-(segdist(p, BONES[b]) / sg) ** 2)) for b in bl]; t = sum(w for _, w in ws) or 1
            for b, w in ws:
                if w / t > 0.004 or len(ws) == 1: groups.setdefault(b, []).append((i, w / t))
        for b, lst in groups.items():
            vg = ob.vertex_groups.new(name=b)
            for i, w in lst: vg.add([i], w, 'REPLACE')
        mod = ob.modifiers.new('Arm', 'ARMATURE'); mod.object = rig; ob.parent = rig
        print(f'{self.name}: {len(me.vertices)} verts, {sum(len(p.vertices) - 2 for p in me.polygons)} tris')
        return ob

# ================================================================ the character
def build():
    global MAT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT = bpy.data.materials.new('Rider'); MAT.use_nodes = True; nt = MAT.node_tree; bsdf = nt.nodes['Principled BSDF']
    ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'; nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.75
    # rig
    arm = bpy.data.armatures.new('Rig'); rig = bpy.data.objects.new('Rig', arm); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (h, t) in BONES.items(): eb = arm.edit_bones.new(name); eb.head = B(h); eb.tail = B(t); eb.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    rig['joints'] = json.dumps({k: [list(h), list(t)] for k, (h, t) in BONES.items()})

    # ---- torso: shirt, collar, belt, buckle (all on the spine)
    T = Group('Torso'); SP = ['spine']
    shirt = [(-0.035, 0.176, 0.125, 0.012), (0.0, 0.176, 0.126, 0.011), (0.05, 0.180, 0.132, 0.009), (0.11, 0.181, 0.131, 0.005), (0.17, 0.178, 0.126, 0.001), (0.24, 0.180, 0.123, 0.002), (0.31, 0.188, 0.124, 0.004), (0.37, 0.198, 0.121, 0.006), (0.415, 0.203, 0.112, 0.006), (0.45, 0.185, 0.098, 0.006), (0.478, 0.138, 0.082, 0.004), (0.496, 0.092, 0.070, 0.0), (0.512, 0.070, 0.063, -0.002)]
    T.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in shirt], lambda i, j, p: SHIRT_D if (i == 0 or (abs(p[0]) < 0.012 and p[2] < 0 and 1 < i < 11)) else SHIRT, CLOTH, SP)  # placket as a faint strip
    for y, a, b in ((0.496, 0.088, 0.078), (0.53, 0.084, 0.075), (0.552, 0.079, 0.070), (0.558, 0.068, 0.062)): pass
    T.shell([ell(0.496, 0.090, 0.080, 0.0, 0.9, 20), ell(0.535, 0.086, 0.077, -0.002, 0.9, 20), ell(0.556, 0.080, 0.072, -0.004, 0.9, 20), ell(0.56, 0.066, 0.060, -0.004, 0.9, 20)], SHIRT, CLOTH, SP)  # collar
    T.shell([ell(-0.046, 0.181, 0.131, 0.012, 0.86, 28), ell(-0.04, 0.184, 0.134, 0.012, 0.86, 28), ell(-0.006, 0.184, 0.134, 0.012, 0.86, 28), ell(0.0, 0.181, 0.131, 0.012, 0.86, 28)], BELT, LEATHER, SP)
    T.shell(tube((0, -0.023, -0.134), (0, -0.023, -0.148), [(0, 0.024, 0.017), (0.006, 0.026, 0.019), (0.012, 0.024, 0.017)], 12, 0.35, (0, 1, 0)), BUCKLE, MET, SP)

    # ---- legs: pelvis, thighs, shins, shoes
    L = Group('Legs')
    L.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in ((-0.17, 0.138, 0.104, 0.012), (-0.115, 0.166, 0.121, 0.012), (-0.05, 0.178, 0.127, 0.012), (-0.01, 0.178, 0.127, 0.012), (0.0, 0.17, 0.12, 0.01))], lambda i, j, p: JEANS_D if p[2] > 0.08 or i == 0 else JEANS, CLOTH, ['spine', 'thighR', 'thighL'], sigma=0.09)
    for s, k in ((1, 'R'), (-1, 'L')):
        j = J(s)
        L.shell(tube(j['hip'], j['knee'], [(-0.03, 0.074, 0.08), (0.04, 0.088, 0.093), (0.14, 0.086, 0.09), (0.26, 0.079, 0.082), (0.36, 0.072, 0.075), (0.43, 0.066, 0.069), (0.47, 0.062, 0.065)], 20, 1.0, (0, 0, 1)), JEANS, CLOTH, ['thigh' + k, 'shin' + k])
        L.shell(tube(j['knee'], j['ankle'], [(-0.04, 0.062, 0.064), (0.03, 0.066, 0.07, 0, 0.004), (0.12, 0.064, 0.068, 0, 0.006), (0.22, 0.06, 0.062, 0, 0.004), (0.30, 0.058, 0.06), (0.385, 0.057, 0.059), (0.415, 0.056, 0.058)], 20, 1.0, (0, 0, 1)), lambda i, jj, p: JEANS_D if i >= 6 else JEANS, CLOTH, ['thigh' + k, 'shin' + k, 'foot' + k])
        x0 = j['ankle'][0]; S = [(0.088, 0.024, -0.862), (0.078, 0.038, -0.828), (0.055, 0.044, -0.812), (0.02, 0.047, -0.808), (-0.03, 0.048, -0.818), (-0.08, 0.049, -0.834), (-0.125, 0.047, -0.85), (-0.16, 0.041, -0.864), (-0.19, 0.029, -0.878), (-0.205, 0.012, -0.886)]
        L.shell([section(z, hw, top, -0.884, x0) for z, hw, top in S], lambda i, jj, p: '#3a3f4b' if (3 <= i <= 6 and p[1] > -0.83) else SHOE_U, LEATHER, ['shin' + k, 'foot' + k], sigma=0.05)  # upper, with a lighter tongue
        L.shell([section(z, hw + 0.004, -0.882, FLOOR, x0, 0.5) for z, hw, top in S], SOLE, RUB, ['shin' + k, 'foot' + k], sigma=0.05)

    # ---- head: neck, skull with beard, nose, eyes, brows, ears, beanie
    H = Group('Head'); HB = ['head']
    H.shell(tube(NECK, TOP, [(-0.035, 0.054, 0.056, 0, 0.003), (0.0, 0.056, 0.058, 0, 0.003), (0.05, 0.058, 0.062, 0, 0.002), (0.08, 0.06, 0.066, 0, 0.0)], 18), SKIN, SK, HB)
    skull = [(0.562, 0.052, 0.058, 0.004), (0.585, 0.070, 0.080, 0.0), (0.61, 0.079, 0.092, -0.004), (0.64, 0.084, 0.099, -0.004), (0.67, 0.086, 0.101, -0.002), (0.70, 0.087, 0.101, 0.0), (0.73, 0.086, 0.099, 0.002), (0.76, 0.081, 0.093, 0.004), (0.785, 0.066, 0.079, 0.006), (0.80, 0.036, 0.046, 0.006)]
    def face(i, jj, p):
        x, y, z = p; front = z < -0.02
        if 0.552 < y < 0.662 and z < 0.03 and not (y > 0.635 and abs(x) > 0.062): return BEARD  # beard over jaw and chin
        if 0.655 < y < 0.676 and abs(x) < 0.04 and z < -0.07: return BEARD  # moustache
        return SKIN
    H.shell([ell(y, a, b, z, 0.95, 24) for y, a, b, z in skull], face, SK, HB)
    H.shell(tube((0, 0.702, -0.090), (0, 0.662, -0.126), [(-0.004, 0.010, 0.008), (0.014, 0.012, 0.011), (0.034, 0.016, 0.014), (0.05, 0.014, 0.012)], 10, 1.0, (0, 1, 0)), SKIN, SK, HB)
    for s in (1, -1):
        H.shell(sphere((s * 0.031, 0.707, -0.097), 0.011, 10, 5, (1.25, 0.75, 0.6)), EYE, PLA, HB)
        H.shell(tube((s * 0.013, 0.734, -0.101), (s * 0.056, 0.731, -0.082), [(0, 0.004, 0.005), (0.022, 0.005, 0.006), (0.046, 0.004, 0.005)], 8, 0.5, (0, 1, 0)), BROW, CLOTH, HB)
        H.shell(sphere((s * 0.086, 0.692, 0.006), 0.02, 10, 5, (0.45, 1.1, 0.8)), SKIN, SK, HB)
    beanie = [(0.795, 0.091, 0.104, 0.006), (0.825, 0.088, 0.100, 0.009), (0.85, 0.078, 0.089, 0.013), (0.87, 0.058, 0.068, 0.018), (0.882, 0.03, 0.036, 0.022), (0.885, 0.01, 0.012, 0.024)]
    H.shell([ell(y, a, b, z, 0.95, 24) for y, a, b, z in beanie], BEANIE, CLOTH, HB)
    brim = [(0.745, 0.088, 0.103, 0.004), (0.752, 0.097, 0.111, 0.004), (0.775, 0.098, 0.112, 0.005), (0.795, 0.097, 0.110, 0.006), (0.802, 0.090, 0.103, 0.006)]
    H.shell([ell(y, a, b, z, 0.95, 24) for y, a, b, z in brim], BEANIE_D, CLOTH, HB)

    # ---- arms: upper sleeves; lower sleeves with cuff, wrist and watch; mitten hands
    U = Group('ArmUpper'); F = Group('ArmLower'); HA = Group('Hands')
    for s, k in ((1, 'R'), (-1, 'L')):
        j = J(s); ub = ['upper' + k, 'lower' + k]
        U.shell(tube(j['sh'], j['el'], [(-0.055, 0.03, 0.03), (-0.035, 0.058, 0.06), (0.0, 0.067, 0.067), (0.06, 0.065, 0.065), (0.14, 0.061, 0.061), (0.22, 0.057, 0.057), (0.28, 0.055, 0.055), (0.315, 0.05, 0.05)], 18, 1.0, (0, 0, 1)), SHIRT, CLOTH, ub)
        F.shell(tube(j['el'], j['wr'], [(-0.035, 0.049, 0.049), (0.0, 0.054, 0.054), (0.08, 0.052, 0.05), (0.16, 0.048, 0.046), (0.21, 0.046, 0.044), (0.232, 0.048, 0.046), (0.252, 0.047, 0.045), (0.258, 0.036, 0.034)], 18, 1.0, (0, 0, 1)), lambda i, jj, p: SHIRT_D if i >= 5 else SHIRT, CLOTH, ub)
        F.shell(tube(j['el'], j['wr'], [(0.24, 0.03, 0.03), (0.27, 0.031, 0.03), (0.29, 0.03, 0.028)], 14, 1.0, (0, 0, 1)), SKIN, SK, ['lower' + k])
        if s < 0: F.shell(tube(j['el'], j['wr'], [(0.262, 0.034, 0.033), (0.284, 0.034, 0.033)], 14, 1.0, (0, 0, 1)), WATCH, LEATHER, ['lower' + k])
        hb = ['lower' + k, 'hand' + k]
        HA.shell(tube(j['wr'], j['tip'], [(-0.012, 0.016, 0.03), (0.02, 0.017, 0.04), (0.06, 0.017, 0.046), (0.11, 0.016, 0.044), (0.15, 0.014, 0.036), (0.185, 0.009, 0.02)], 16, 0.8, (0, 0, 1)), SKIN, SK, hb)
        p0 = add(j['wr'], j['ad'], 0.035); HA.shell(tube(p0, add(add(p0, j['ad'], 0.03), (0, 0, -1), 0.05), [(0, 0.011, 0.011), (0.03, 0.011, 0.011), (0.06, 0.008, 0.008)], 10), SKIN, SK, hb)

    objs = [g.build(rig) for g in (T, L, H, U, F, HA)]
    return rig, objs

def export(path):
    kw = dict(filepath=path, export_format='GLB', export_apply=True, export_skins=True, export_normals=True, export_yup=True, export_materials='NONE', export_animations=False, export_extras=True, export_attributes=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False, export_morph=False)
    ok = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    bad = [k for k in kw if k not in ok]
    if bad: print('export options unknown here:', bad); kw = {k: v for k, v in kw.items() if k in ok}
    bpy.ops.export_scene.gltf(**kw); print('exported', path, os.path.getsize(path), 'bytes')

def render(prefix):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 360; sc.render.resolution_y = 720; sc.render.film_transparent = False
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.42, 0.44, 0.46, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.3; so = bpy.data.objects.new('Sun', sun); bpy.context.collection.objects.link(so); so.rotation_euler = (math.radians(50), math.radians(-20), math.radians(30))
    fill = bpy.data.lights.new('Fill', 'SUN'); fill.energy = 1.2; fo = bpy.data.objects.new('Fill', fill); bpy.context.collection.objects.link(fo); fo.rotation_euler = (math.radians(60), 0, math.radians(200))
    tgt = bpy.data.objects.new('Tgt', None); bpy.context.collection.objects.link(tgt)
    cam = bpy.data.cameras.new('Cam'); cam.lens = 60; co = bpy.data.objects.new('Cam', cam); bpy.context.collection.objects.link(co); sc.camera = co
    c = co.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    views = {'front': ((0, 0.0, -4.0), (0, -0.03, 0), 60), 'quarter': ((2.8, 0.1, -2.9), (0, -0.03, 0), 60), 'side': ((4.0, 0.0, 0.0), (0, -0.03, 0), 60), 'back': ((0, 0.0, 4.0), (0, -0.03, 0), 60), 'head': ((0.5, 0.75, -1.1), (0, 0.69, 0), 85)}
    for name, (eye, at, lens) in views.items():
        co.location = B(eye); tgt.location = B(at); cam.lens = lens
        if name == 'head': sc.render.resolution_x = 480; sc.render.resolution_y = 480
        sc.render.filepath = f'{prefix}_{name}.png'; bpy.ops.render.render(write_still=True)

rig, objs = build()
if MODE in ('export', 'all'): export(os.path.join(OUT, 'rider.glb'))
if MODE in ('render', 'all'): render(os.path.join(OUT, 'view'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'rider.blend'))
print('DONE')
