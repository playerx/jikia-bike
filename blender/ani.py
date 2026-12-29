# Ani: a young woman with long straight brown hair, a purple varsity jacket with cream sleeves and striped ribbed bands,
# wide-leg light blue jeans and black sneakers with white soles. Modelled from her A-pose turnaround video.
# Same skeleton and coordinates as rider.py (see riderlib.py); usage: blender/run.sh blender/ani.py [-- export|render|all]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from riderlib import *

SKIN2 = '#d9ad92'; HAIR = '#55381f'; HAIR_L = '#6b4a2c'; JK = '#672a8c'; JK_D = '#54207a'; SLV = '#e9e2d3'; SLV_D = '#d9d1c0'; RIB = '#efe8d8'; RIB_S = '#7a3a9a'
PATCH = '#d9c68e'; PATCH_E = '#8a6a3a'; JEANS2 = '#8ea8c8'; JEANS2_D = '#7792b4'; SHOE2 = '#1b1b1f'; SOLE2 = '#e8e6e0'; BROW2 = '#4a3222'; LASH = '#241a16'; LIP = '#b9736b'; SNAP = '#c9c4b8'

def build():
    rig = start()
    # ---- torso: the jacket, boxy and a little oversized, with ribbed hem and collar, pocket welts, chest patch and snaps
    T = Group('Torso'); SP = ['spine']
    body = [(-0.028, 0.190, 0.135, 0.010), (0.0, 0.190, 0.135, 0.010), (0.08, 0.190, 0.134, 0.008), (0.18, 0.190, 0.130, 0.004), (0.28, 0.192, 0.128, 0.004), (0.36, 0.198, 0.122, 0.006), (0.41, 0.205, 0.112, 0.006), (0.445, 0.190, 0.098, 0.006), (0.475, 0.145, 0.082, 0.004), (0.495, 0.095, 0.070, 0.0), (0.51, 0.075, 0.064, -0.002)]
    T.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in body], lambda i, j, p: JK_D if (abs(p[0]) < 0.008 and p[2] < 0 and 1 < i < 9) or p[2] > 0.1 else JK, CLOTH, SP)  # a seam line down the front
    hem = [(-0.068, 0.189, 0.134, 0.010), (-0.058, 0.193, 0.138, 0.010), (-0.047, 0.194, 0.139, 0.010), (-0.036, 0.193, 0.138, 0.010), (-0.026, 0.189, 0.134, 0.010)]
    T.shell([ell(y, a, b, z, 0.86, 28) for y, a, b, z in hem], lambda i, j, p: RIB_S if i == 2 else RIB, CLOTH, SP)
    T.shell([ell(0.49, 0.093, 0.082, 0.0, 0.9, 20), ell(0.515, 0.090, 0.080, -0.002, 0.9, 20), ell(0.54, 0.086, 0.077, -0.003, 0.9, 20), ell(0.565, 0.082, 0.074, -0.004, 0.9, 20), ell(0.57, 0.068, 0.062, -0.004, 0.9, 20)], lambda i, j, p: RIB_S if i == 2 else RIB, CLOTH, SP)  # standing ribbed collar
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

    # ---- head: a finer face, eyes with lashes, lips, and the hair: a cap over the skull and a shell draped down the back and over the shoulders
    H = Group('Head'); HB = ['head']
    H.shell(tube(NECK, TOP, [(-0.035, 0.046, 0.050, 0, 0.003), (0.0, 0.047, 0.051, 0, 0.003), (0.05, 0.049, 0.054, 0, 0.002), (0.08, 0.052, 0.058, 0, 0.0)], 18), SKIN2, SK, HB)
    skull = [(0.565, 0.044, 0.052, 0.004), (0.585, 0.063, 0.075, 0.0), (0.61, 0.073, 0.088, -0.004), (0.64, 0.079, 0.095, -0.004), (0.67, 0.082, 0.097, -0.002), (0.70, 0.083, 0.097, 0.0), (0.73, 0.082, 0.095, 0.002), (0.76, 0.078, 0.090, 0.004), (0.785, 0.063, 0.077, 0.006), (0.80, 0.034, 0.044, 0.006)]
    H.shell([ell(y, a, b, z, 0.95, 24) for y, a, b, z in skull], SKIN2, SK, HB)
    H.shell(tube((0, 0.702, -0.088), (0, 0.668, -0.118), [(-0.004, 0.009, 0.008), (0.012, 0.010, 0.009), (0.03, 0.013, 0.012), (0.044, 0.011, 0.010)], 10, 1.0, (0, 1, 0)), SKIN2, SK, HB)
    for s in (1, -1):
        H.shell(sphere((s * 0.030, 0.707, -0.093), 0.011, 10, 5, (1.3, 0.8, 0.6)), EYE, PLA, HB)
        H.shell(tube((s * 0.016, 0.7185, -0.099), (s * 0.045, 0.7165, -0.086), [(0, 0.0018, 0.0022), (0.015, 0.0022, 0.0028), (0.032, 0.0018, 0.0022)], 8, 0.5, (0, 1, 0)), LASH, CLOTH, HB)
        H.shell(tube((s * 0.014, 0.743, -0.098), (s * 0.054, 0.741, -0.081), [(0, 0.0028, 0.0032), (0.02, 0.0032, 0.0036), (0.044, 0.0026, 0.003)], 8, 0.5, (0, 1, 0)), BROW2, CLOTH, HB)
        H.shell(sphere((s * 0.081, 0.692, 0.006), 0.018, 10, 5, (0.45, 1.1, 0.8)), SKIN2, SK, HB)
    H.shell(tube((-0.021, 0.643, -0.103), (0.021, 0.643, -0.103), [(0, 0.004, 0.0055), (0.021, 0.0045, 0.007), (0.042, 0.004, 0.0055)], 8, 0.8, (0, 1, 0)), LIP, SK, HB)
    # hair cap: rings a little larger than the skull; below the hairline the front points are tucked inside the head so the face stays open
    def hair_ring(y, a, b, z, open_front, wave):
        r = ell(y, a, b, z, 0.95, 28); out = []
        for k, (x, yy, zz) in enumerate(r):
            w = (k + 0.5) / 28 * TAU; q = 1 + wave * math.sin(w * 7 + y * 9)
            x, zz = x * q, z + (zz - z) * q
            if open_front is not None and zz < open_front: zz = open_front
            out.append((x, yy, zz))
        return out
    cap = [(0.818, 0.040, 0.050, 0.006, None), (0.805, 0.072, 0.085, 0.006, None), (0.785, 0.088, 0.100, 0.006, None), (0.762, 0.094, 0.107, 0.005, -0.075), (0.74, 0.097, 0.110, 0.004, -0.035), (0.71, 0.098, 0.112, 0.004, -0.030), (0.67, 0.099, 0.114, 0.006, -0.025), (0.63, 0.098, 0.118, 0.012, -0.02), (0.60, 0.100, 0.122, 0.018, -0.02)]
    streak = lambda i, j, p: HAIR_L if j % 5 == 2 else HAIR
    H.shell([hair_ring(y, a, b, z, o, 0.0) for y, a, b, z, o in cap], streak, CLOTH, HB)
    # the long hair: hangs down the back and over the shoulders; its front points sit inside the jacket, so what shows are the sides and back
    long = [(0.605, 0.100, 0.122, 0.018, -0.02), (0.56, 0.125, 0.135, 0.02, -0.03), (0.51, 0.165, 0.150, 0.015, -0.06), (0.47, 0.200, 0.160, 0.02, -0.085), (0.42, 0.205, 0.155, 0.03, -0.09), (0.36, 0.200, 0.145, 0.04, -0.09), (0.30, 0.190, 0.130, 0.05, -0.09), (0.25, 0.170, 0.110, 0.06, -0.08), (0.21, 0.130, 0.085, 0.065, -0.06), (0.19, 0.070, 0.050, 0.07, -0.04)]
    H.shell([hair_ring(y, a, b, z, o, 0.05) for y, a, b, z, o in long], streak, CLOTH, ['head', 'spine'], sigma=0.12)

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
