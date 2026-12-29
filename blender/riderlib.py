# The rider: a stocky man in an olive knit beanie, white shirt tucked into blue jeans with a brown belt, dark sneakers, red-brown beard.
# Built from lofted rings in the GAME's coordinates (hip middle = origin, y up, facing -z, +z = back, metres) so it drops onto the
# joints in lib/render/rider.js: shoulder (±.172, .425, 0), neck (0, .515, -.004), hip (±.088, -.005, 0), upper arm .30, forearm .27,
# thigh .44, knee→sole .46. Rest pose is an A-pose. Bones are flat (no parents): the game sets every bone's transform directly.
# Vertex colour 'Col' (linear) and '_AMAT' (kind, a, b) feed lib/render/vehiclemat.js: 6 cloth (a 0 cloth, 1 leather), 7 skin, 3 rubber, 2 metal, 4 plastic.
# Shared by the character scripts (rider.py, ani.py): run them, not this file.
import bpy, bmesh, math, json, sys, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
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
    def trousers(self, waist, leg, color, kind, crotch=-0.135, knee=0.06):
        """One-piece trousers: waist rings (y, half width, half depth, centre z) down to the crotch, where the ring splits into two legs sharing its points.
        leg: (y, half width, half depth, centre z). The waist stays with the spine, the seat goes over to the thigh below the hip, the knee bends softly."""
        ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a)))); N, M = 28, 6
        def weights(x, y, s=0):
            f = ss(0.045, 0.215, -y); sh = ss(-knee, knee, -0.445 - y)  # thigh share by depth under the hip; shin share round the knee
            wide = 0.05 * (1 - ss(0, 0.10, crotch - y)); right = ss(-wide, wide, x) if wide > 0.001 else (1.0 if s > 0 else 0.0)
            w = {'spine': 1 - f}
            for k, q in (('R', right), ('L', 1 - right)): w['thigh' + k] = f * q * (1 - sh); w['shin' + k] = f * q * sh
            return {b: v for b, v in w.items() if v > 0.004}
        def vert(p, s=0):
            self.v.append(p); self.col.append(color(p)); self.mat.append(kind); self.bones.append(weights(p[0], p[1], s)); self.sig.append(1); return len(self.v) - 1
        rings = [[vert(p) for p in ell(y, a, b, z, 0.86, N)] for y, a, b, z in waist]
        for a, b in zip(rings, rings[1:]):
            for j in range(N): self.f.append((a[j], a[(j + 1) % N], b[(j + 1) % N], b[j]))
        self.f.append(tuple(rings[0])); last = rings[-1]; y0, _, d0, z0 = waist[-1]
        seam = [vert((0, y0 - 0.022 * math.sin(PI * (m + 1) / (M + 1)), z0 + d0 * math.cos(PI * (m + 1) / (M + 1)))) for m in range(M)]  # between the legs, back to front
        for s in (1, -1):
            outer = [last[k] for k in (list(range(21, 28)) + list(range(0, 7)))] if s > 0 else [last[k] for k in range(20, 6, -1)]  # front, side, back
            prev = outer + seam; start = [self.v[i] for i in prev]; n = len(prev)
            for i, (y, a, b, z) in enumerate(leg):
                t = ss(0, 0.13, y0 - y); cx = s * (0.088 + 0.012 * min(1, max(0, -y / 0.83))); ring = []
                for j in range(n):
                    w = math.radians(-117 + 18 * j); px, pz = cx + s * a * math.cos(w), z + b * math.sin(w); qx, _, qz = start[j]
                    px = qx + (px - qx) * t; pz = qz + (pz - qz) * t; px = s * max(0.002, s * px); ring.append(vert((px, y, pz), s))
                for j in range(n): self.f.append((prev[j], prev[(j + 1) % n], ring[(j + 1) % n], ring[j]))
                prev = ring
            self.f.append(tuple(prev))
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
            ws = list(bl.items()) if isinstance(bl, dict) else [(b, math.exp(-(segdist(p, BONES[b]) / sg) ** 2)) for b in bl]; t = sum(w for _, w in ws) or 1
            for b, w in ws:
                if w / t > 0.004 or len(ws) == 1: groups.setdefault(b, []).append((i, w / t))
        for b, lst in groups.items():
            vg = ob.vertex_groups.new(name=b)
            for i, w in lst: vg.add([i], w, 'REPLACE')
        mod = ob.modifiers.new('Arm', 'ARMATURE'); mod.object = rig; ob.parent = rig
        print(f'{self.name}: {len(me.vertices)} verts, {sum(len(p.vertices) - 2 for p in me.polygons)} tris')
        return ob

# ================================================================ scene, rig, export, renders
def start():
    """Empty scene, the vertex-colour material, and the flat rig from BONES. Returns the rig object."""
    global MAT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT = bpy.data.materials.new('Rider'); MAT.use_nodes = True; nt = MAT.node_tree; bsdf = nt.nodes['Principled BSDF']
    ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'; nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.75
    arm = bpy.data.armatures.new('Rig'); rig = bpy.data.objects.new('Rig', arm); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (h, t) in BONES.items(): eb = arm.edit_bones.new(name); eb.head = B(h); eb.tail = B(t); eb.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    rig['joints'] = json.dumps({k: [list(h), list(t)] for k, (h, t) in BONES.items()})
    return rig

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
    views = {'front': ((0, 0.0, -4.0), (0, -0.03, 0), 60), 'quarter': ((2.8, 0.1, -2.9), (0, -0.03, 0), 60), 'side': ((4.0, 0.0, 0.0), (0, -0.03, 0), 60), 'back': ((0, 0.0, 4.0), (0, -0.03, 0), 60), 'head': ((0.5, 0.75, -1.1), (0, 0.69, 0), 85), 'bust': ((0, 0.62, -1.7), (0, 0.55, 0), 75), 'face': ((0, 0.69, -1.1), (0, 0.675, 0), 120)}
    for name, (eye, at, lens) in views.items():
        co.location = B(eye); tgt.location = B(at); cam.lens = lens
        if name in ('head', 'bust', 'face'): sc.render.resolution_x = 480; sc.render.resolution_y = 480
        sc.render.filepath = f'{prefix}_{name}.png'; bpy.ops.render.render(write_still=True)


def main(build, name):
    """build() → (rig, groups). Exports out/<name>.glb and renders out/<name>_*.png as asked on the command line: -- export | render | all."""
    mode = (sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'all')
    rig, groups = build(); [g.build(rig) for g in groups]
    if mode in ('export', 'all'): export(os.path.join(OUT, name + '.glb'))
    if mode in ('render', 'all'): render(os.path.join(OUT, name))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend')); print('DONE', name)
