// Tools for detailed models (cars, trams, tuk-tuk, bike, hands): surfaces from functions, panel gaps, and the surface kind of every vertex (aMat, read by src/render/vehiclemat.js).
import * as THREE from 'three';

/** Surface kinds and flags for aMat.x */
export const M = { paint: 0, glass: 1, metal: 2, rubber: 3, plastic: 4, light: 5, cloth: 6, skin: 7, wood: 8, pic: 9 }, SPIN = 16, BIAS = 32, TAXI = 64, DRIVE = 128, PLATE = 256;
export const PI = Math.PI, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cols = new Map(), C = (c) => (c instanceof THREE.Color ? c : cols.get(c) ?? (cols.set(c, new THREE.Color(c)), cols.get(c)));
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Smooth curve through [[x, y], ...] that never overshoots. */
export function curve(p) {
  const n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (x) => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1]; };
}
/** Give a finished geometry one surface kind. */
export function as(g, kind, a = 0, b = 0) { if (Array.isArray(g)) return g.flat(Infinity).map((q) => as(q, kind, a, b)); const n = g.attributes.position.count, m = new Float32Array(n * 3); for (let i = 0; i < n; i++) { m[i * 3] = kind; m[i * 3 + 1] = a; m[i * 3 + 2] = b; } g.setAttribute('aMat', new THREE.BufferAttribute(m, 3)); return g; }
/** Give kinds by colour: rules = [['#colour' | [colours], kind, a, b], ...], everything else gets rest = [kind, a, b]. */
export function asBy(g, rules, rest = [M.plastic, 0, 0]) {
  if (Array.isArray(g)) return g.flat(Infinity).map((q) => asBy(q, rules, rest)); const key = (r, k, b) => Math.round(r * 4095) * 16777216 + Math.round(k * 4095) * 4096 + Math.round(b * 4095), t = new Map(); for (const [c, ...v] of rules) for (const q of [c].flat()) { const o = C(q); t.set(key(o.r, o.g, o.b), v); }
  const c = g.attributes.color.array, n = c.length / 3, m = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = t.get(key(c[i * 3], c[i * 3 + 1], c[i * 3 + 2])) ?? rest; m[i * 3] = v[0]; m[i * 3 + 1] = v[1] ?? 0; m[i * 3 + 2] = v[2] ?? 0; } g.setAttribute('aMat', new THREE.BufferAttribute(m, 3)); return g;
}
/** Smooth normals over shared positions, keeping edges sharper than `angle` hard. Works on flat triangle lists. */
export function smoothNormals(p, angle) {
  const nt = p.length / 9, fn = new Float32Array(nt * 3), un = new Float32Array(nt * 3), at = new Map(), ids = new Array(nt * 3), n = new Float32Array(p.length), c = Math.cos(angle);
  for (let t = 0; t < nt; t++) { const o = t * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1, q = t * 3; fn[q] = x; fn[q + 1] = y; fn[q + 2] = z; un[q] = x / l; un[q + 1] = y / l; un[q + 2] = z / l;
    for (let k = 0; k < 3; k++) { const i = o + k * 3, s = (Math.round(p[i] * 8e3) + 131072) + (Math.round(p[i + 1] * 8e3) + 131072) * 262144 + (Math.round(p[i + 2] * 8e3) + 65536) * 68719476736; let a = at.get(s); if (!a) at.set(s, a = []); a.push(t); ids[q + k] = a; } }
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { let x = 0, y = 0, z = 0; const u = t * 3; for (const f of ids[u + k]) { const q = f * 3; if (un[q] * un[u] + un[q + 1] * un[u + 1] + un[q + 2] * un[u + 2] >= c) { x += fn[q]; y += fn[q + 1]; z += fn[q + 2]; } } const l = Math.hypot(x, y, z), o = t * 9 + k * 3; if (l > 0) { n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l; } else { n[o] = un[u]; n[o + 1] = un[u + 1]; n[o + 2] = un[u + 2]; } }
  return n;
}
/** Collects triangles that belong to one smooth surface. */
export class Part {
  constructor(crease = 0.6) { this.crease = crease; this.p = []; this.c = []; this.m = []; this.fixed = new Map(); }
  /** away: direction [x,y,z] or function of the triangle's middle that gives the outside. m = [kind, a, b] or three such. ns = three normals, if known. */
  tri(a, b, c, color, m, away, ns) {
    const x = cross(sub(b, a), sub(c, a)); if (Math.hypot(...x) < 1e-9) return; let w = away; if (typeof w === 'function') w = w((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3);
    let ms = Array.isArray(m[0]) ? m : [m, m, m], ks = Array.isArray(color) ? color : [color, color, color]; if (w && dot(x, w) < 0) { [b, c] = [c, b]; ms = [ms[0], ms[2], ms[1]]; ks = [ks[0], ks[2], ks[1]]; if (ns) ns = [ns[0], ns[2], ns[1]]; }
    if (ns) this.fixed.set(this.p.length, ns); this.p.push(...a, ...b, ...c); for (const q of ks) { const k = C(q); this.c.push(k.r, k.g, k.b); } for (const q of ms) this.m.push(q[0], q[1] ?? 0, q[2] ?? 0);
  }
  /** color and m: one for all, or a list of four (one per corner). */
  quad(a, b, c, d, color, m, away, ns) { if (Array.isArray(color)) { const k = color, m4 = Array.isArray(m[0]) ? m : [m, m, m, m], n4 = ns ?? null; if (dot(sub(a, c), sub(a, c)) <= dot(sub(b, d), sub(b, d)) * 1.0001) { this.tri(a, b, c, [k[0], k[1], k[2]], [m4[0], m4[1], m4[2]], away, n4 && [n4[0], n4[1], n4[2]]); this.tri(a, c, d, [k[0], k[2], k[3]], [m4[0], m4[2], m4[3]], away, n4 && [n4[0], n4[2], n4[3]]); } else { this.tri(a, b, d, [k[0], k[1], k[3]], [m4[0], m4[1], m4[3]], away, n4 && [n4[0], n4[1], n4[3]]); this.tri(b, c, d, [k[1], k[2], k[3]], [m4[1], m4[2], m4[3]], away, n4 && [n4[1], n4[2], n4[3]]); } return; } const M_ = Array.isArray(m[0]) ? m : null; if (dot(sub(a, c), sub(a, c)) <= dot(sub(b, d), sub(b, d)) * 1.0001) { this.tri(a, b, c, color, M_ ? [M_[0], M_[1], M_[2]] : m, away, ns && [ns[0], ns[1], ns[2]]); this.tri(a, c, d, color, M_ ? [M_[0], M_[2], M_[3]] : m, away, ns && [ns[0], ns[2], ns[3]]); } else { this.tri(a, b, d, color, M_ ? [M_[0], M_[1], M_[3]] : m, away, ns && [ns[0], ns[1], ns[3]]); this.tri(b, c, d, color, M_ ? [M_[1], M_[2], M_[3]] : m, away, ns && [ns[1], ns[2], ns[3]]); } }
  /** Surface over rows of points; f(i, j) => [colour, [kind, a, b]] or null for a hole. */
  grid(rows, f, away, { loop = false, vc } = {}) { const N = rows[0].length; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (loop ? N : N - 1); j++) { const k = typeof f === 'function' ? f(i, j) : f; if (!k) continue; const q = (j + 1) % N; this.quad(rows[i][j], rows[i + 1][j], rows[i + 1][q], rows[i][q], vc ? [vc(i, j), vc(i + 1, j), vc(i + 1, q), vc(i, q)] : k[0], k[1], away); } return this; }
  /** Fan closing a ring of points. */
  cap(r, k, away) { const m = [0, 1, 2].map((q) => r.reduce((t, v) => t + v[q], 0) / r.length); for (let j = 0; j < r.length; j++) this.tri(m, r[j], r[(j + 1) % r.length], k[0], k[1], away); return this; }
  /** The same surface mirrored in x. */
  mirrored() { const o = new Part(this.crease), p = this.p; for (let i = 0; i < p.length; i += 9) { for (const j of [0, 6, 3]) { o.p.push(-p[i + j], p[i + j + 1], p[i + j + 2]); for (const k of ['c', 'm']) o[k].push(this[k][i + j], this[k][i + j + 1], this[k][i + j + 2]); } const f = this.fixed.get(i); if (f) o.fixed.set(i, [f[0], f[2], f[1]].map(([x, y, z]) => [-x, y, z])); } return o; }
  /** Both halves in one smooth surface. */
  withMirror() { const o = this.mirrored(), n = this.p.length; for (const [k, v] of o.fixed) this.fixed.set(k + n, v); for (const k of ['p', 'c', 'm']) for (const v of o[k]) this[k].push(v); return this; }
  done() {
    const g = new THREE.BufferGeometry(), p = new Float32Array(this.p), n = smoothNormals(p, this.crease), c = new Float32Array(this.c); for (const [o, ns] of this.fixed) ns.forEach((v, k) => n.set(v, o + k * 3));
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.m), 3)); return g;
  }
}
/**
 * Panel gap along pts = [[point, normal], ...]: a dark groove with rounded edges, laid on the surface. w = width, b = edge width; edge = [colour, mat] of the panels.
 */
