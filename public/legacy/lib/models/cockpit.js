// What the rider has in front of him: grips, brake levers, shifter, assist buttons, bell, cables, display, wire basket. Bike space (see bike.js); built for the right side and mirrored.
import * as THREE from 'three';
import { M, BIAS, PI, TAU, Part, lerp, clamp, add, sub, cross, dot, unit, mix3, turn, block, picture, finish, PIC } from './shape.js';

const ALU = ['#c0c5c8', [M.metal, 0.14, 0]], STEEL = ['#a4a9ad', [M.metal, -0.04, 0]], DARK = ['#202327', [M.plastic, -0.08, 0]], BLACK = ['#141517', [M.plastic, -0.02, 0]], RUB = ['#1a1b1d', [M.rubber, 0, 0]], RUB2 = ['#121314', [M.rubber, 0, 0.35]], ANO = ['#7fb80f', [M.metal, 0.1, 0]], BRASS = ['#c4953f', [M.metal, -0.05, 0]], WIRE = ['#2b2f33', [M.paint, 0, 0]], HOLE = ['#050506', [M.plastic, 0.3, 0.8]];

/** Round bar along points. r = radius, or t => radius | [along side, across]; k = [colour, mat] or (i, j) => that. */
export function pipe(P, pts, r, k, { n = 12, seg = 8, side = [0, 1, 0], caps = [true, true], line = false, closed = false } = {}) {
  const V = pts.map((p) => new THREE.Vector3(...p)), cv = line ? null : new THREE.CatmullRomCurve3(V, closed, 'centripetal'), N = line ? pts.length - (closed ? 0 : 1) : n, C = [], R = [];
  for (let i = 0; i < (closed ? N : N + 1); i++) {
    const t = i / N, c = line ? pts[i] : cv.getPoint(t).toArray(), q = pts.length, d = line ? unit(add(unit(sub(pts[closed ? (i + 1) % q : Math.min(i + 1, q - 1)], c)), unit(sub(c, pts[closed ? (i + q - 1) % q : Math.max(i - 1, 0)])))) : cv.getTangent(t).toArray(), s = unit(sub(side, d.map((v) => v * dot(side, d)))), u = cross(d, s), a = typeof r === 'function' ? r(t) : r, [ra, rb] = Array.isArray(a) ? a : [a, a];
    C.push(c); R.push(Array.from({ length: seg }, (_, j) => { const w = (j + 0.5) / seg * TAU; return add(add(c, s, ra * Math.cos(w)), u, rb * Math.sin(w)); }));
  }
  const K = (i, j) => (typeof k === 'function' ? k(i, j) : k); for (let i = 0; i < N; i++) { const e = (i + 1) % R.length, m = mix3(C[i], C[e], 0.5); for (let j = 0; j < seg; j++) { const q = (j + 1) % seg, c = K(i, j); P.quad(R[i][j], R[e][j], R[e][q], R[i][q], c[0], c[1], sub(mix3(R[i][j], R[e][q], 0.5), m)); } }
  if (!closed) { if (caps[0]) P.cap(R[0], K(0, 0), sub(C[0], C[1])); if (caps[1]) P.cap(R[R.length - 1], K(N - 1, 0), sub(C[N], C[N - 1])); } return P;
}
/** Bent wire: corners of a line of points rounded with radius r. */
const bent = (pts, r, m = 2) => pts.flatMap((p, i) => { if (!i || i === pts.length - 1) return [p]; const a = add(p, unit(sub(pts[i - 1], p)), r), b = add(p, unit(sub(pts[i + 1], p)), r); return Array.from({ length: m + 1 }, (_, k) => { const t = k / m; return mix3(mix3(a, p, t), mix3(p, b, t), t); }); });

