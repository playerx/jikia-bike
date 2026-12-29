# Ani: a young woman with long straight brown hair, a purple varsity jacket with cream sleeves and striped ribbed bands,
# wide-leg light blue jeans and black sneakers with white soles. Modelled from her A-pose turnaround video.
# Same skeleton and coordinates as rider.py (see riderlib.py); usage: blender/run.sh blender/ani.py [-- export|render|all]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from riderlib import *

SKIN2 = '#e3bda5'; HAIR = '#5a3d25'; HAIR_L = '#6e4e30'; HAIR_END = '#9a7448'; JK = '#672a8c'; JK_D = '#54207a'; SLV = '#e9e2d3'; SLV_D = '#d9d1c0'; RIB = '#efe8d8'; RIB_S = '#7a3a9a'
PATCH = '#d9c68e'; PATCH_E = '#8a6a3a'; JEANS2 = '#8ea8c8'; JEANS2_D = '#7792b4'; SHOE2 = '#1b1b1f'; SOLE2 = '#e8e6e0'; BROW2 = '#5b4130'; LASH = '#241a16'; LIP = '#b9736b'; SNAP = '#c9c4b8'

def mix_hex(a, b, t):
    a = a.lstrip('#'); b = b.lstrip('#'); return '#' + ''.join('%02x' % round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t) for i in (0, 2, 4))

