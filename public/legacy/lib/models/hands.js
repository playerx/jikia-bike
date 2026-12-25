// The rider's hands and forearms as seen from the saddle: half-finger gloves made as one soft volume, bare fingers with creases and nails, sleeve, watch and bracelet.
// Hand space: origin in the middle of the grip, grip along x, forearm coming from +z; built as the left hand (thumb side +x).
import { M, BIAS, PI, TAU, Part, lerp, clamp, smooth, add, sub, cross, dot, unit, mix3, gap, turn, block, finish, as } from './shape.js';

const V = ([y, z], x) => [x, y, z], len = (a) => Math.hypot(...a);
/** Finger bent round a bar: straight bones touching a circle of radius R. a = first contact (radians from the top, forwards), b = distance from knuckle to that point. Gives four joints in the y/z plane. */
function wrap(a, b, L, R) {
  const o = []; let T = [R * Math.cos(a), -R * Math.sin(a)], d = [-Math.sin(a), -Math.cos(a)], p = [T[0] - d[0] * b, T[1] - d[1] * b]; o.push(p);
  L.forEach((l, i) => { if (i) { const D = Math.hypot(...p), f = Math.atan2(-p[1], p[0]) + Math.acos(clamp(R / D, -1, 1)); d = [-Math.sin(f), -Math.cos(f)]; } p = [p[0] + d[0] * l, p[1] + d[1] * l]; o.push(p); }); return o;
}
const X = [0.0322, 0.0108, -0.0110, -0.0312], RAD = [0.0092, 0.0096, 0.0091, 0.0081];
const JOINTS = [
  [[0.0385, 0.0035, 0.0322], [0.0300, -0.0400, 0.0330], [0.0125, -0.0595, 0.0335], [-0.0090, -0.0640, 0.0335]].map(([y, z, x]) => [x, y, z]), // on the brake lever
  wrap(0.68, 0.027, [0.047, 0.029, 0.023], 0.0278).map((p, i) => V(p, X[1] - i * 0.0004)), wrap(0.70, 0.025, [0.044, 0.028, 0.022], 0.0272).map((p, i) => V(p, X[2] + i * 0.0006)), wrap(0.74, 0.021, [0.036, 0.021, 0.019], 0.0262).map((p, i) => V(p, X[3] + i * 0.0014)),
];
const THUMB = [[0.021, 0.0245, 0.066], [0.0445, 0.0195, 0.0325], [0.0500, -0.0100, 0.0262], [0.0445, -0.0310, 0.0100]];
/** Pivot of the index finger (knuckle) and of the lever, in hand space, for pulling the brake. */
export const BRAKE = { knuckle: JOINTS[0][0], wrist: [0, 0.03, 0.082] };