export function gap(P, pts, { w = 0.006, b = 0.004, edge = ['#ffffff', [M.paint + BIAS, 0, 0]], dark = '#050606' } = {}) {
  const rows = pts.map(([p, n], i) => { const a = pts[Math.max(i - 1, 0)][0], c = pts[Math.min(i + 1, pts.length - 1)][0], s = unit(cross(n, sub(c, a))), o = add(p, n, 0.0012); return [[-w / 2 - b, 0.15], [-w / 2, 0.75], [w / 2, -0.75], [w / 2 + b, -0.15]].map(([d, k]) => [add(o, s, d), unit(add(n, s, k))]); });
  const dk = [M.plastic + BIAS, 0.4, 0.85];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 3; j++) { if (j !== 1 && !edge) continue; const q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]], n = pts[i][1]; P.quad(q[0][0], q[1][0], q[2][0], q[3][0], j === 1 ? dark : edge[0], j === 1 ? dk : edge[1], n, j === 1 ? [n, n, n, n] : q.map((v) => v[1])); }
}
/** Turned part: rings [[distance along dir, radius], ...] round the line from o along dir; f(i) => [colour, mat]. */
export function turn(P, o, dir, prof, f, seg = 12, caps = [false, true]) {
  const d = unit(dir), s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), u = cross(d, s), k = (i) => (typeof f === 'function' ? f(i) : f), rows = prof.map(([h, r]) => Array.from({ length: seg }, (_, q) => { const w = q / seg * TAU; return add(add(add(o, d, h), s, r * Math.cos(w)), u, r * Math.sin(w)); }));
  for (let i = 0; i < rows.length - 1; i++) { const [h0, r0] = prof[i], [h1, r1] = prof[i + 1], c = add(o, d, (h0 + h1) / 2), ax = r0 - r1, rd = h1 - h0; P.grid([rows[i], rows[i + 1]], () => k(i), (x, y, z) => { const q = sub([x, y, z], c), e = add(q, d, -dot(q, d)); return add(d.map((v) => v * ax), unit(e), rd); }, { loop: true }); }
  if (caps[0]) P.cap(rows[0], k(0), d.map((v) => -v)); if (caps[1]) P.cap(rows[rows.length - 1], k(rows.length - 2), d);
}
/** Box between two corner heights: six rounded-looking sides are not needed for small parts. c = middle, half sizes, turned by yaw/pitch. */
export function block(P, c, h, k, { yaw = 0, pitch = 0, roll = 0, taper = 1, skip = '' } = {}) {
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).elements, R = (v) => [e[0] * v[0] + e[4] * v[1] + e[8] * v[2], e[1] * v[0] + e[5] * v[1] + e[9] * v[2], e[2] * v[0] + e[6] * v[1] + e[10] * v[2]], q = (x, y, z) => { const t = y > 0 ? taper : 1; return add(c, R([x * h[0] * t, y * h[1], z * h[2] * t])); };
  for (const [n, a] of [['x', [1, 0, 0]], ['X', [-1, 0, 0]], ['y', [0, 1, 0]], ['Y', [0, -1, 0]], ['z', [0, 0, 1]], ['Z', [0, 0, -1]]]) { if (skip.includes(n)) continue; const u = a[0] ? [0, 1, 0] : [1, 0, 0], v = cross(a, u), g = (s, t) => q(a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t); P.quad(g(-1, -1), g(1, -1), g(1, 1), g(-1, 1), k[0], k[1], R(a)); }
}
/** Rectangle showing a part of the atlas. c = middle, u = half-width vector, v = half-height vector, r = [x, y, w, h] in atlas pixels. */
export function picture(P, c, u, v, r, color = '#ffffff', flags = 0) { const n = unit(cross(u, v)), S = 1024, id = M.pic + BIAS + flags, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(add(c, u, a), v, b)), m = [[id, r[0] / S, (r[1] + r[3]) / S], [id, (r[0] + r[2]) / S, (r[1] + r[3]) / S], [id, (r[0] + r[2]) / S, r[1] / S], [id, r[0] / S, r[1] / S]]; P.quad(...q, color, m, n, [n, n, n, n]); }
/** Join geometries, put glass last and share equal corners. */
export function finish(list, { indexed = true } = {}) {
  const gs = list.flat(Infinity).filter(Boolean).map((g) => { if (g instanceof Part) g = g.done(); if (g.index) g = g.toNonIndexed(); if (!g.attributes.aMat) as(g, M.plastic); return g; }), K = ['position', 'normal', 'color', 'aMat'], total = gs.reduce((n, g) => n + g.attributes.position.count, 0), out = K.map(() => new Float32Array(total * 3)); let at = 0;
  for (const glass of [0, 1]) for (const g of gs) { const A = K.map((k) => g.attributes[k].array), m = A[3]; for (let i = 0; i < m.length; i += 9) { const q = m[i] % 16 === 1 ? 1 : 0; if (q !== glass) continue; for (let k = 0; k < 4; k++) { const s = A[k], d = out[k]; for (let j = 0; j < 9; j++) d[at + j] = s[i + j]; } at += 9; } }
  const g = new THREE.BufferGeometry(); if (!indexed) { K.forEach((k, i) => g.setAttribute(k, new THREE.BufferAttribute(out[i], 3))); return g; }
  const N = total, idx = new Uint32Array(N), map = new Map(), keep = [], next = new Int32Array(N).fill(-1), [p, n, c, m] = out, near = (a, i, j, e) => Math.abs(a[i * 3] - a[j * 3]) < e && Math.abs(a[i * 3 + 1] - a[j * 3 + 1]) < e && Math.abs(a[i * 3 + 2] - a[j * 3 + 2]) < e;
  for (let i = 0; i < N; i++) { const s = (Math.round(p[i * 3] * 8e3) + 131072) + (Math.round(p[i * 3 + 1] * 8e3) + 131072) * 262144 + (Math.round(p[i * 3 + 2] * 8e3) + 65536) * 68719476736; let h = map.get(s), f = -1; for (let j = h ?? -1; j >= 0; j = next[j]) if (near(n, i, keep[j], .02) && near(c, i, keep[j], 1e-4) && near(m, i, keep[j], 1e-5)) { f = j; break; } if (f < 0) { f = keep.length; keep.push(i); next[f] = h ?? -1; map.set(s, f); } idx[i] = f; }
  K.forEach((k, q) => { const a = new Float32Array(keep.length * 3), s = out[q]; keep.forEach((i, j) => { a[j * 3] = s[i * 3]; a[j * 3 + 1] = s[i * 3 + 1]; a[j * 3 + 2] = s[i * 3 + 2]; }); g.setAttribute(k, new THREE.BufferAttribute(a, 3)); });
  g.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? idx : new Uint16Array(idx), 1)); return g;
}