def build():
    rig = start()
    # ---- torso: the jacket, boxy and a little oversized, with ribbed hem and collar, pocket welts, chest patch and snaps
    T = Group('Torso'); SP = ['spine']
    body = [(-0.028, 0.190, 0.135, 0.010), (0.0, 0.190, 0.135, 0.010), (0.08, 0.190, 0.134, 0.008), (0.18, 0.190, 0.130, 0.004), (0.28, 0.192, 0.128, 0.004), (0.36, 0.198, 0.122, 0.006), (0.41, 0.205, 0.112, 0.006), (0.445, 0.190, 0.098, 0.006), (0.475, 0.145, 0.082, 0.004), (0.495, 0.095, 0.070, 0.0), (0.51, 0.075, 0.064, -0.002)]
    T.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in body], lambda i, j, p: JK_D if (abs(p[0]) < 0.008 and p[2] < 0 and 1 < i < 9) or p[2] > 0.1 else JK, CLOTH, SP)  # a seam line down the front
    hem = [(-0.068, 0.189, 0.134, 0.010), (-0.058, 0.193, 0.138, 0.010), (-0.047, 0.194, 0.139, 0.010), (-0.036, 0.193, 0.138, 0.010), (-0.026, 0.189, 0.134, 0.010)]
    T.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in hem], lambda i, j, p: RIB_S if i == 2 else RIB, CLOTH, SP)
    T.shell([ell(0.488, 0.094, 0.083, 0.0, 0.9, 24), ell(0.503, 0.089, 0.079, -0.001, 0.9, 24), ell(0.517, 0.084, 0.075, -0.002, 0.9, 24), ell(0.532, 0.079, 0.071, -0.003, 0.9, 24), ell(0.536, 0.066, 0.060, -0.003, 0.9, 24)], lambda i, j, p: RIB_S if i == 2 else RIB, CLOTH, SP)  # low ribbed collar
    for s in (1, -1): T.shell(tube((s * 0.142, 0.03, -0.108), (s * 0.147, 0.17, -0.104), [(0, 0.007, 0.009), (0.07, 0.0075, 0.009), (0.14, 0.007, 0.009)], 8, 0.4, (0, 1, 0)), RIB, CLOTH, SP)  # pocket welts
    T.shell(tube((-0.072, 0.30, -0.114), (-0.072, 0.30, -0.130), [(0, 0.040, 0.052), (0.006, 0.044, 0.056), (0.014, 0.040, 0.052)], 12, 0.3, (0, 1, 0)), lambda i, j, p: PATCH_E if i != 1 else PATCH, CLOTH, SP)  # chest patch (her left)
    for y in (0.03, 0.11, 0.19, 0.27, 0.35): T.shell(sphere((0, y, -0.133), 0.0065, 8, 4, (1, 1, 0.6)), SNAP, MET, SP)

    # ---- legs: wide jeans stacking on the shoes
    L = Group('Legs')
    L.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in ((-0.17, 0.150, 0.110, 0.012), (-0.11, 0.170, 0.122, 0.012), (-0.05, 0.178, 0.127, 0.012), (-0.01, 0.178, 0.127, 0.012), (0.02, 0.170, 0.120, 0.010))], lambda i, j, p: JEANS2_D if p[2] > 0.07 or i == 0 else JEANS2, CLOTH, ['spine', 'thighR', 'thighL'], sigma=0.09)
    for s, k in ((1, 'R'), (-1, 'L')):
        j = J(s)
        L.shell(tube(j['hip'], j['knee'], [(-0.03, 0.082, 0.088), (0.05, 0.098, 0.100), (0.15, 0.100, 0.100), (0.26, 0.097, 0.097), (0.36, 0.094, 0.094), (0.44, 0.093, 0.093), (0.47, 0.091, 0.091)], 20, 1.0, (0, 0, 1)), lambda i, jj, p: JEANS2_D if p[2] > j['hip'][2] + 0.04 else JEANS2, CLOTH, ['thigh' + k, 'shin' + k])
        L.shell(tube(j['knee'], j['ankle'], [(-0.04, 0.088, 0.088), (0.05, 0.091, 0.091, 0, 0.003), (0.15, 0.094, 0.094, 0, 0.004), (0.25, 0.097, 0.097, 0, 0.003), (0.33, 0.099, 0.099), (0.385, 0.101, 0.101), (0.43, 0.102, 0.102), (0.45, 0.098, 0.098)], 20, 1.0, (0, 0, 1)), lambda i, jj, p: JEANS2_D if p[2] > 0.05 or i >= 7 else JEANS2, CLOTH, ['thigh' + k, 'shin' + k])
        x0 = j['ankle'][0]; S = [(0.08, 0.022, -0.866), (0.07, 0.034, -0.838), (0.05, 0.040, -0.822), (0.02, 0.043, -0.818), (-0.03, 0.044, -0.826), (-0.08, 0.044, -0.840), (-0.12, 0.042, -0.853), (-0.155, 0.036, -0.866), (-0.18, 0.025, -0.879), (-0.195, 0.010, -0.887)]
        L.shell([section(z, hw, top, -0.886, x0) for z, hw, top in S], SHOE2, LEATHER, ['foot' + k])
        L.shell([section(z, hw + 0.004, -0.884, FLOOR, x0, 0.5) for z, hw, top in S], SOLE2, RUB, ['foot' + k])

    # ---- head: one sculpted face surface (sockets, nose, lips, chin and blush), with eyes, lashes, brows and lips laid on it
    H = Group('Head'); HB = ['head']
    H.shell(tube(NECK, TOP, [(-0.035, 0.043, 0.047, 0, 0.003), (0.0, 0.042, 0.046, 0, 0.003), (0.05, 0.042, 0.047, 0, 0.002), (0.08, 0.045, 0.052, 0, 0.0)], 20), SKIN2, SK, HB)
    skull = [(0.552, 0.020, 0.032, -0.014), (0.558, 0.030, 0.047, -0.013), (0.57, 0.040, 0.060, -0.011), (0.585, 0.048, 0.070, -0.009), (0.605, 0.0565, 0.080, -0.007), (0.63, 0.066, 0.089, -0.005), (0.66, 0.074, 0.095, -0.003), (0.69, 0.079, 0.097, -0.001), (0.72, 0.080, 0.097, 0.001), (0.75, 0.079, 0.095, 0.003), (0.775, 0.073, 0.088, 0.005), (0.795, 0.058, 0.072, 0.006), (0.81, 0.030, 0.040, 0.006)]
    def prof(y):
        """Skull half width, half depth and centre z at height y (smooth through the rings above)."""
        k = max(0, min(len(skull) - 2, sum(r[0] <= y for r in skull) - 1)); r0, r1, r2, r3 = skull[max(k - 1, 0)], skull[k], skull[k + 1], skull[min(k + 2, len(skull) - 1)]; h = r2[0] - r1[0]; t = max(0, min(1, (y - r1[0]) / h)); out = []
        for i in (1, 2, 3):
            m1 = (r2[i] - r0[i]) / (r2[0] - r0[0]) * h; m2 = (r3[i] - r1[i]) / (r3[0] - r1[0]) * h
            out.append((2 * t**3 - 3 * t**2 + 1) * r1[i] + (t**3 - 2 * t**2 + t) * m1 + (3 * t**2 - 2 * t**3) * r2[i] + (t**3 - t**2) * m2)
        return out
    gs = lambda x, y, x0, y0, sx, sy: math.exp(-((x - x0) / sx) ** 2 - ((y - y0) / sy) ** 2)
    EX, EY, NT = 0.0305, 0.692, 0.650  # eye centre, height of the nose tip
    def relief(x, y):
        """How far the face stands out from the plain skull."""
        ax = abs(x); d = -0.006 * gs(ax, y, EX, EY + 0.002, 0.017, 0.011) + 0.0035 * gs(ax, y, 0.044, 0.658, 0.020, 0.018) + 0.004 * gs(x, y, 0, 0.618, 0.022, 0.015) + 0.009 * gs(x, y, 0, 0.576, 0.018, 0.013)
        t = (0.706 - y) / (0.706 - NT)  # the nose: a slim bridge widening to a small soft tip
        n = 0 if t < 0 else (0.0165 * t ** 1.15 if t < 1 else 0.0165 * math.exp(-((y - NT) / 0.0065) ** 2))
        return d + n * math.exp(-(x / (0.0062 + 0.0035 * max(0, min(1, t)))) ** 2) + 0.0045 * gs(ax, y, 0.0095, NT - 0.001, 0.0045, 0.005)
    def surf(x, y): a, b, zc = prof(y); return zc - b * math.sqrt(max(0, 1 - (x / a) ** 2)) - relief(x, y)
    def skin(i, j, p):
        x, y, z = p; ax = abs(x)
        if z > -0.02: return SKIN2
        k = 0.22 * gs(ax, y, 0.045, 0.654, 0.017, 0.013) + 0.16 * gs(x, y, 0, NT, 0.010, 0.008); c = mix_hex(SKIN2, '#d9796c', k)
        return mix_hex(c, '#a8705c', 0.38 * gs(ax, y, EX, EY + 0.008, 0.017, 0.006))  # blush; soft shade on the lids
    ys = [0.552, 0.555] + [0.558 + 0.005 * i for i in range(36)] + [0.745, 0.76, 0.775, 0.787, 0.797, 0.805, 0.81]
    def head_ring(y):
        a, b, zc = prof(y); r = []
        for k in range(40): t = -1 + 2 * k / 39; w = PI / 2 * (0.45 * t + 0.55 * t ** 3); x = a * math.sin(w); r.append((x, y, zc - b * math.cos(w) - relief(x, y) * math.cos(w)))  # front, dense in the middle
        for k in range(1, 13): w = PI / 2 + PI * k / 13; r.append((a * math.sin(w), y, zc - b * math.cos(w)))
        return r
    H.shell([head_ring(y) for y in ys], skin, SK, HB)
    def patch(outline, out, color, kind, c, steps=(1, 0.8, 0.5, 0.2)):
        """A small closed shape lying on the face: outline points (x, y) round c; out(x, y) = how far it stands off the skin."""
        rings = [[(x, y, surf(x, y) + 0.004) for x, y in outline]]
        for q in steps: rings.append([(x, y, surf(x, y) - out(x, y)) for x, y in ((c[0] + (x - c[0]) * q, c[1] + (y - c[1]) * q) for x, y in outline)])
        H.shell(rings, color, kind, HB)
    def stroke(pts, rad, color, kind, off=0.0008):
        """A tapered line drawn on the face through (x, y) points: rad(t) = half thickness."""
        n = len(pts); rings = []
        for i, (x, y) in enumerate(pts):
            x0, y0 = pts[max(i - 1, 0)]; x1, y1 = pts[min(i + 1, n - 1)]; l = math.hypot(x1 - x0, y1 - y0); nx, ny = -(y1 - y0) / l, (x1 - x0) / l; r = rad(i / (n - 1)); z = surf(x, y) - off
            rings.append([(x + nx * r * math.cos(k / 6 * TAU), y + ny * r * math.cos(k / 6 * TAU), z - min(r, 0.0016) * math.sin(k / 6 * TAU)) for k in range(6)])
        H.shell(rings, color, kind, HB)
    W, UPH, LOH = 0.0150, 0.0088, 0.0058  # eye half width, height above and below its middle
    for s in (1, -1):
        lift = lambda u: EY + 0.0016 * u  # the outer corner sits a little higher (u: -1 inner … 1 outer)
        up = lambda u: lift(u) + UPH * max(0, 1 - u * u) ** 0.75; lo = lambda u: lift(u) - LOH * max(0, 1 - u * u) ** 0.9
        X = lambda u: s * (EX + W * u); U = lambda x: max(-1, min(1, (s * x - EX) / W))
        bul = lambda x, y: 0.0014 + 0.0030 * max(0, 1 - U(x) ** 2)  # the eyeball's curve
        us = [math.cos(k / 24 * TAU) for k in range(24)]; almond = [(X(u), up(u) if k < 12 else lo(u)) for k, u in enumerate(us)]
        patch(almond, bul, '#f4efe9', PLA, (X(0), EY + 0.001))
        def disc(r, off, col, cx=0.0, cy=0.0006, n=20):  # round, but never past the lids
            pts = []
            for k in range(n): x = s * EX + cx + r * math.cos(k / n * TAU); y = EY + cy + r * math.sin(k / n * TAU); pts.append((x, max(lo(U(x)) + 0.0002, min(up(U(x)) - 0.0002, y))))
            patch(pts, lambda x, y: bul(x, y) + off, col, PLA, (s * EX + cx, EY + cy))
        disc(0.0082, 0.0005, '#3a2415'); disc(0.0070, 0.0008, '#7a5030'); disc(0.0036, 0.0011, '#14100e'); disc(0.0015, 0.0014, '#ffffff', 0.0026, 0.0036, 10)
        L_ = [-1 + 2 * k / 14 for k in range(15)]
        stroke([(X(u), up(u) + 0.0004) for u in L_] + [(X(1.16), lift(1) + 0.0022)], lambda t: 0.0005 + 0.0011 * math.sin(PI * min(1, t * 0.62 + 0.05)), LASH, CLOTH, 0.0032)  # lash line with a small wing
        stroke([(X(u), up(u) + 0.0042) for u in L_[1:-1]], lambda t: 0.0002 + 0.0005 * math.sin(PI * t), '#b98871', SK, 0.0002)  # crease of the lid
        stroke([(X(u), lo(u) - 0.0002) for u in L_[1:-1]], lambda t: 0.0002 + 0.0004 * t, '#8a5f4d', SK, 0.0016)
        brow = [(0.0135, 0.7105), (0.020, 0.7135), (0.028, 0.7160), (0.036, 0.7170), (0.044, 0.7155), (0.0515, 0.7115)]
        stroke([(s * x, y) for x, y in brow], lambda t: 0.0021 * (1 - t) ** 0.5 * min(1, 0.6 + 2 * t) + 0.0003, BROW2, CLOTH, 0.0004)
        patch([(s * 0.0052 + 0.0021 * math.cos(k / 8 * TAU), NT - 0.0068 + 0.0010 * math.sin(k / 8 * TAU)) for k in range(8)], lambda x, y: 0.0004, '#8d5a49', SK, (s * 0.0052, NT - 0.0068), (1, 0.4))  # nostril
        H.shell(sphere((s * 0.077, 0.682, 0.008), 0.016, 10, 5, (0.45, 1.1, 0.8)), SKIN2, SK, HB)
    # lips: a cupid's bow above, a fuller lower lip, the corners turned up into a small smile
    MY, MW = 0.6170, 0.0190; mid = lambda u: MY + 0.0026 * u * u
    bow = lambda u: mid(u) + 0.0056 * (1 - abs(u)) ** 0.75 * (1 - 0.22 * math.exp(-(u / 0.14) ** 2)); low = lambda u: mid(u) - 0.0072 * max(0, 1 - u * u) ** 0.8
    ls = [-1 + 2 * k / 16 for k in range(17)]
    for edge, col, full in ((bow, '#bf6a66', 0.0020), (low, '#cc7873', 0.0030)):
        o = [(MW * u, mid(u)) for u in ls] + [(MW * u, edge(u)) for u in reversed(ls[1:-1])]
        patch(o, lambda x, y, f=full: 0.0005 + f * max(0, 1 - (x / MW) ** 2) ** 0.7, col, SK, (0, (mid(0) + edge(0)) / 2), (1, 0.75, 0.4, 0.1))
    stroke([(MW * 1.06 * u, mid(u)) for u in ls], lambda t: 0.0003 + 0.0004 * math.sin(PI * t), '#7d3b3b', SK, 0.0024)

    # hair: one continuous sheet from the crown to the ends, open at the front: a middle parting that widens round the face, nothing under the chin
    def hair_col(i, j, p):
        x, y, z = p; base = HAIR_L if j % 7 == 3 else HAIR
        if abs(x) < 0.004 and z < 0.02 and y > 0.79: return '#3b2716'  # the parting
        return mix_hex(base, HAIR_END, min(1, (0.42 - y) / 0.2)) if y < 0.42 else base  # lighter towards the ends
    def sheet(y, a, b, z, open_x, reach=None, n=36, thick=0.018):
        """Outer arc round the back, inner arc returning. open_x: half width of the opening at the front; reach: the same as an angle from the back."""
        reach = math.radians(reach) if reach else PI - math.asin(min(1, open_x / a)) if open_x else PI + 0.04; out = []; d0 = min(thick, a * 0.5)
        for inner in (0, 1):
            for k in range(n):
                f = -1 + 2 * k / (n - 1); f = -f if inner else f; w = reach * f; wave = 0.03 * max(0, min(1, (0.62 - y) / 0.1)); q = 1 + wave * math.sin(w * 7 + y * 9) - (0.055 * f ** 8 if open_x else 0); d = d0 * inner
                out.append(((a * q - d) * math.sin(w), y, z + (b * q - d) * math.cos(w)))
        return out
    hair = [(0.842, 0.012, 0.016, 0.008, 0), (0.840, 0.030, 0.038, 0.008, 0), (0.833, 0.050, 0.062, 0.007, 0), (0.822, 0.067, 0.081, 0.006, 0), (0.808, 0.080, 0.094, 0.006, 0), (0.792, 0.088, 0.102, 0.005, 0), (0.780, 0.0915, 0.105, 0.005, 0), (0.771, 0.093, 0.106, 0.004, 0.007), (0.763, 0.094, 0.107, 0.004, 0.020), (0.753, 0.095, 0.108, 0.004, 0.034), (0.741, 0.096, 0.109, 0.004, 0.047), (0.729, 0.096, 0.109, 0.004, 0.057), (0.715, 0.0965, 0.110, 0.004, 0.067), (0.69, 0.097, 0.112, 0.005, 0.075), (0.66, 0.098, 0.115, 0.009, 0.080), (0.63, 0.101, 0.120, 0.014, 0.086), (0.60, 0.106, 0.126, 0.018, 0.093)]
    long = [(0.565, 0.115, 0.131, 0.02, 0, 112), (0.52, 0.140, 0.145, 0.015, 0, 102), (0.48, 0.168, 0.152, 0.02, 0, 94), (0.43, 0.178, 0.148, 0.03, 0, 90), (0.37, 0.174, 0.140, 0.04, 0, 88), (0.31, 0.168, 0.128, 0.05, 0, 86), (0.26, 0.152, 0.110, 0.06, 0, 84), (0.22, 0.118, 0.090, 0.065, 0, 80), (0.20, 0.070, 0.070, 0.07, 0, 75)]
    H.shell([sheet(*r) for r in hair + long], hair_col, CLOTH, ['head', 'spine'], sigma=0.06)
    # one lock each side, from beside the cheek over the front of the shoulder and down the jacket: (y, x, z, half width, half depth)
    lock = [(0.72, 0.078, -0.036, 0.004, 0.010), (0.69, 0.081, -0.036, 0.008, 0.017), (0.65, 0.085, -0.038, 0.012, 0.021), (0.60, 0.092, -0.044, 0.015, 0.022), (0.55, 0.100, -0.062, 0.020, 0.019), (0.50, 0.108, -0.082, 0.025, 0.017), (0.45, 0.110, -0.094, 0.028, 0.017), (0.40, 0.108, -0.106, 0.029, 0.017), (0.34, 0.106, -0.113, 0.028, 0.017), (0.28, 0.104, -0.115, 0.024, 0.016), (0.23, 0.101, -0.115, 0.016, 0.013), (0.20, 0.099, -0.114, 0.005, 0.006)]
    for s in (1, -1): H.shell([ell(y, rx, rz, z, 1.0, 12, s * x) for y, x, z, rx, rz in lock], hair_col, CLOTH, ['head', 'spine'], sigma=0.08)

    # ---- arms: cream sleeves with striped ribbed cuffs; slim hands
    U = Group('ArmUpper'); F = Group('ArmLower'); HA = Group('Hands')
    for s, k in ((1, 'R'), (-1, 'L')):
        j = J(s); ub = ['upper' + k, 'lower' + k]
        U.shell(tube(j['sh'], j['el'], [(-0.055, 0.028, 0.028), (-0.035, 0.056, 0.058), (0.0, 0.065, 0.065), (0.06, 0.063, 0.063), (0.14, 0.059, 0.059), (0.22, 0.056, 0.056), (0.28, 0.054, 0.054), (0.315, 0.049, 0.049)], 18, 1.0, (0, 0, 1)), lambda i, jj, p: SLV_D if i <= 1 else SLV, CLOTH, ub)
        F.shell(tube(j['el'], j['wr'], [(-0.035, 0.048, 0.048), (0.0, 0.053, 0.053), (0.08, 0.051, 0.049), (0.16, 0.048, 0.046), (0.21, 0.047, 0.045), (0.216, 0.044, 0.042), (0.232, 0.043, 0.041), (0.248, 0.043, 0.041), (0.262, 0.042, 0.040), (0.268, 0.033, 0.031)], 18, 1.0, (0, 0, 1)), lambda i, jj, p: RIB_S if i == 7 else RIB if i >= 5 else SLV, CLOTH, ub)
        F.shell(tube(j['el'], j['wr'], [(0.25, 0.026, 0.026), (0.27, 0.027, 0.026), (0.29, 0.026, 0.025)], 14, 1.0, (0, 0, 1)), SKIN2, SK, ['lower' + k])
        hb = ['lower' + k, 'hand' + k]
        HA.shell(tube(j['wr'], j['tip'], [(-0.012, 0.014, 0.026), (0.02, 0.015, 0.036), (0.06, 0.015, 0.041), (0.11, 0.014, 0.039), (0.15, 0.012, 0.032), (0.18, 0.008, 0.018)], 16, 0.8, (0, 0, 1)), SKIN2, SK, hb)
        p0 = add(j['wr'], j['ad'], 0.035); HA.shell(tube(p0, add(add(p0, j['ad'], 0.028), (0, 0, -1), 0.045), [(0, 0.0095, 0.0095), (0.03, 0.0095, 0.0095), (0.055, 0.007, 0.007)], 10), SKIN2, SK, hb)
    return rig, (T, L, H, U, F, HA)

main(build, 'ani')