// ---------------------------------------------------------------- fingers
/** Centre line with rounded joints: f(s) => { p, t (along), n (back of the finger), k (joint nearness) } */
function spine(J, side) {
  const seg = [], L = [0]; for (let i = 0; i < J.length - 1; i++) L.push(L[i] + len(sub(J[i + 1], J[i]))); const dir = J.slice(1).map((q, i) => unit(sub(q, J[i])));
  return { L, at(s) { let i = 0; while (i < dir.length - 1 && s > L[i + 1]) i++; const base = add(J[i], dir[i], s - L[i]); let p = base, t = dir[i]; for (let j = 1; j < J.length - 1; j++) { const w = 0.0085, q = (s - L[j]) / w; if (Math.abs(q) < 1) { const u = (q + 1) / 2, a = add(J[j], dir[j - 1], -w), b = add(J[j], dir[j], w); p = [0, 1, 2].map((k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * J[j][k] + u * u * b[k]); t = unit(mix3(dir[j - 1], dir[j], u)); } } const n = unit(cross(side, t)); return { p, t, n: n, x: unit(cross(t, n)) }; } };
}
const SKIN = [0.60, 0.375, 0.265], tone = (k) => { const c = SKIN; return new Tone(c[0] * k[0], c[1] * k[1], c[2] * k[2]); };
import { Color as Tone } from 'three';
/** Bare part of a finger from s0 to the tip. bent = how far the back of the joints is stretched. */
function finger(P, J, r, s0, { seg = 11, fine = 1, thumb = false } = {}) {
  const { L, at } = spine(J, [1, 0, 0]), end = L[3], tipL = r * 0.95, back = J === THUMB ? -1 : 1, rows = [];
  for (let k = 0; k <= 2; k++) rows.push(lerp(s0, L[2 - (thumb ? 0 : 1)] - 0.0062, k / 2)); const j1 = thumb ? 2 : 1;
  const joint = (s, n, e) => { for (let k = 0; k <= n; k++) rows.push(s + lerp(-e, e, k / n)); };
  if (!thumb) { joint(L[1], fine ? 6 : 3, 0.0054); if (fine) rows.push((L[1] + L[2]) / 2); joint(L[2], fine ? 4 : 2, 0.0042); } else joint(L[2], 5, 0.005);
  rows.push(lerp(L[2] + 0.005, end - tipL, 0.6)); for (const f of fine ? [0, 0.45, 0.75, 0.93, 1] : [0, 0.6, 1]) rows.push(end - tipL + tipL * f);
  const S = [...new Set(rows)].sort((a, b) => a - b).filter((s, i, l) => !i || s - l[i - 1] > 2e-4), jn = thumb ? [L[2]] : [L[1], L[2]];
  const rad = (s) => { let q = r * (1 - 0.13 * smooth(L[1], end, s)); for (const j of jn) q *= 1 + 0.075 * Math.exp(-(((s - j) / 0.0062) ** 2)) - 0.045 * Math.exp(-(((s - j - 0.012) / 0.005) ** 2)); if (s > end - tipL) q *= Math.sqrt(Math.max(0.0004, 1 - ((s - end + tipL) / tipL) ** 2 * 0.985)); return q; };
  const pt = (s, w, off = 0) => { const { p, n, x } = at(Math.min(s, end)), c = Math.cos(w), u = Math.sin(w) * back, q = rad(s) + off; let crease = 0; for (const j of jn) { const d = (s - j) / 0.0013; if (Math.abs(d) < 5 && u > 0) crease += (0.00042 * Math.cos(d * PI) - 0.0002) * u ** 0.6 * (1 - (d / 5) ** 2); if (u < 0) crease -= 0.0011 * Math.exp(-(((s - j) / 0.0016) ** 2)) * -u; } const pad = u < 0 ? 0.0011 * -u * Math.sin(PI * clamp((s - L[2]) / (end - L[2]), 0, 1)) : 0; return add(add(p, x, (q + off * 0) * c * 1.02), n, (q * (u > 0 ? 0.93 : 0.97) + crease + pad) * u * back); };
  const col = (s, w) => { const u = Math.sin(w) * back; let k = [1, 1, 1]; const kn = Math.max(...jn.map((j) => Math.exp(-(((s - j) / 0.0055) ** 2)))); if (u > 0) { k = [1.0 - 0.02 * kn, 0.98 - 0.2 * kn * u, 0.97 - 0.24 * kn * u]; for (const j of jn) { const d = (s - j) / 0.0013; if (Math.abs(d) < 5) { const c = (0.5 - 0.5 * Math.cos(d * PI)) * (1 - (d / 5) ** 2) * u; k = k.map((v) => v * (1 - 0.26 * c)); } } } else k = [1.08, 1.0 + 0.08 * -u, 1.0 + 0.08 * -u]; const t = smooth(end - 0.012, end, s); return tone([k[0] * (1 + 0.05 * t), k[1] * (1 - 0.1 * t), k[2] * (1 - 0.1 * t)]); };
  const W = Array.from({ length: seg }, (_, k) => (k + 0.5) / seg * TAU), R = S.map((s) => W.map((w) => pt(s, w))), sk = [M.skin, 0, 0], out = (x, y, z) => { let b = null, m = 1e9; for (let i = 0; i < 12; i++) { const q = at(lerp(s0, end - r * 0.7, i / 11)).p, d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < m) { m = d; b = q; } } return sub([x, y, z], b); };
  P.grid(R, ['#fff', sk], out, { loop: true, vc: (i, j) => col(S[i], W[j]) }); P.cap(R[R.length - 1], [tone([1.05, 0.9, 0.9]), sk], at(end).t);
  // nail: lies on the last bone's back, a little proud at its edges, with a pale rim
  if (fine) { const a = lerp(L[2], end, 0.4), b = end - 0.0006, nr = 4, nw = 4, up = back > 0 ? PI / 2 : -PI / 2, N = Array.from({ length: nr + 1 }, (_, i) => { const u = i / nr, s = lerp(a, b, u), hw = (0.94 - 0.22 * (2 * u - 1) ** 6 - (u < 0.1 ? 0.3 : 0)); return Array.from({ length: nw + 1 }, (_, j) => { const v = (j / nw) * 2 - 1, q = at(Math.min(s, end)), ry = r * 0.86 * 0.93; return add(add(q.p, q.x, r * 0.86 * hw * 0.86 * v), q.n, (Math.sqrt(Math.max(0, 1 - (v * 0.72) ** 2)) * ry + (i === 0 ? -0.0004 : 0.0007)) * back * back); }); });
    const dn = (i, j) => sub(N[i][j], [0, 0, 0]); P.grid(N, (i) => [i >= nr - 1 ? '#e3d3c6' : i === 0 ? '#cfa090' : '#c48d7c', [M.plastic, -0.28, 0]], (x, y, z) => { const q = at((a + b) / 2); return q.n; }); const rim = [...N.map((q) => q[0]), ...N[nr].slice(1, nw), ...N.map((q) => q[nw]).reverse()], q = at((a + b) / 2); P.grid([rim, rim.map((v) => add(v, q.n, -0.0013))], ['#a8715c', sk], (x, y, z) => sub([x, y, z], q.p)); }
}