// ---------------------------------------------------------------- the atlas: number plates (made up), signs, dials. Drawn once, in code
/** Places in the atlas [x, y, w, h]; plates fill two columns of eight and are picked per car. */
export const PIC = { plate: [0, 0, 512, 108], dest: [0, 868, 384, 72], dest2: [0, 944, 512, 76], taxi: [388, 868, 180, 72], dials: [572, 868, 256, 128], label: [832, 868, 186, 60], dots: [832, 932, 186, 60], gears: [832, 994, 120, 28], fleet: [956, 994, 66, 28] };
export function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
  const P = ['QX-410-LQ', 'QF-072-ZD', 'QJ-931-RT', 'QO-624-VN', 'QH-185-GX', 'QB-553-MU', 'QV-306-JP', 'QR-764-EC', 'QL-248-QH', 'QD-899-FS', 'QM-130-TO', 'QZ-471-BI', 'QT-602-NV', 'QF-057-XL', 'QH-988-DU', 'QQ-323-SA'];
  P.forEach((t, i) => { const x = (i % 2) * 512, y = (i >> 1) * 108; g.fillStyle = '#f3f3ef'; g.fillRect(x, y, 512, 108); g.strokeStyle = '#15171a'; g.lineWidth = 5; g.strokeRect(x + 5, y + 5, 502, 98); g.fillStyle = '#1c3f8f'; g.fillRect(x + 8, y + 8, 46, 92); g.fillStyle = '#fff'; g.font = '700 30px Arial, sans-serif'; g.fillText('GE', x + 31, y + 76); g.fillStyle = '#e8c93a'; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.fillRect(x + 29.5 + Math.cos(a) * 14, y + 34 + Math.sin(a) * 14, 3.4, 3.4); } g.fillStyle = '#0c0d0f'; g.font = '700 86px "DIN Alternate", "Arial Narrow", Arial, sans-serif'; g.save(); g.translate(x + 282, y + 58); g.scale(Math.min(1.12, 425 / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); });
  const sign = (r, bg, fg, t, f) => { g.fillStyle = bg; g.fillRect(...r); g.fillStyle = fg; g.font = f; g.fillText(t, r[0] + r[2] / 2, r[1] + r[3] / 2 + 3, r[2] - 16); };
  sign(PIC.dest, '#f4efdd', '#14161a', 'ჯიქია', '700 50px "Gill Sans", "Avenir Next", Arial, sans-serif'); sign(PIC.taxi, '#f2f1ea', '#101214', 'TAXI', '700 56px Arial, sans-serif');
  { const r = PIC.dest2; g.fillStyle = '#0a0b0c'; g.fillRect(...r); g.fillStyle = '#ffae2b'; g.font = '700 58px "Arial Narrow", Arial, sans-serif'; g.fillText('ჯიქია', r[0] + r[2] / 2, r[1] + r[3] / 2 + 3); g.fillStyle = '#0a0b0c'; for (let x = 0; x < r[2]; x += 4) g.fillRect(r[0] + x, r[1], 1.4, r[3]); for (let y = 0; y < r[3]; y += 4) g.fillRect(r[0], r[1] + y, r[2], 1.4); }
  { const [x, y, w, h] = PIC.dials; g.fillStyle = '#08090b'; g.fillRect(x, y, w, h); for (const k of [0, 1]) { const X = x + 66 + k * 124, Y = y + 66; g.strokeStyle = '#d8dde0'; g.lineWidth = 2; for (let i = 0; i < 25; i++) { const a = PI * .8 + i / 24 * PI * 1.4, r = i % 4 ? 48 : 43; g.beginPath(); g.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); g.lineTo(X + Math.cos(a) * 53, Y + Math.sin(a) * 53); g.stroke(); } g.strokeStyle = '#ff5a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - 34, Y + 22); g.stroke(); } g.fillStyle = '#7fd0ff'; g.fillRect(x + 118, y + 40, 20, 46); }
  { const [x, y, w, h] = PIC.label; g.fillStyle = '#e9ebe8'; g.fillRect(x, y, w, h); g.fillStyle = '#20262a'; g.font = '700 34px "Avenir Next", Arial, sans-serif'; g.fillText('jikia', x + 76, y + 27); g.font = '600 15px Arial, sans-serif'; g.fillText('e-bike  0417', x + 76, y + 48); g.fillStyle = '#93d50f'; g.fillRect(x + 150, y, 36, h); }
  { const [x, y, w, h] = PIC.dots; g.fillStyle = '#1b1c1e'; g.fillRect(x, y, w, h); g.fillStyle = '#c8cdd0'; for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(x + 8 + i * 15.5, y + 8 + j * 15, 4.5, 0, TAU); g.fill(); } }
  { const [x, y, w, h] = PIC.gears; g.fillStyle = '#0b0c0e'; g.fillRect(x, y, w, h); g.font = '700 22px Arial, sans-serif'; ['1', '2', '3', '4', '5'].forEach((q, i) => { g.fillStyle = i === 2 ? '#a6ef2a' : '#d8dcda'; g.fillText(q, x + 14 + i * 23, y + 15); }); }
  { const [x, y, w, h] = PIC.fleet; g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.fillStyle = '#17191b'; g.font = '700 27px "Gill Sans", Arial, sans-serif'; g.fillText('574', x + 33, y + 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t;
}