/** Pivot of the right brake lever in grip space (origin grip middle, x outwards, forearm from +z). */
export const LEVER = [-0.0785, 0, -0.0385];
/** Right brake lever in grip space, turned about its pivot (origin). */
export function lever() {
  const P = new Part(1.0), S = new Part(0.5), at = (d, y, f) => sub([d, y, -f], LEVER);
  pipe(P, [at(-0.0815, 0, 0.0365), at(-0.076, -0.0005, 0.0425), at(-0.062, -0.0015, 0.0485), at(-0.04, -0.0025, 0.0505), at(-0.012, -0.0035, 0.0515), at(0.018, -0.004, 0.0515), at(0.042, -0.004, 0.0512), at(0.056, -0.0036, 0.0528), at(0.0625, -0.003, 0.0555)], (t) => { const e = Math.exp(-(((t - 0.965) / 0.035) ** 2)); return [lerp(0.0066, 0.0054, clamp(t * 4, 0, 1)) + 0.0014 * e + (t > 0.995 ? -0.003 : 0), lerp(0.0052, 0.0037, clamp(t * 4, 0, 1)) + 0.0024 * e + (t > 0.995 ? -0.003 : 0)]; }, ALU, { n: 17, seg: 8 });
  for (const [d, f, r] of [[-0.066, 0.0474, 0.0021], [-0.0585, 0.0492, 0.0018]]) turn(S, at(d, 0.0042, f), [0, 1, 0], [[0, r + 0.0008], [0.0011, r + 0.0006], [0.0012, r], [0.0013, 0.0001]], (i) => (i > 1 ? HOLE : ALU), 6, [false, false]);
  return finish([P, S]);
}