// ---------------------------------------------------------------- glove: a distance field turned into a mesh
const cap = (p, a, b, r0, r1 = r0) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1); return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t, p[2] - a[2] - ab[2] * t) - lerp(r0, r1, t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const HEM = [0.66, 0.66, 0.66, 0.68], G = 0.0015;
const W0 = [[0.0175, 0.0325, 0.074], [0.0062, 0.0345, 0.076], [-0.0058, 0.034, 0.076], [-0.0168, 0.0315, 0.074]];
const cutAt = (J, f) => { const d = unit(sub(J[1], J[0])), o = mix3(J[0], J[1], f); return { o, d }; };
const HC = JOINTS.map((J, i) => cutAt(J, HEM[i])), TC = cutAt([THUMB[1], THUMB[2]], 0.5);
const fingerD = (p, i) => { const J = JOINTS[i], c = HC[i]; return Math.max(cap(p, J[0], J[1], RAD[i] + G + 0.0012, RAD[i] + G), dot(sub(p, c.o), c.d)); };
function gloveField(p, withIndex = true) {
  let d = 1; for (let i = 0; i < 4; i++) d = smin(d, cap(p, W0[i], JOINTS[i][0], 0.0132, 0.0122 - (i === 3 ? 0.0012 : 0)), 0.013);
  d = smin(d, cap(p, [0.012, 0.0225, 0.068], [0.029, 0.0245, 0.026], 0.0135, 0.0125), 0.012); d = smin(d, cap(p, [-0.016, 0.0215, 0.068], [-0.0295, 0.0235, 0.02], 0.0125, 0.0115), 0.012);
  d = smin(d, cap(p, THUMB[0], THUMB[1], 0.0165, 0.0133), 0.014); const web = cap(p, [0.036, 0.029, 0.012], [0.0425, 0.0205, 0.034], 0.0062, 0.0072); d = smin(d, web, 0.014);
  // knuckle pads
  for (let i = 0; i < 4; i++) { const k = JOINTS[i][0]; d = smin(d, Math.hypot(p[0] - k[0], (p[1] - k[1] - 0.0052), p[2] - k[2] - 0.001) - (0.0086 - (i === 3 ? 0.001 : 0)), 0.005); }
  { const q = [p[0] / 1.42, p[1] - lerp(0.0295, 0.0312, clamp((p[2] - 0.07) / 0.04, 0, 1)), 0]; d = smin(d, Math.max((Math.hypot(q[0], q[1]) - 0.0212) * 1.08, 0.058 - p[2], p[2] - 0.1085), 0.012); d = Math.max(d, p[2] - 0.1085); }
  const t = Math.max(cap(p, THUMB[1], THUMB[2], 0.0128, 0.0116), dot(sub(p, TC.o), TC.d)); d = smin(d, t, 0.006);
  let f = 1; for (let i = withIndex ? 0 : 1; i < 4; i++) f = smin(f, fingerD(p, i), 0.0016); d = smin(d, f, 0.0065);
  return Math.max(d, 0.0172 - Math.hypot(p[1], p[2]));
}
function mesh(F, lo, hi, h, P, color, mat) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), I = (i, j, k) => i + n[0] * (j + n[1] * k), D = new Float32Array(n[0] * n[1] * n[2]); for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[I(i, j, k)] = F([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  const grad = (p, e = 0.0011) => [0, 1, 2].map((a) => { const q = p.slice(), r = p.slice(); q[a] += e; r[a] -= e; return (F(q) - F(r)) / (2 * e); }), vert = new Map(), nrm = new Map();
  const corner = (i, j, k) => { const id = I(i, j, k); if (vert.has(id)) return id; let s = [0, 0, 0], c = 0; for (const [a, b] of EDGE) { const p = [i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2)], q = [i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2)], u = D[I(...p)], v = D[I(...q)]; if ((u < 0) === (v < 0)) continue; const t = u / (u - v); for (let e = 0; e < 3; e++) s[e] += p[e] + (q[e] - p[e]) * t; c++; } let v = s.map((x, e) => lo[e] + x / c * h); for (let r = 0; r < 2; r++) { const g = grad(v), l = dot(g, g) || 1, d = F(v); v = add(v, g, -clamp(d / l, -h, h)); } vert.set(id, v); nrm.set(id, unit(grad(v))); return id; };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = D[I(i, j, k)] < 0; for (const [di, dj, dk, q] of [[1, 0, 0, [[0, -1, -1], [0, 0, -1], [0, 0, 0], [0, -1, 0]]], [0, 1, 0, [[-1, 0, -1], [0, 0, -1], [0, 0, 0], [-1, 0, 0]]], [0, 0, 1, [[-1, -1, 0], [0, -1, 0], [0, 0, 0], [-1, 0, 0]]]]) { if (a === (D[I(i + di, j + dj, k + dk)] < 0)) continue; const c = q.map(([x, y, z]) => corner(i + x, j + y, k + z)), v = c.map((id) => vert.get(id)), ns = c.map((id) => nrm.get(id)), m = [0, 1, 2].map((e) => (v[0][e] + v[1][e] + v[2][e] + v[3][e]) / 4); if (m[1] ** 2 + m[2] ** 2 < 0.0179 ** 2) continue; P.quad(...v, color(m, ns[0]), mat(m, ns[0]), a ? [di, dj, dk] : [-di, -dj, -dk], ns); } }
}
const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

