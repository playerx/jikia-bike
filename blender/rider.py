# The rider "Beanie": a stocky man in an olive knit beanie, white shirt tucked into blue jeans with a brown belt, dark sneakers, red-brown beard.
# Modelled from the user's A-pose turnaround video. See riderlib.py for the coordinates, the rig and the export; usage: blender/run.sh blender/rider.py [-- export|render|all]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from riderlib import *

def build():
    rig = start()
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
        L.shell(tube(j['knee'], j['ankle'], [(-0.04, 0.062, 0.064), (0.03, 0.066, 0.07, 0, 0.004), (0.12, 0.064, 0.068, 0, 0.006), (0.22, 0.06, 0.062, 0, 0.004), (0.30, 0.058, 0.06), (0.385, 0.057, 0.059), (0.415, 0.056, 0.058)], 20, 1.0, (0, 0, 1)), lambda i, jj, p: JEANS_D if i >= 6 else JEANS, CLOTH, ['thigh' + k, 'shin' + k])
        x0 = j['ankle'][0]; S = [(0.088, 0.024, -0.862), (0.078, 0.038, -0.828), (0.055, 0.044, -0.812), (0.02, 0.047, -0.808), (-0.03, 0.048, -0.818), (-0.08, 0.049, -0.834), (-0.125, 0.047, -0.85), (-0.16, 0.041, -0.864), (-0.19, 0.029, -0.878), (-0.205, 0.012, -0.886)]
        L.shell([section(z, hw, top, -0.884, x0) for z, hw, top in S], lambda i, jj, p: '#3a3f4b' if (3 <= i <= 6 and p[1] > -0.83) else SHOE_U, LEATHER, ['foot' + k])  # upper, with a lighter tongue; the whole shoe rides on the foot bone
        L.shell([section(z, hw + 0.004, -0.882, FLOOR, x0, 0.5) for z, hw, top in S], SOLE, RUB, ['foot' + k])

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

    return rig, (T, L, H, U, F, HA)

main(build, 'rider')