/** Fixed parts on the bar, both sides. G(d, up, fwd) = point next to the right grip in bike space. */
export function cockpit(G) {
  const P = new Part(0.9), S = new Part(0.5), A = unit(sub(G(1), G(0))), F = unit(sub(G(0, 0, 1), G(0))), U = [0, 1, 0], ring = (d0, prof, k, seg = 16, p = S) => turn(p, G(d0), A, prof, k, seg, [true, true]);
  // grip: rubber with ribs where it can be seen, smooth under the hand; flange, anodised clamp with its screw, end plug
  { const D = [[-0.0585, 0.0166], [-0.058, 0.0205], [-0.0558, 0.0205], [-0.0552, 0.0174]]; for (let i = 0; i < 2; i++) { const q = -0.0545 + i * 0.0042; D.push([q, 0.0182], [q + 0.0022, 0.0182], [q + 0.0026, 0.017], [q + 0.0038, 0.017]); } D.push([-0.045, 0.0176], [0.036, 0.0176]); for (let i = 0; i < 5; i++) { const q = 0.0385 + i * 0.0043; D.push([q, 0.0184], [q + 0.0022, 0.0184], [q + 0.0026, 0.0171], [q + 0.0039, 0.0171]); } D.push([0.0605, 0.0196], [0.0635, 0.0196], [0.0645, 0.0168]);
    turn(P, G(0), A, D, (i) => (D[i][1] < 0.0174 && D[i + 1][1] < 0.0174 ? RUB2 : RUB), 12, [false, false]); }
  ring(-0.0675, [[0, 0.0163], [0.0008, 0.0186], [0.0075, 0.0186], [0.0085, 0.0165]], ANO, 14); block(S, add(G(-0.0632, 0.0175, 0.004), U, 0), [0.0037, 0.0032, 0.0062], ANO); turn(S, G(-0.0632, 0.0185, 0.0068), F, [[0, 0.0026], [0.0042, 0.0026], [0.0043, 0.0014], [0.003, 0.0001]], (i) => (i > 1 ? HOLE : STEEL), 6, [false, false]);
  ring(0.0642, [[0, 0.0166], [0.0008, 0.0184], [0.0055, 0.0184], [0.0075, 0.0165]], ANO, 14); ring(0.0717, [[0, 0.0142], [0.0015, 0.0135], [0.0018, 0.006], [0.0004, 0.0001]], (i) => (i > 1 ? HOLE : BLACK), 12);
  // brake: clamp with two screws, body, pivot, adjuster
  ring(-0.0875, [[0, 0.0160], [0.0012, 0.0180], [0.0148, 0.0180], [0.016, 0.0160]], DARK, 14);
  pipe(P, [G(-0.0795, 0, 0.010), G(-0.0797, 0, 0.024), G(-0.0792, 0, 0.0335), G(-0.0785, 0, 0.0445)], (t) => [lerp(0.0098, 0.0078, t), lerp(0.0100, 0.0074, t)], DARK, { n: 3, seg: 8 });
  turn(S, G(-0.0785, -0.0108, 0.0385), U, [[0, 0.0058], [0.001, 0.0072], [0.0206, 0.0072], [0.0216, 0.0058]], DARK, 10, [true, true]); turn(S, G(-0.0785, 0.0106, 0.0385), U, [[0, 0.0044], [0.0022, 0.0042], [0.0027, 0.0034], [0.0028, 0.002], [0.0014, 0.0001]], (i) => (i > 2 ? HOLE : STEEL), 6, [false, false]);
  for (const y of [0.0115, -0.0115]) { block(S, G(-0.0795, y, 0.0145), [0.0052, 0.0036, 0.0065], DARK, { yaw: -Math.atan2(A[2], A[0]) }); turn(S, G(-0.0795, y, 0.0205), F, [[0, 0.0031], [0.0024, 0.0031], [0.0025, 0.0017], [0.0012, 0.0001]], (i) => (i > 1 ? HOLE : STEEL), 6, [false, false]); }
  const E = unit(add(add([0, 0.06, 0], A, -1), F, 0.62)), e0 = G(-0.0835, 0.0005, 0.0345); turn(S, e0, E, [[0, 0.0052], [0.004, 0.0054], [0.0042, 0.0042], [0.006, 0.0042], [0.0061, 0.0056], [0.0085, 0.0056], [0.0086, 0.0044], [0.0098, 0.0044], [0.0099, 0.0051], [0.0205, 0.0051], [0.0212, 0.0040]], (i) => (i < 1 ? DARK : STEEL), 8, [false, true]);
  turn(S, add(e0, E, 0.0205), E, [[0, 0.0037], [0.0105, 0.0037], [0.0112, 0.0027]], ['#d4d8da', [M.metal, -0.08, 0]], 8, [false, false]);
  const c0 = add(e0, E, 0.030), H = [0, 1, 0], hose = (p, r, n = 15, k = ['#17181a', [M.plastic, -0.22, 0]]) => pipe(P, p, r, k, { n, seg: 5, side: H, caps: [false, false] });
  hose([c0, add(c0, E, 0.022), [0.106, 1.0855, -0.877], [0.066, 1.052, -0.905], [0.034, 0.985, -0.9], [0.0175, 0.905, -0.877], [0.0145, 0.842, -0.876]], 0.0027, 15);
  turn(S, [0.0146, 0.858, -0.8765], [0, -1, 0.02], [[0, 0.0044], [0.012, 0.0044], [0.013, 0.006], [0.018, 0.006]], BLACK, 8, [true, false]);
  const both = [P, S, P.mirrored(), S.mirrored()], X = new Part(0.9), Y = new Part(0.5);
  // right: twist shifter with ribs and a little window
  { const seg = 16, prof = [[0, 0.0158], [0.001, 0.0186], [0.0045, 0.0186], [0.005, 0.0196], [0.0195, 0.0204], [0.021, 0.0192], [0.022, 0.016]], u = cross(A, U), rows = prof.map(([h, r], i) => Array.from({ length: seg * 2 }, (_, k) => { const w = k / (seg * 2) * TAU, q = r - (i === 3 || i === 4 ? (k % 4 < 2 ? 0 : 0.0012) : 0); return add(add(add(G(-0.1115), A, h), U, q * Math.cos(w)), u, q * Math.sin(w)); }));
    X.grid(rows, (i) => (i === 3 ? RUB : BLACK), (x, y, z) => { const q = sub([x, y, z], G(-0.1005)), h = dot(q, A), e = unit(add(q, A, -h)); return add(e, A, h > 0.0095 ? 1 : h < -0.0105 ? -1 : 0); }, { loop: true });
    const w = G(-0.1105, 0.0185, 0.003), yaw = -Math.atan2(A[2], A[0]); block(Y, w, [0.0125, 0.0035, 0.0105], BLACK, { yaw, pitch: 0.42, taper: 0.86 }); const n = unit(add(add([0, 0, 0], U, Math.cos(0.42)), F, -Math.sin(0.42))), v = unit(sub(F, n.map((q) => q * dot(F, n)))); picture(Y, add(add(w, n, 0.0038), v, 0.0005), A.map((q) => q * 0.0095), v.map((q) => q * 0.0052), PIC.gears);
    pipe(X, [G(-0.111, -0.013, 0.012), G(-0.1175, -0.013, 0.034), [0.118, 1.055, -0.862], [0.07, 1.028, -0.889], [0.03, 0.968, -0.892], [0.007, 0.9, -0.873], [0.005, 0.842, -0.876]], 0.0024, ['#17181a', [M.plastic, -0.22, 0]], { n: 13, seg: 5, caps: [false, false] }); }
  // left: pod with plus and minus for the motor, and its thinner lead
  { const m = ([x, y, z]) => [-x, y, z], c = m(G(-0.1035, 0.0135, 0.0005)), yaw = Math.atan2(A[2], A[0]), p = 0.36, An = [A[0], 0, -A[2]], n = unit(add(add([0, 0, 0], U, Math.cos(p)), [-F[0], 0, F[2]], -Math.sin(p))), v = unit(cross(n, An)); const v2 = v.map((q) => (v[2] > 0 ? -q : q)), on = (a, b, h = 0) => add(add(add(c, An, a), v2, b), n, h);
    turn(Y, m(G(-0.0955)), An, [[0, 0.0158], [0.0008, 0.0178], [0.0112, 0.0178], [0.012, 0.0158]], BLACK, 16, [true, true]);
    const slab = (a, b, w, d, h0, h1, k, r) => { const q = (h, s) => { const o = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i < 4; i++) { const t = (a0 + i / 3) * PI / 2; o.push(on(a + (sx * (w - r) + r * Math.cos(t)) * s, b + (sz * (d - r) + r * Math.sin(t)) * s, h)); } return o; }, R = [q(h0, 1), q(h1 - 0.0014, 1), q(h1, 1 - 0.0014 / w)]; X.grid(R, k, (x, y, z) => { const e = sub([x, y, z], on(a, b, (h0 + h1) / 2)); return e; }, { loop: true }); Y.cap(R[2], k, n); };
    slab(0, 0, 0.0185, 0.0155, -0.012, 0.006, DARK, 0.006); slab(-0.0085, 0.001, 0.0062, 0.0098, 0.004, 0.0078, ['#2f3338', [M.rubber, 0.3, 0]], 0.003); slab(0.0085, 0.001, 0.0062, 0.0098, 0.004, 0.0078, ['#2f3338', [M.rubber, 0.3, 0]], 0.003);
    const tick = (a, b, w, d, k) => { const h = 0.0081; Y.quad(on(a - w, b - d, h), on(a + w, b - d, h), on(a + w, b + d, h), on(a - w, b + d, h), k[0], k[1], n); }, W = ['#e4e8e6', [M.plastic + BIAS, 0, 0]]; tick(-0.0085, 0.001, 0.0032, 0.0006, W); tick(0.0085, 0.001, 0.0032, 0.0006, W); tick(0.0085, 0.001, 0.0006, 0.0032, W); tick(0, 0.0118, 0.0018, 0.0009, ['#a6ef2a', [M.light + BIAS, 1.5, 0]]);
    pipe(X, [on(0.0185, 0.006, -0.006), on(0.027, 0.014, -0.006), [-0.108, 1.071, -0.862], [-0.066, 1.036, -0.886], [-0.028, 0.968, -0.89], [-0.0065, 0.9, -0.873], [-0.0045, 0.842, -0.876]], 0.0019, ['#17181a', [M.plastic, -0.22, 0]], { n: 13, seg: 4, caps: [false, false] }); }
  // cable clip where they come together
  block(Y, [0, 0.93, -0.8845], [0.0265, 0.0035, 0.0058], BLACK, { pitch: 0.3 });
  // brass bell
  { const B = [0.106, 1.0655, -0.812], n = unit([0.1, 0.93, 0.33]), d = Array.from({ length: 7 }, (_, i) => { const a = i / 6 * PI / 2; return [0.0125 + 0.0168 * Math.sin(a), 0.0262 * Math.cos(a) + 0.0005]; });
    turn(Y, add(B, [1, 0.33, 0.33], -0.006), [1, 0.33, 0.33], [[0, 0.0142], [0.001, 0.0158], [0.011, 0.0158], [0.012, 0.0142]], BLACK, 14, [true, true]); turn(X, B, n, [[0.008, 0.008], [0.0165, 0.0095], [0.0175, 0.022], [0.0185, 0.024]], DARK, 14, [false, false]);
    turn(X, add(B, n, 0.0068), n, [[0.0098, 0.0268], [0.0104, 0.0277], [0.0122, 0.0277], ...d], (i) => (i > 7 ? ['#8d6a2c', [M.metal, 0.05, 0]] : BRASS), 20, [false, false]); turn(Y, add(B, n, 0.0355), n, [[0, 0.0038], [0.0016, 0.0036], [0.0022, 0.0026]], STEEL, 8, [false, true]);
    pipe(X, [add(add(B, n, 0.0145), [0.022, 0, 0.012]), add(add(B, n, 0.0155), [0.029, 0, 0.02]), add(add(B, n, 0.017), [0.029, 0, 0.033])], (t) => [0.0021, 0.003 + 0.003 * t], BLACK, { n: 5, seg: 6 }); }
  return [...both, X, Y];
}