const FAB = '#36393e', FAB2 = '#44484e', DARK = '#17181a', THREAD = '#8b9096';
/** Move a point onto the glove; gives [point, outward normal]. */
function onto(F, p) { for (let i = 0; i < 5; i++) { const e = 0.0008, g = [0, 1, 2].map((a) => { const q = p.slice(), r = p.slice(); q[a] += e; r[a] -= e; return (F(q) - F(r)) / (2 * e); }), l = dot(g, g) || 1; p = add(p, g, -clamp(F(p) / l, -0.006, 0.006)); if (i === 4) return [p, unit(g)]; } }
function sew(P, F, pts, { step = 0.0072, thread = true, w = 0.0011, b = 0.0011, edge = FAB } = {}) {
  const line = []; for (let i = 0; i < pts.length - 1; i++) { const l = len(sub(pts[i + 1], pts[i])), n = Math.max(1, Math.round(l / step)); for (let k = 0; k < n; k++) line.push(mix3(pts[i], pts[i + 1], k / n)); } line.push(pts[pts.length - 1]); const on = line.map((p) => onto(F, p)).map(([p, n]) => [add(p, n, -0.0008), n]);
  gap(P, on, { w, b, edge: [edge, [M.cloth + BIAS, 1, 0]], dark: '#0a0b0c' });
  if (thread) for (let i = 0; i < on.length - 1; i++) { const [p, n] = on[i], [q] = on[i + 1], s = unit(cross(n, sub(q, p))); for (const d of [-0.0026, 0.0026]) { const a = add(add(mix3(p, q, 0.12), s, d), n, 0.0011), c = add(add(mix3(p, q, 0.72), s, d), n, 0.0011); P.quad(add(a, s, 0.00032), add(c, s, 0.00032), add(c, s, -0.00032), add(a, s, -0.00032), THREAD, [M.cloth + BIAS, 0, 0], n, [n, n, n, n]); } }
}
/** Ring round a finger at the glove's edge. */
function hem(P, c, r, color, side = [1, 0, 0], t = 0.0011) { const u = side, v = unit(cross(c.d, u)), N = 14, R = [[-0.0042, 0.0001], [-0.0038, 0.0009], [-0.0004, 0.001], [0.0004, 0.0002], [0.0001, -0.0016]].map(([h, o]) => Array.from({ length: N }, (_, k) => { const a = k / N * TAU; return add(add(add(c.o, c.d, h), u, (r + o + t * 0.2) * Math.cos(a)), v, (r + o + t * 0.2) * Math.sin(a)); })); P.grid(R, (i) => [i === 1 ? color : DARK, [M.cloth, 1, 0]], (x, y, z) => { const q = sub([x, y, z], c.o), h = dot(q, c.d), e = unit(add(q, c.d, -h)); return h > 0.0003 ? add(c.d, e, 0.2) : e; }, { loop: true }); }

let store = null;
function build() {
  const g = new Part(1.2), idx = new Part(1.2), F = (p) => gloveField(p, false), FI = (p) => fingerD(p, 0);
  const zone = (m, n) => { const top = n[1] > 0.25, z = m[2]; if (z > 0.0865) return [FAB, [M.cloth, 0, 0]]; if (top && z > 0.0215 && Math.abs(m[0] - 0.001) < lerp(0.0335, 0.0215, clamp((z - 0.02) / 0.06, 0, 1))) return ['#2c2f34', [M.cloth, 2, 0]]; if (top && z > -0.012) return [FAB2, [M.cloth, 1, 0]]; return [FAB, [M.cloth, 1, 0]]; };
  mesh(F, [-0.0465, -0.026, -0.042], [0.0665, 0.0605, 0.113], 0.0058, g, (m, n) => zone(m, n)[0], (m, n) => zone(m, n)[1]);
  mesh(FI, [0.018, 0.012, -0.034], [0.048, 0.056, 0.02], 0.0053, idx, () => FAB, () => [M.cloth, 1, 0]);
  const s = new Part(0.6), y = 0.05; // seams: panel on the back of the hand, side seams of the fingers
  sew(s, F, [[-0.0215, y, 0.0825], [-0.0285, y, 0.05], [-0.0325, y, 0.0215], [-0.018, y + 0.004, 0.0195], [0.001, y + 0.006, 0.0185], [0.018, y + 0.004, 0.0195], [0.0345, y, 0.0215], [0.0285, y, 0.05], [0.0215, y, 0.0825]]);
  for (const x of [-0.021, 0.0, 0.0215]) sew(s, F, [[x, y, 0.016], [x * 0.98, y, 0.004]], { thread: false });
  sew(s, F, [[0.030, 0.045, 0.069], [0.0455, 0.034, 0.045], [0.0545, 0.026, 0.0315], [0.0595, 0.008, 0.029]], { step: 0.0075 });
  // three stretch ribs behind the knuckles
  for (const z of [0.0262, 0.0305, 0.0348]) for (const x of [-0.0205, -0.0005, 0.0195]) { const r = Array.from({ length: 5 }, (_, i) => { const q = onto(F, [x + lerp(-0.0072, 0.0072, i / 4), y, z]), e = Math.sin(PI * i / 4) ** 0.5; return [[-0.0014, 0], [-0.0007, 0.001 * e], [0.0007, 0.001 * e], [0.0014, 0]].map(([d, o]) => add(add(q[0], [0, 0, 1], d), q[1], o)); }); s.grid(r, [DARK, [M.rubber, 0.4, 0]], [0, 1, 0]); }
  HC.forEach((c, i) => hem(i ? s : idx, c, RAD[i] + G, i === 1 ? '#7fae1c' : '#3a3d42')); hem(s, TC, 0.0121, '#3a3d42');
  // wrist strap with its tab, and the cuff's edge
  const band = (z0, z1, o, color, m, a0 = 0, a1 = TAU, n = 26) => { const rw = [[z0, -0.001], [z0 + 0.0008, o], [z1 - 0.0008, o], [z1, -0.001]].map(([z, q]) => Array.from({ length: n + 1 }, (_, k) => { const a = lerp(a0, a1, k / n), e = onto(F, [Math.cos(a) * 0.034, 0.0305 + Math.sin(a) * 0.026, z]); return add(e[0], [e[1][0], e[1][1], 0], q); })); s.grid(rw, [color, m], (x, yy, z) => [x, yy - 0.0305, (z - (z0 + z1) / 2) * 0.4]); };
  band(0.0855, 0.1035, 0.0016, '#2d3035', [M.cloth, 0, 0]); band(0.0872, 0.1018, 0.0034, '#3b3f45', [M.cloth, 1, 0], 0.55, 2.35, 12); band(0.0872, 0.1018, 0.0035, '#15171a', [M.rubber, 0.35, 0], 2.18, 2.42, 3); band(0.0935, 0.0957, 0.0041, '#93d50f', [M.rubber, 0.4, 0], 2.2, 2.4, 2); band(0.1062, 0.1096, 0.0014, DARK, [M.cloth, 0, 0]);
  for (const [z, a0, a1] of [[0.0886, 0.62, 2.12], [0.1004, 0.62, 2.12]]) for (let i = 0; i < 16; i++) { const f = (u) => { const a = lerp(a0, a1, (i + u) / 16), e = onto(F, [Math.cos(a) * 0.034, 0.0305 + Math.sin(a) * 0.026, z]), n = unit([e[1][0], e[1][1], 0]); return [add(e[0], n, 0.0037), n]; }, [p, n] = f(0.15), [q] = f(0.75); s.quad(add(p, [0, 0, 1], 0.0003), add(q, [0, 0, 1], 0.0003), add(q, [0, 0, 1], -0.0003), add(p, [0, 0, 1], -0.0003), THREAD, [M.cloth + BIAS, 0, 0], n, [n, n, n, n]); }
  const f = new Part(1.0), fi = new Part(1.0); JOINTS.forEach((J, i) => { const l = len(sub(J[1], J[0])); finger(i ? f : fi, J, RAD[i], l * HEM[i] - 0.003, { fine: i < 2 ? 1 : 0, seg: i < 2 ? 10 : 8 }); });
  finger(f, THUMB, 0.0105, len(sub(THUMB[1], THUMB[0])) + len(sub(THUMB[2], THUMB[1])) * 0.5 - 0.003, { thumb: true, seg: 10 });
  return { hand: [g, s, f], index: [idx, fi] };
}