/** Housing of the display; the picture itself is `screen`, a flat rectangle with uv. Own space: x right, z towards the rider, top at y. */
export const SCREEN = [0.084, 0.056];
export function displayCase() {
  const P = new Part(0.7), S = new Part(0.5), R = (y, w, d, r) => { const o = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i < 5; i++) { const t = (a0 + i / 4) * PI / 2; o.push([sx * (w - r) + r * Math.cos(t), y, sz * (d - r) + r * Math.sin(t)]); } return o; };
  P.grid([R(-0.013, 0.036, 0.024, 0.008), R(-0.009, 0.045, 0.031, 0.009), R(0.002, 0.0495, 0.0355, 0.010), R(0.0062, 0.0495, 0.0355, 0.010), R(0.0082, 0.0478, 0.0338, 0.0088), R(0.0082, 0.0442, 0.0302, 0.0056), R(0.0072, 0.0434, 0.0294, 0.005)], (i) => (i > 3 ? ['#101113', [M.rubber, 0.3, 0]] : i === 2 ? ['#33383d', [M.metal, 0.2, 0]] : DARK), (x, y, z) => (y > 0.0075 ? (Math.hypot(x / 0.0438, z / 0.0298) < 1.02 && y < 0.0079 ? [-x, 0.004, -z] : [x * 0.2, 0.05, z * 0.2]) : [x, y < -0.006 ? -0.03 : 0, z]), { loop: true });
  P.cap(R(0.0072, 0.0434, 0.0294, 0.005), ['#05070a', [M.rubber, 0.3, 0]], [0, 1, 0]);
  for (const x of [-0.03, 0, 0.03]) block(S, [x, 0.0026, 0.0362], [0.0075, 0.0022, 0.0012], x ? ['#3d4247', [M.rubber, 0.2, 0]] : ['#8fce12', [M.rubber, 0.3, 0]]);
  return [P, S];
}
/** Wire basket on its carrier. */
export function basket() {
  const P = new Part(1.45), S = new Part(0.55), T = { y: 0.945, w: 0.185, d: 0.1375, z: -1.072, r: 0.055 }, B = { y: 0.794, w: 0.1425, d: 0.1025, z: -1.062, r: 0.04 }, mix = (t) => { const o = {}; for (const k in T) o[k] = lerp(B[k], T[k], t); return o; };
  const loop = (q, n = 5) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], c) => Array.from({ length: n + 1 }, (_, k) => { const a = (c + k / n) * PI / 2; return [sx * (q.w - q.r) + q.r * Math.cos(a), q.y, q.z + sz * (q.d - q.r) + q.r * Math.sin(a)]; }));
  const hoop = (t, r, seg, n, y = 0) => pipe(P, loop({ ...mix(t), y: mix(t).y + y }, n), r, WIRE, { line: true, closed: true, seg, side: [0, 1, 0] });
  hoop(1, 0.0056, 7, 5); hoop(0.9, 0.0024, 5, 3); hoop(0.62, 0.0021, 5, 3); hoop(0.33, 0.0021, 5, 3); hoop(0, 0.0034, 5, 3);
  const w = 0.0021, U = (a, b, c, d) => pipe(P, bent([a, b, c, d], 0.016), w, WIRE, { line: true, seg: 5, side: [0.3, 0.2, 1], caps: [false, false] });
  for (let i = 0; i < 6; i++) { const v = (i - 2.5) / 2.5, zt = T.z + v * (T.d - T.r), zb = B.z + v * (B.d - B.r * 0.75); U([T.w, T.y, zt], [B.w, B.y, zb], [-B.w, B.y, zb], [-T.w, T.y, zt]); }
  for (let i = 0; i < 9; i++) { const v = (i - 4) / 4, xt = v * (T.w - T.r), xb = v * (B.w - B.r * 0.75); U([xt, T.y, T.z + T.d], [xb, B.y + 0.004, B.z + B.d], [xb, B.y + 0.004, B.z - B.d], [xt, T.y, T.z - T.d]); }
  for (const sx of [1, -1]) for (const sz of [1, -1]) for (const a of [0.3, 0.7]) { const p = (q) => [sx * (q.w - q.r + q.r * Math.cos(a * PI / 2)), q.y, q.z + sz * (q.d - q.r + q.r * Math.sin(a * PI / 2))]; pipe(P, [p(T), p(B)], w, WIRE, { line: true, seg: 5, side: [0.3, 0, 1], caps: [false, false] }); }
  // sign plate on the front: label outside, ribbed back with two clamps towards the rider
  const c = [0, 0.868, -1.2035], p = -0.215, n = [0, -Math.sin(-p) * 1, -Math.cos(p)], up = [0, Math.cos(p), Math.sin(p)], at = (x, y, z) => add(add(add(c, [1, 0, 0], x), up, y), n, z);
  block(S, c, [0.1, 0.0425, 0.0028], ['#e9ebe8', [M.paint, 0, 0]], { pitch: p }); picture(S, at(0, 0.004, 0.0031), [-0.094, 0, 0], up.map((v) => v * 0.0303), PIC.label);
  block(S, at(0, 0, -0.0036), [0.0965, 0.039, 0.001], DARK, { pitch: p }); for (const x of [-0.062, 0, 0.062]) block(S, at(x, 0, -0.0052), [0.0018, 0.035, 0.0012], DARK, { pitch: p }); for (const x of [-0.035, 0.035]) { block(S, at(x, 0.012, -0.0085), [0.0095, 0.0055, 0.0042], BLACK, { pitch: p }); turn(S, at(x, 0.012, -0.0127), n.map((v) => -v), [[0, 0.0033], [0.0022, 0.0031], [0.0023, 0.0018], [0.0012, 0.0001]], (i) => (i > 1 ? HOLE : STEEL), 6, [false, false]); }
  // carrier: rails, struts to the axle
  const K = ['#8f9599', [M.metal, 0.1, 0]]; for (const s of [1, -1]) { pipe(P, [[s * 0.03, 0.80, -0.905], [s * 0.05, 0.789, -0.95], [s * 0.055, 0.784, -1.0], [s * 0.055, 0.784, -1.155]], 0.0062, K, { n: 6, seg: 7 }); pipe(P, [[s * 0.078, 0.346, -1.1], [s * 0.078, 0.5, -1.104], [s * 0.074, 0.72, -1.11], [s * 0.058, 0.782, -1.112]], 0.0052, K, { n: 6, seg: 6 }); }
  return [P, S];
}