// ---------------------------------------------------------------- forearm: elbow at the origin, hand along -y, back of the arm towards -z
const CLOTH = '#50688a', CLOTH2 = '#3f5472', WR = 0.27;
function arm(left) {
  const P = new Part(1.3), n = 18, ring = (d, a, b, dz, f) => Array.from({ length: n }, (_, k) => { const w = k / n * TAU, q = f ? f(w) : 0; return [(a + q) * Math.cos(w), -d, (b + q) * Math.sin(w) + dz]; }), out = (x, y, z) => [x, 0, z];
  // sleeve, pushed up a little: soft folds that run askew round the arm
  const A = [[-0.046, 0.0003, 0.0003], [-0.036, 0.03, 0.028], [-0.012, 0.0475, 0.044], [0.02, 0.051, 0.047], [0.05, 0.05, 0.046], [0.075, 0.048, 0.044]]; for (let i = 0; i <= 13; i++) A.push([lerp(0.09, 0.192, i / 13), lerp(0.0475, 0.0415, i / 13), lerp(0.0435, 0.0335, i / 13)]);
  const fold = (d) => (w) => { const k = smooth(0.0, 0.09, d) * (0.6 + 0.4 * smooth(0.12, 0.19, d)), a = Math.sin(d * 330 + 1.7 * Math.sin(w * 1 + 0.6) + 0.8 * Math.sin(w * 3 + d * 40)), b = Math.sin(d * 190 - w * 2 + 2.1); return k * (0.0021 * (Math.abs(a) ** 0.7 * Math.sign(a)) + 0.0014 * b); };
  const rows = A.map(([d, a, b]) => ring(d, a, b, 0, fold(d))), hem = [[0.1935, 0.0428, 0.0348], [0.196, 0.0436, 0.0356], [0.2065, 0.0428, 0.0348], [0.2085, 0.0418, 0.0338], [0.2075, 0.0395, 0.0315], [0.198, 0.036, 0.029]].map(([d, a, b], i) => ring(d, a, b, 0, (w) => 0.0008 * Math.sin(w * 2 + 1)));
  P.grid([...rows, ...hem], (i) => [i >= rows.length - 1 ? CLOTH2 : CLOTH, [M.cloth, 0, i > rows.length + 3 ? 0.6 : 0]], (x, y, z) => (y < -0.2065 && y > -0.2085 && Math.hypot(x / 0.04, z / 0.033) < 1.02 ? [0, -1, 0] : y < -0.197 && Math.hypot(x / 0.0405, z / 0.0325) < 0.985 ? [-x, 0, -z] : out(x, y, z)), { loop: true, vc: (i, k) => { const base = i >= rows.length ? [0.052, 0.09, 0.165] : [0.078, 0.137, 0.25], q = i < rows.length ? fold(A[i][0])(k / n * TAU) / 0.003 : 0; const v = 1 + 0.3 * clamp(q, -1, 1); return new Tone(...base.map((c) => c * v)); } });
  for (const d of [0.1965, 0.2052]) for (let k = 0; k < 30; k++) { const q = (u) => { const w = (k + u) / 30 * TAU; return [[0.0441 * Math.cos(w), -d, 0.0361 * Math.sin(w)], [Math.cos(w), 0, Math.sin(w)]]; }, [a, m] = q(0.1), [b] = q(0.65); P.quad(add(a, [0, 1, 0], 0.0004), add(b, [0, 1, 0], 0.0004), add(b, [0, 1, 0], -0.0004), add(a, [0, 1, 0], -0.0004), '#8ea3c0', [M.cloth + BIAS, 0, 0], m, [m, m, m, m]); }
  // skin between sleeve and glove: flatter towards the wrist, tendons and the wrist bone
  const sk = [[0.19, 0.0355, 0.0285], [0.205, 0.0345, 0.0272], [0.218, 0.0332, 0.0258], [0.23, 0.032, 0.0245], [0.24, 0.0306, 0.0229], [0.249, 0.0278, 0.0203], [0.262, 0.0245, 0.0175], [0.282, 0.021, 0.015]], u = left ? -1 : 1;
  P.grid(sk.map(([d, a, b]) => ring(d, a, b, 0, (w) => { const c = Math.cos(w), s = Math.sin(w); return 0.0026 * Math.exp(-(((d - 0.253) / 0.011) ** 2) - (((c * u - 0.72) / 0.28) ** 2)) * (s < 0.1 ? 1 : 0.2) + (s < 0 ? 0.0007 * Math.cos(c * 17) * smooth(0.22, 0.27, d) : 0); })), ['#fff', [M.skin, 0, 0]], out, { loop: true, vc: (i, k) => { const s = Math.sin(k / n * TAU); return tone(s > 0.2 ? [1.12, 1.08, 1.06] : [0.98 + 0.03 * Math.sin(i * 2 + k), 0.94, 0.9]); } });
  // hairs would be too fine; a watch on the left, a woven band on the right
  const at = (d) => { const i = clamp(sk.findIndex((q) => q[0] > d) - 1, 0, 6), t = (d - sk[i][0]) / (sk[i + 1][0] - sk[i][0]); return [lerp(sk[i][1], sk[i + 1][1], t), lerp(sk[i][2], sk[i + 1][2], t)]; }, band = (d0, d1, o, k, skip) => { const rw = [[d0, -0.0006], [d0 + 0.001, o], [d1 - 0.001, o], [d1, -0.0006]].map(([d, q]) => { const [a, b] = at(clamp(d, 0.191, 0.28)); return ring(d, a + q, b + q, 0); }); P.grid(rw, (i, j) => (skip?.(j) ? null : k), out, { loop: true }); };
  if (left) {
    const d = 0.231, [, b] = at(d), z = -b - 0.0012, D = [0, 0, -1]; band(d - 0.0095, d + 0.0095, 0.0022, ['#3a2519', [M.cloth, 1, 0]]); for (const e of [-0.0068, 0.0068]) band(d + e - 0.0005, d + e + 0.0005, 0.0026, ['#a98b63', [M.cloth, 0, 0]]);
    const w = new Part(0.5), o = [0, -d, z]; turn(w, o, D, [[-0.001, 0.0165], [0.0015, 0.0188], [0.006, 0.0192], [0.0074, 0.018], [0.0078, 0.0166]], ['#b9bec2', [M.metal, -0.06, 0]], 26, [false, false]); turn(w, o, D, [[0.0078, 0.0166], [0.0066, 0.0158]], ['#1b1d20', [M.metal, 0.1, 0]], 26, [false, false]); turn(w, o, D, [[0.0066, 0.0158], [0.0066, 0.001]], ['#10233c', [M.plastic, -0.25, 0]], 26, [false, true]);
    const bar = (a, r0, r1, h, c, up = 0.0069) => { const c0 = Math.cos(a), s0 = Math.sin(a), q = (r, t) => [r * c0 - t * s0, -d + r * s0 + t * c0, z - up]; w.quad(q(r0, -h), q(r1, -h), q(r1, h), q(r0, h), c, [M.metal, 0, 0], D); }; for (let i = 0; i < 12; i++) bar(i / 12 * TAU, i % 3 ? 0.0122 : 0.0112, 0.0142, i % 3 ? 0.0004 : 0.0007, '#e8ecef'); bar(2.35, -0.002, 0.0085, 0.0008, '#e8ecef', 0.0071); bar(0.55, -0.002, 0.0125, 0.0006, '#e8ecef', 0.0073); bar(4.4, -0.004, 0.013, 0.00025, '#ff6a2a', 0.0074);
    turn(w, [0.0186, -d, z - 0.0036], [1, 0, 0], [[0, 0.0022], [0.003, 0.0024], [0.0035, 0.0018]], ['#b9bec2', [M.metal, 0, 0]], 8); for (const [x, y] of [[-0.0085, 1], [0.0085, 1], [-0.0085, -1], [0.0085, -1]]) block(w, [x, -d + y * 0.0195, z - 0.0018], [0.0018, 0.005, 0.0022], ['#b9bec2', [M.metal, 0, 0]], { pitch: -y * 0.45 });
    turn(w, o, D, [[0.0079, 0.0165], [0.0088, 0.012], [0.0091, 0.001]], ['#0b1012', [M.glass, 0.05, 0]], 20); return [P, w];
  }
  band(0.2265, 0.2305, 0.0019, ['#a3402c', [M.cloth, 0, 0]]); band(0.2325, 0.236, 0.0021, ['#d8c9a4', [M.cloth, 0, 0]]);
  const w = new Part(1.2); { const d = 0.2415, [a, b] = at(d), N = 24; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * TAU, c = [(a + 0.0021) * Math.cos(t), -d, (b + 0.0021) * Math.sin(t)], r = 0.0029; if (Math.sin(t) > 0.35) continue; const o = [[0, 1, 0], [0, -1, 0]], e = [0, 1, 2, 3].map((k) => [Math.cos(k * PI / 2) * r, 0, Math.sin(k * PI / 2) * r]); for (let k = 0; k < 4; k++) for (const s of [1, -1]) w.tri(add(c, e[k]), add(c, e[(k + 1) % 4]), add(c, [0, s * r, 0]), i % 5 === 2 ? '#c9a24a' : '#1d2b33', [i % 5 === 2 ? M.metal : M.plastic, -0.15, 0], (x, y, z) => sub([x, y, z], c)); } }
  return [P, w];
}
/** Geometry for the rider's eyes: hands without the brake finger, the brake finger (origin at its knuckle), forearms. */
export function closeArms() {
  store ??= build(); const mir = (l) => l.map((p) => p.mirrored()), K = BRAKE.knuckle, fin = (l, k) => finish(l).translate(-k * K[0], -K[1], -K[2]);
  return { handL: finish(store.hand), handR: finish(mir(store.hand)), indexL: fin(store.index, 1), indexR: fin(mir(store.index), -1), lowerL: finish(arm(true)), lowerR: finish(arm(false).map((p) => p)) };
}
/** One hand on a piece of grip, for looking at. */
export function handDemo() { const g = new Part(1); turn(g, [-0.075, 0, 0], [1, 0, 0], [[0, 0.017], [0.15, 0.017]], ['#202124', [M.rubber, 0, 0]], 20, [true, true]); store ??= build(); return finish([...store.hand, ...store.index, g]).translate(0, 0.05, 0); }
export function armDemo(left = true) { const g = finish(arm(left)); return g.translate(0, 0.3, 0); }
