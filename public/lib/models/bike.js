// The share e-bike, its docking station and the rider. All parts are modelled in the assembled bike's own space
// (rear contact point = origin, facing -z, +x = right) and moved into their moving frame at the end.
import * as THREE from 'three';
import { box, sphere, tube, merge, place, tint } from './kit.js';
import { M, Part, asBy, finish, picture, gap, PIC } from './shape.js'; import * as front from './cockpit.js';

const PI = Math.PI, TAU = PI * 2;
const col = (() => { const m = new Map(); return (c) => (c instanceof THREE.Color ? c : m.get(c) ?? (m.set(c, new THREE.Color(c)), m.get(c))); })();

// ---------------------------------------------------------------- mesh helpers (also used by vehicles.js)

/** Smooth normals over shared positions, but keep edges sharper than `angle` radians hard. In place. */
export function creased(g, angle = 0.7) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position.array, nt = p.length / 9, fn = new Float64Array(nt * 3), un = new Float64Array(nt * 3);
  const at = new Map(), key = (i) => `${Math.round(p[i] * 2e4)},${Math.round(p[i + 1] * 2e4)},${Math.round(p[i + 2] * 2e4)}`;
  const ids = new Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const o = t * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2];
    const bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    fn.set([x, y, z], t * 3); un.set([x / l, y / l, z / l], t * 3);
    for (let k = 0; k < 3; k++) { const s = key(o + k * 3); let a = at.get(s); if (!a) at.set(s, a = []); a.push(t); ids[t * 3 + k] = a; }
  }
  const n = new Float32Array(p.length), c = Math.cos(angle);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    let x = 0, y = 0, z = 0; const u = t * 3;
    for (const f of ids[u + k]) { const q = f * 3;
      if (un[q] * un[u] + un[q + 1] * un[u + 1] + un[q + 2] * un[u + 2] >= c) { x += fn[q]; y += fn[q + 1]; z += fn[q + 2]; } }
    const l = Math.hypot(x, y, z); n.set(l > 0 ? [x / l, y / l, z / l] : [un[u], un[u + 1], un[u + 2]], t * 9 + k * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}

/** Geometry from a flat list of triangle corners plus one colour per triangle, turned to face outwards ('auto') or inwards ('inner'). */
export function soup(pos, cols, { crease = 0.7, flip = 'auto' } = {}) {
  const nt = pos.length / 9;
  if (flip === 'auto' || flip === 'inner') { // flux through the surface seen from its middle: negative = inside out
    let cx = 0, cy = 0, cz = 0, vol = 0; const n = pos.length / 3;
    for (let i = 0; i < pos.length; i += 3) { cx += pos[i] / n; cy += pos[i + 1] / n; cz += pos[i + 2] / n; }
    for (let o = 0; o < pos.length; o += 9) {
      const a = [pos[o] - cx, pos[o + 1] - cy, pos[o + 2] - cz], b = [pos[o + 3] - cx, pos[o + 4] - cy, pos[o + 5] - cz], c = [pos[o + 6] - cx, pos[o + 7] - cy, pos[o + 8] - cz];
      vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    flip = (vol < 0) !== (flip === 'inner');
  }
  const P = new Float32Array(pos), K = new Float32Array(pos.length);
  if (flip) for (let o = 0; o < P.length; o += 9) for (let k = 0; k < 3; k++) { const s = P[o + 3 + k]; P[o + 3 + k] = P[o + 6 + k]; P[o + 6 + k] = s; }
  for (let t = 0; t < nt; t++) { const c = col(cols[t]); for (let k = 0; k < 3; k++) K.set([c.r, c.g, c.b], t * 9 + k * 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); creased(g, crease);
  g.setAttribute('color', new THREE.BufferAttribute(K, 3)); return g;
}

/**
 * Skin over rows of points [x,y,z] (all rows equally long). loop: each row closes on itself; ring: last row joins the first.
 * color: a colour, or (row, column) => colour (null leaves a hole). caps: [start, end], true or a colour.
 */
export function skin(rows, color, { loop = false, ring = false, caps = [false, false], crease = 0.7, flip = 'auto' } = {}) {
  const pos = [], cols = [], R = rows.length, N = rows[0].length, f = typeof color === 'function' ? color : () => color;
  const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7;
  const tri = (a, b, c, k) => { if (!same(a, b) && !same(b, c) && !same(a, c)) { pos.push(...a, ...b, ...c); cols.push(k); } };
  for (let i = 0; i < (ring ? R : R - 1); i++) for (let j = 0; j < (loop ? N : N - 1); j++) {
    const k = f(i, j); if (k == null) continue;
    const a = rows[i][j], b = rows[(i + 1) % R][j], c = rows[(i + 1) % R][(j + 1) % N], d = rows[i][(j + 1) % N];
    tri(a, b, c, k); tri(a, c, d, k);
  }
  [[caps[0], rows[0], 1], [caps[1], rows[R - 1], -1]].forEach(([cap, r, s], e) => {
    if (!cap) return; const m = [0, 1, 2].map((q) => r.reduce((t, v) => t + v[q], 0) / N), k = cap === true ? f(e ? R - 2 : 0, 0) : cap;
    for (let j = 0; j < N; j++) { const a = r[j], b = r[(j + 1) % N]; if (s > 0) tri(m, a, b, k); else tri(m, b, a, k); }
  });
  return soup(pos, cols, { crease, flip });
}

const vec = (a) => new THREE.Vector3(...a);
/**
 * Tube along a smooth curve through pts. r: number, or t => r, or t => [across, along] for a flattened section, where
 * `side` is the direction of the first half-axis. n = steps, seg = corners, line = true follows pts exactly.
 */
export function sweep(pts, r, color, { n = 12, seg = 8, side = [1, 0, 0], closed = false, line = false, caps = [true, true], crease = 0.9, pow = 1 } = {}) {
  const P = pts.map(vec), curve = line ? null : new THREE.CatmullRomCurve3(P, closed, 'centripetal'), rows = [];
  const steps = line ? P.length - 1 : n, last = closed ? steps - 1 : steps, S0 = vec(side);
  for (let i = 0; i <= last; i++) {
    const t = i / steps, c = line ? P[i] : curve.getPoint(t);
    const T = line ? P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize() : curve.getTangent(t);
    const S = S0.clone().addScaledVector(T, -S0.dot(T)).normalize(), N = T.clone().cross(S), q = typeof r === 'function' ? r(t) : r, [a, b] = Array.isArray(q) ? q : [q, q];
    rows.push(Array.from({ length: seg }, (_, k) => {
      const w = (k + 0.5) / seg * TAU, cs = Math.cos(w), sn = Math.sin(w), x = a * Math.sign(cs) * Math.abs(cs) ** pow, y = b * Math.sign(sn) * Math.abs(sn) ** pow;
      return [c.x + S.x * x + N.x * y, c.y + S.y * x + N.y * y, c.z + S.z * x + N.z * y];
    }));
  }
  return skin(rows, color, { loop: true, ring: closed, caps: closed ? [false, false] : caps, crease });
}
/** Turned part along the line from A towards B: prof = [[distance from A, radius], ...]. */
export const turned = (A, B, prof, color, seg = 12, crease = 0.6) => {
  const a = vec(A), d = vec(B).sub(a).normalize(), s = Math.abs(d.x) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  s.addScaledVector(d, -s.dot(d)).normalize(); const u = d.clone().cross(s);
  return skin(prof.map(([h, r]) => Array.from({ length: seg }, (_, k) => { const w = k / seg * TAU, x = r * Math.cos(w), y = r * Math.sin(w);
    return [a.x + d.x * h + s.x * x + u.x * y, a.y + d.y * h + s.y * x + u.y * y, a.z + d.z * h + s.z * x + u.z * y]; })), color, { loop: true, caps: [true, true], crease });
};
/** Ring round the x axis from a profile [[x, radius], ...]; color may be (step, profile cell) => colour. */
export const wheelRing = (prof, color, seg, { loop = false, crease = 0.7, flip = 'auto' } = {}) =>
  skin(Array.from({ length: seg }, (_, i) => { const w = i / seg * TAU, c = Math.cos(w), s = Math.sin(w); return prof.map(([x, r]) => [x, r * c, r * s]); }), color, { loop, ring: true, crease, flip });
/** Flat plate with rounded edges standing in the forward/up plane. outline = [[forward, y], ...], forward = -z. */
export function plate(outline, thick, x, color, { holes = [], bevel = 0.003, bevelSeg = 2, crease = 0.6 } = {}) {
  const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
  let g = new THREE.ExtrudeGeometry(s, { depth: Math.max(thick - 2 * bevel, 1e-4), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bevelSeg });
  g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.translate(0, 0, -thick / 2 + bevel); g.rotateY(PI / 2); g.translate(x, 0, 0);
  return tint(creased(g, crease), color);
}
/** Box with rounded vertical and horizontal edges, centred at x,y,z. */
export function softBox(w, h, d, r, color, x = 0, y = 0, z = 0, rot = [0, 0, 0], cs = 2) {
  const rows = [], ring = (e, yy) => { const pts = []; const R = Math.max(r - e, 1e-4), W = w / 2 - e - R, D = d / 2 - e - R;
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => { for (let k = 0; k <= cs; k++) { const a = (q + k / cs) * PI / 2; pts.push([sx * W + R * Math.cos(a), yy, sz * D + R * Math.sin(a)]); } }); return pts; };
  for (let k = 0; k <= cs; k++) { const a = k / cs * PI / 2; rows.push(ring(r * 0.98 * (1 - Math.sin(a)), -h / 2 + r * (1 - Math.cos(a)))); }
  for (let k = cs; k >= 0; k--) { const a = k / cs * PI / 2; rows.push(ring(r * 0.98 * (1 - Math.sin(a)), h / 2 - r * (1 - Math.cos(a)))); }
  return place(skin(rows, color, { loop: true, caps: [true, true], crease: 0.8 }), x, y, z, rot);
}
/** Mirror in x, keeping faces outward. */
export function mirrorX(g) {
  const o = g.clone(); for (const k of ['position', 'normal']) { const a = o.attributes[k].array; for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; }
  for (const k of Object.keys(o.attributes)) { const a = o.attributes[k].array; for (let i = 0; i < a.length; i += 9) for (let q = 0; q < 3; q++) { const s = a[i + 3 + q]; a[i + 3 + q] = a[i + 6 + q]; a[i + 6 + q] = s; } }
  return o;
}
const both = (g) => [g, mirrorX(g)];
export const tris = (g) => (g.index?.count ?? g.attributes.position.count) / 3;

// ---------------------------------------------------------------- dimensions

const K = { white: '#eef0ee', grey: '#c3c8ca', mid: '#8d9498', dark: '#33373b', black: '#17181a', rubber: '#1c1c1e', lime: '#93d50f', alu: '#b4babf', steel: '#9aa1a7', amber: '#f08a1a', red: '#c8161a' };
const WR = 0.34, WB = 1.10, TILT = 20 * PI / 180, OFFSET = 0.055, HEAD_Y = 0.78;
const cT = Math.cos(TILT), sT = Math.sin(TILT);
const DROP = (HEAD_Y - WR + OFFSET * sT) / cT; // head point to front axle, along the steering axis
const HEAD = [0, HEAD_Y, -WB + DROP * sT + OFFSET * cT];
const BB = [0, 0.285, -0.455], CRANK = 0.165, PEDAL_X = 0.152, SADDLE = [0, 0.95, -0.225];
const GRIP = [0.272, 1.081, -0.728], SWEEP = 14 * PI / 180; // grip middle (right) and its backward sweep
/** Point on the steering axis, s metres above the head point. */
const axis = (s, fwd = 0, x = 0) => [x, HEAD[1] + s * cT + fwd * sT, HEAD[2] + s * sT - fwd * cT];
const toFork = (g) => { g.translate(-HEAD[0], -HEAD[1], -HEAD[2]); g.rotateX(-TILT); return g; };
const ptFork = ([x, y, z]) => { const dy = y - HEAD[1], dz = z - HEAD[2]; return [x, dy * cT + dz * sT, -dy * sT + dz * cT]; };

// ---------------------------------------------------------------- wheels

function wheel(front) {
  const seg = 48, half = [[0.0135, 0.2905], [0.0225, 0.301], [0.0265, 0.314], [0.0235, 0.328], [0.0135, 0.3375]];
  const prof = [...half.map(([x, r]) => [-x, r]), [0, WR], ...half.slice().reverse()];
  const tyre = wheelRing(prof, (i, j) => (j === 0 || j === 9 ? K.rubber : j === 1 || j === 8 ? '#8f9496' : (j === 4 || j === 5) ? (i % 2 ? '#29292b' : '#141416') : j === 3 || j === 6 ? (i % 2 ? '#141416' : '#29292b') : K.rubber), seg); { const a = tyre.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = Math.abs(a[i]), q = Math.hypot(a[i + 1], a[i + 2]); if (x < 0.012 || x > 0.025 || q < 0.32) continue; const k = Math.round((Math.atan2(a[i + 2], a[i + 1]) / TAU + 1) * seg) % 2 ? 1 - 0.0022 / q : 1; a[i + 1] *= k; a[i + 2] *= k; } }
  const rim = wheelRing([[0.0135, 0.2915], [0.0150, 0.283], [0.011, 0.2715], [0, 0.268], [-0.011, 0.2715], [-0.0150, 0.283], [-0.0135, 0.2915]], K.grey, seg, { flip: 'inner' }); // the side one sees faces the hub
  const fr = front ? 0.052 : 0.036, fx = front ? 0.03 : 0.032, spokes = [], N = 32;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, sd = i % 2 ? 1 : -1, b = a + ((i >> 1) % 2 ? 1 : -1) * (front ? 0.42 : 0.62);
    const A = [sd * fx, fr * Math.cos(b), fr * Math.sin(b)], B = [sd * 0.003, 0.27 * Math.cos(a), 0.27 * Math.sin(a)];
    spokes.push(sweep([A, B], 0.0015, '#c9cdd0', { line: true, seg: 3, caps: [false, false], side: [1, 0, 0] }));
  }
  const hub = front // motor in the front hub, gear hub at the back
    ? turned([-0.055, 0, 0], [1, 0, 0], [[0, 0.007], [0.008, 0.009], [0.012, 0.03], [0.018, 0.05], [0.024, 0.056], [0.03, 0.056], [0.034, 0.051], [0.076, 0.051], [0.08, 0.056], [0.086, 0.056], [0.092, 0.05], [0.098, 0.03], [0.102, 0.009], [0.11, 0.007]], (i) => (i > 2 && i < 10 ? K.mid : K.dark), 18)
    : turned([-0.062, 0, 0], [1, 0, 0], [[0, 0.007], [0.008, 0.009], [0.012, 0.04], [0.026, 0.044], [0.028, 0.04], [0.034, 0.028], [0.09, 0.028], [0.096, 0.038], [0.1, 0.038], [0.103, 0.024], [0.124, 0.007]], (i) => (i > 3 && i < 8 ? K.alu : K.dark), 14);
  const refl = [0.9, 0.9 + PI].map((a) => place(box(0.007, 0.022, 0.062, '#f0a236', 0, 0.19), 0, 0, 0, [a, 0, 0]));
  const valve = tube([0, 0.268, 0], [0, 0.236, 0], 0.003, K.black, 5);
  return merge(tyre, rim, spokes, hub, refl, valve);
}

// ---------------------------------------------------------------- mudguards: angle 0 = straight ahead, 90 = up, 180 = back

const rad = (d) => d * PI / 180;
const around = (c, r, deg, x = 0) => [x, c[1] + r * Math.sin(rad(deg)), c[2] - r * Math.cos(rad(deg))];
function guard(c, R, a0, a1, n, hw, color) {
  const xs = [-1, -0.8, -0.42, 0, 0.42, 0.8, 1], out = (x) => R - 0.017 * Math.abs(x) ** 3;
  const rows = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n, w = hw * (i === 0 || i === n ? 0.72 : 1);
    return [...xs.map((x) => around(c, out(x), a, x * w)), ...xs.slice().reverse().map((x) => around(c, out(x) - 0.0035, a, x * (w - 0.002)))]; });
  return skin(rows, color, { loop: true, caps: [true, true], crease: 0.75 });
}

// ---------------------------------------------------------------- frame

function frame() {
  const R = [0, WR, 0], out = [];
  // one deep curved beam from the head tube to the bottom bracket: the battery sits inside it
  const beam = [axis(0.0, -0.012), [0, 0.655, -0.815], [0, 0.52, -0.725], [0, 0.405, -0.63], [0, 0.325, -0.535], [0, 0.29, -0.445]];
  const bw = (t) => [0.030 + 0.012 * Math.sin(PI * Math.min(1, t * 1.15)), 0.036 + 0.02 * Math.sin(PI * Math.min(1, t * 1.1))];
  out.push(sweep(beam, bw, (i, j) => (j === 15 || j === 7 ? (i > 4 && i < 15 ? K.lime : K.white) : j > 1 && j < 5 && i > 9 && i < 13 ? K.dark : K.white), { n: 20, seg: 16, pow: 0.8 }));
  // head tube with bearing cups
  out.push(turned(axis(-0.088), axis(1), [[0, 0.029], [0.004, 0.031], [0.014, 0.031], [0.016, 0.028], [0.15, 0.028], [0.152, 0.031], [0.162, 0.031], [0.166, 0.028]], (i) => (i < 3 || i > 4 ? K.dark : K.white), 18));
  const front_ = out.splice(0); // the rider sees these from the saddle, the rest only from outside
  // seat tube, clamp, post
  const st = (y) => [0, y, BB[2] + (y - BB[1]) * (SADDLE[2] - BB[2]) / (SADDLE[1] - BB[1])];
  out.push(turned(st(0.25), st(1), [[0, 0.022], [0.44, 0.022], [0.441, 0.0195]], K.white, 16));
  out.push(turned(st(0.655), st(1), [[0, 0.024], [0.002, 0.026], [0.026, 0.026], [0.028, 0.024]], K.dark, 14));
  out.push(sweep([[0.02, st(0.667)[1], st(0.667)[2] + 0.012], [0.042, 0.667, st(0.667)[2] + 0.006], [0.048, 0.664, st(0.667)[2] - 0.04]], (t) => [0.0045, 0.007 - 0.002 * t], K.lime, { n: 6, seg: 6, side: [1, 0, 0.2] }));
  out.push(turned(st(0.68), st(1), [[0, 0.0145], [0.215, 0.0145]], K.alu, 14));
  // gusset between beam and seat tube
  out.push(sweep([[0, 0.375, -0.592], [0, 0.42, -0.5], [0, 0.475, st(0.475)[2] - 0.01]], (t) => [0.012, 0.014], K.white, { n: 8, seg: 10 }));
  // stays and dropouts
  for (const s of [1, -1]) {
    out.push(sweep([[s * 0.03, 0.29, -0.43], [s * 0.05, 0.3, -0.33], [s * 0.062, 0.33, -0.05], [s * 0.064, WR, 0.01]], (t) => [0.009, 0.013 - 0.004 * t], K.white, { n: 7, seg: 7 }));
    out.push(sweep([[s * 0.018, 0.63, st(0.63)[2] + 0.012], [s * 0.05, 0.585, -0.26], [s * 0.062, 0.47, -0.12], [s * 0.064, 0.345, 0.004]], (t) => 0.0095 - 0.002 * t, K.white, { n: 8, seg: 7 }));
    out.push(turned([s * 0.056, WR, 0], [s, WR, 0], [[0, 0.02], [0.004, 0.022], [0.012, 0.022], [0.014, 0.012], [0.024, 0.011], [0.026, 0.007]], (i) => (i > 2 ? K.steel : K.white), 10));
  }
  // bottom bracket shell
  out.push(turned([-0.042, BB[1], BB[2]], [1, BB[1], BB[2]], [[0, 0.024], [0.003, 0.028], [0.081, 0.028], [0.084, 0.024]], K.white, 16));
  // rear mudguard, side panels (keep coats out of the spokes), stay, light
  const GR = 0.366;
  out.push(guard(R, GR, -8, 196, 23, 0.036, (i, j) => (i > 20 ? K.lime : K.white)));
  const sector = (r0, r1, a0, a1, n) => [...Array.from({ length: n + 1 }, (_, i) => { const a = rad(a0 + (a1 - a0) * i / n); return [Math.cos(a) * r1, WR + Math.sin(a) * r1]; }),
    ...Array.from({ length: n + 1 }, (_, i) => { const a = rad(a1 + (a0 - a1) * i / n); return [Math.cos(a) * r0(i / n), WR + Math.sin(a) * r0(i / n)]; })];
  for (const s of [1, -1]) {
    out.push(plate(sector((t) => 0.215 + 0.1 * Math.abs(t - 0.5) ** 1.5 * 2, 0.356, 32, 158, 11), 0.004, s * 0.0385, K.grey, { bevel: 0.0012, bevelSeg: 1 }));
    out.push(plate(sector(() => 0.318, 0.332, 40, 150, 9), 0.0016, s * 0.0412, K.lime, { bevel: 0 }));
    out.push(tube([s * 0.06, WR, 0.006], around(R, 0.352, 176, s * 0.036), 0.0024, K.steel, 5));
  }
  const L = around(R, GR + 0.008, 152);
  out.push(softBox(0.05, 0.034, 0.024, 0.008, K.dark, L[0], L[1], L[2], [rad(28), 0, 0]), softBox(0.04, 0.024, 0.012, 0.005, K.red, L[0], L[1] + 0.006, L[2] + 0.011, [rad(28), 0, 0]));
  // chain guard on the right: a long drop shape, open round the bottom bracket so the chainring shows
  const f0 = -BB[2], y0 = BB[1], r0 = 0.112, r1 = 0.052, ol = [], th = Math.atan2(WR - y0, -f0), al = Math.acos((r0 - r1) / Math.hypot(f0, WR - y0));
  for (let i = 0; i <= 17; i++) { const a = th + al + (TAU - 2 * al) * i / 17; ol.push([f0 + r0 * Math.cos(a), y0 + r0 * Math.sin(a)]); }
  for (let i = 0; i <= 7; i++) { const a = th - al + 2 * al * i / 7; ol.push([r1 * Math.cos(a), WR + r1 * Math.sin(a)]); }
  const hole = (r, n) => Array.from({ length: n }, (_, i) => [f0 + r * Math.cos(-i / n * TAU), y0 + r * Math.sin(-i / n * TAU)]);
  out.push(plate(ol, 0.024, 0.066, K.white, { holes: [hole(0.066, 20)], bevel: 0.006, bevelSeg: 1 }));
  const line = [[f0 - 0.1, y0 + 0.045], [f0 - 0.13, y0 + 0.032], [0.07, WR - 0.012], [0.07, WR + 0.012]];
  out.push(plate(line, 0.0016, 0.0786, K.lime, { bevel: 0 }));
  // folded kickstand on the left, front lock ring on the seat tube, small cable run
  out.push(sweep([[-0.045, 0.285, -0.4], [-0.075, 0.255, -0.36], [-0.082, 0.235, -0.12]], 0.0085, K.dark, { n: 8, seg: 7 }));
  out.push(softBox(0.05, 0.03, 0.05, 0.008, K.dark, 0, 0.262, -0.398));
  // saddle
  const sr = [], SN = 14, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i <= SN; i++) {
    const t = i / SN, z = SADDLE[2] - 0.15 + 0.275 * t, end = Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2)) * Math.sqrt(Math.max(0.05, 1 - Math.max(0, (0.1 - t) / 0.1) ** 2));
    const w = (0.024 + 0.074 * sm(0.28, 0.85, t)) * (0.35 + 0.65 * end), top = 0.952 + 0.012 * sm(0.55, 1, t) - 0.008 * (1 - end) + 0.004 * (1 - t), h = 0.034 + 0.02 * sm(0.3, 0.8, t);
    sr.push(Array.from({ length: 16 }, (_, k) => { const a = k / 16 * TAU, c = Math.cos(a), s = Math.sin(a), dip = 0.007 * Math.exp(-((c / 0.35) ** 2)) * sm(0.2, 0.6, t);
      return [w * Math.sign(c) * Math.abs(c) ** 0.8, s >= 0 ? top - 0.018 * (1 - s ** 0.7) - (s > 0.5 ? dip : 0) : top - 0.018 + (h * end) * s * (1 - 0.35 * c * c), z]; }));
  }
  out.push(skin(sr, (i, j) => (j === 7 || j === 0 || j === 15 || j === 8 ? '#3a3d41' : '#232528'), { loop: true, caps: [true, true], crease: 1.1 }));
  for (const s of [1, -1]) {
    out.push(sweep([[s * 0.012, 0.918, SADDLE[2] - 0.11], [s * 0.02, 0.9, SADDLE[2] - 0.05], [s * 0.022, 0.9, SADDLE[2] + 0.03], [s * 0.04, 0.905, SADDLE[2] + 0.085]], 0.0035, K.steel, { n: 8, seg: 5 }));
    out.push(turned([s * 0.045, 0.895, SADDLE[2] + 0.085], [s * 0.045, 2, SADDLE[2] + 0.085], [[0, 0.013], [0.007, 0.016], [0.012, 0.013], [0.019, 0.016], [0.024, 0.013], [0.031, 0.016], [0.036, 0.013]], K.dark, 9, 0.4));
  }
  out.push(softBox(0.052, 0.026, 0.036, 0.007, K.dark, 0, 0.899, SADDLE[2] - 0.004));
  return [merge(front_), merge(out)];
}

// ---------------------------------------------------------------- everything that turns with the bar

const barPts = [[0, 1.050, -0.822], [0.045, 1.050, -0.822], [0.085, 1.056, -0.819], [0.125, 1.071, -0.803], [0.165, 1.080, -0.776], [0.205, 1.081, -0.746]];
const onGrip = (d, up = 0, fwd = 0) => [GRIP[0] + d * Math.cos(SWEEP) - fwd * Math.sin(SWEEP), GRIP[1] + up, GRIP[2] + d * Math.sin(SWEEP) - fwd * Math.cos(SWEEP)];

/** Aluminium bar; what sits on it comes from cockpit.js. */
function bar() { const end = onGrip(0.071), R = [...barPts, onGrip(-0.02), end], L = R.slice(1).reverse().map(([x, y, z]) => [-x, y, z]); return sweep([...L, ...R], (t) => (Math.abs(t - 0.5) < 0.06 ? 0.0155 : 0.0122), '#c9cdd0', { n: 26, seg: 10, side: [0, 1, 0] }); }
const DISPLAY = [[0, 1.0935, -0.799], rad(33)]; // on the stem, tipped towards the rider

function fork() {
  const out = [], F = [0, WR, -WB], ax = (s, f = 0, x = 0) => axis(s, f, x);
  // blades: straight along the steering axis, then a gentle sweep forward to the axle; crown over the mudguard
  for (const s of [1, -1]) {
    out.push(sweep([ax(-0.112, 0, s * 0.046), ax(-0.2, 0.001, s * 0.052), ax(-0.33, 0.012, s * 0.058), ax(-DROP + 0.05, 0.04, s * 0.061), [s * 0.061, WR, -WB]], (t) => [0.0115 - 0.003 * t, 0.0165 - 0.0065 * t], K.white, { n: 10, seg: 10 }));
    out.push(turned([s * 0.052, WR, -WB], [s, WR, -WB], [[0, 0.016], [0.003, 0.018], [0.016, 0.018], [0.018, 0.012], [0.03, 0.011], [0.032, 0.006]], (i) => (i > 2 ? K.steel : K.white), 12));
    for (const [a, r] of [[166, 0.348], [58, 0.349]]) out.push(tube([s * 0.07, WR, -WB], around(F, r, a, s * 0.034), 0.0022, K.steel, 5));
  }
  out.push(sweep([ax(-0.125, 0, -0.05), ax(-0.106, 0, -0.03), ax(-0.1, 0, 0), ax(-0.106, 0, 0.03), ax(-0.125, 0, 0.05)], () => [0.015, 0.018], K.white, { n: 8, seg: 10, side: [0, 1, 0] }));
  out.push(guard(F, 0.364, 38, 196, 22, 0.036, (i, j) => (i > 18 ? K.lime : i === 0 ? K.grey : K.white)));
  // stem: tall post along the steering axis with a collar, then a short neck forward to the bar clamp
  out.push(turned(ax(0.079), ax(1), [[0, 0.029], [0.004, 0.0305], [0.018, 0.0275], [0.022, 0.022], [0.06, 0.0205], [0.19, 0.0205], [0.2, 0.0225], [0.216, 0.0225], [0.222, 0.019], [0.2235, 0.0001]], (i) => (i < 3 ? K.dark : i > 5 ? K.dark : K.grey), 20));
  out.push(turned(ax(0.115), ax(1), [[0, 0.0212], [0.001, 0.0222], [0.011, 0.0222], [0.012, 0.0212]], K.lime, 18));
  const c = barPts[0];
  out.push(sweep([ax(0.268), [0, 1.044, -0.803], [0, c[1] - 0.0005, c[2] + 0.006]], (t) => [0.021 - 0.002 * t, 0.0185], K.dark, { n: 6, seg: 14 }));
  out.push(turned([-0.027, c[1], c[2]], [1, c[1], c[2]], [[0, 0.0185], [0.002, 0.0215], [0.052, 0.0215], [0.054, 0.0185]], K.dark, 18));
  for (const x of [-0.017, 0.017]) out.push(turned([x, c[1] + 0.012, c[2] - 0.014], [x, c[1] + 0.612, c[2] - 0.714], [[0, 0.0045], [0.008, 0.0045], [0.0085, 0.003]], K.steel, 7));
  out.push(softBox(0.03, 0.03, 0.024, 0.005, K.black, 0, 1.074, -0.806, [rad(30), 0, 0], 1));
  // front light under the basket nose
  const l = [0, 0.752, -1.155];
  out.push(turned(l, [0, 0.745, -2], [[0, 0.012], [0.006, 0.024], [0.02, 0.031], [0.04, 0.034], [0.046, 0.034], [0.047, 0.029]], K.dark, 16));
  out.push(turned([l[0], l[1] - 0.0003, l[2] - 0.044], [0, 0.745, -2], [[0, 0.0305], [0.004, 0.029], [0.007, 0.018], [0.008, 0.001]], '#fff6da', 16));
  out.push(softBox(0.018, 0.03, 0.022, 0.004, K.dark, 0, 0.78, -1.165, [0, 0, 0], 1));
  out.push(bar()); for (const x of [-0.019, 0.019]) for (const [dy, dz] of [[0.0135, -0.0172], [-0.0135, -0.0172]]) out.push(turned([x, c[1] + dy, c[2] + dz + 0.004], [x, c[1] + dy, c[2] - 1], [[0, 0.0042], [0.0072, 0.0042], [0.0078, 0.003]], K.steel, 8));
  const box_ = front.displayCase().map((q) => place(q.done(), ...DISPLAY[0], [DISPLAY[1], 0, 0], 1.16));
  return toFork(finish([kinds(merge(out.flat(Infinity))), front.cockpit(onGrip), box_, front.basket()]));
}

// ---------------------------------------------------------------- drive

function crank() {
  const out = [], rx = 0.09, C = CRANK;
  out.push(turned([-rx, 0, 0], [1, 0, 0], [[0, 0.011], [2 * rx, 0.011]], K.steel, 10));
  for (const s of [1, -1]) { // right arm points down (-y), left arm up
    out.push(sweep([[s * (rx - 0.004), s * 0.014, 0], [s * rx, 0, 0], [s * (rx + 0.004), -s * C * 0.5, 0], [s * (rx + 0.008), -s * C, 0], [s * (rx + 0.008), -s * (C + 0.012), 0]], (t) => [0.0065, t < 0.02 || t > 0.98 ? 0.009 : 0.0165 - 0.005 * t], K.alu, { n: 7, seg: 8, pow: 0.8 }));
    out.push(turned([s * (rx - 0.004), 0, 0], [s * 9, 0, 0], [[0, 0.018], [0.012, 0.018], [0.014, 0.012], [0.015, 0.001]], (i) => (i ? K.dark : K.alu), 12));
    out.push(tube([s * (rx + 0.004), -s * C, 0], [s * (PEDAL_X - 0.03), -s * C, 0], 0.0065, K.steel, 8));
  }
  const T = 32, ring = Array.from({ length: T * 2 }, (_, i) => { const a = i / (T * 2) * TAU, r = i % 2 ? 0.0795 : 0.085; return [r * Math.cos(a), r * Math.sin(a)]; });
  const hole = Array.from({ length: 24 }, (_, i) => { const a = -i / 24 * TAU; return [0.064 * Math.cos(a), 0.064 * Math.sin(a)]; });
  out.push(plate(ring, 0.004, 0.064, K.steel, { holes: [hole], bevel: 0 }));
  for (let i = 0; i < 5; i++) out.push(place(box(0.006, 0.054, 0.013, K.alu, 0.066, 0.014), 0, 0, 0, [i / 5 * TAU, 0, 0]));
  return merge(out.flat());
}
function pedal() {
  const out = [turned([-0.05, 0, 0], [1, 0, 0], [[0, 0.009], [0.002, 0.012], [0.098, 0.012], [0.1, 0.009]], K.dark, 10)];
  for (const z of [-0.036, 0.036]) out.push(softBox(0.094, 0.022, 0.016, 0.005, K.black, 0, 0, z), box(0.05, 0.012, 0.003, K.amber, 0, -0.006, Math.sign(z) * 0.0445));
  for (const x of [-0.042, 0.042]) out.push(box(0.01, 0.016, 0.06, K.black, x, -0.008));
  for (const x of [-0.02, 0.02]) out.push(box(0.012, 0.018, 0.058, '#3b3e41', x, -0.009));
  return merge(out);
}

const basis = () => ({
  head: [...HEAD], tilt: TILT, axle: ptFork([0, WR, -WB]), bb: [...BB], crankLen: CRANK, rear: [0, WR, 0],
  gripL: ptFork([-GRIP[0], GRIP[1], GRIP[2]]), gripR: ptFork(GRIP), saddle: [...SADDLE],
  /** pedal middles sit at x = +-pedalX; the right crank arm points along -y, the left along +y at crank angle 0 */
  pedalX: PEDAL_X, /** grips are swept back by this angle about y: right grip rotation.y = -gripSweep, left = +gripSweep */ gripSweep: SWEEP, /** brake lever pivot in grip space (right; left mirrored) */ lever: [...front.LEVER],
});
/** Lettering: on the panels beside the rear wheel, on the chain guard and along the beam. */
function decals(front_) {
  const P = new Part(1), L = PIC.label, W = [L[0], L[1], 148, L[3]]; if (!front_) { for (const s of [1, -1]) picture(P, [s * 0.0416, 0.615, 0], [0, 0, -s * 0.056], [0, 0.0225, 0], W, K.grey); return P; }
  const c = new THREE.CatmullRomCurve3([axis(0.0, -0.012), [0, 0.655, -0.815], [0, 0.52, -0.725], [0, 0.405, -0.63], [0, 0.325, -0.535], [0, 0.29, -0.445]].map(vec), false, 'centripetal'), n = 6, at = (t, v, s) => { const p = c.getPoint(t), d = c.getTangent(t), u = [0, -d.z, d.y], a = 0.030 + 0.012 * Math.sin(PI * Math.min(1, t * 1.15)); return [s * (a + 0.0012 - 0.004 * v * v), p.y + Math.abs(u[1]) * v * 0.017, p.z + (u[1] > 0 ? u[2] : -u[2]) * v * 0.017]; };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) for (const [v0, v1] of [[-1, 0], [0, 1]]) { const t = (k) => 0.2 + 0.24 * k / n, S = 1024, uv = (k, v) => { const f = s > 0 ? 1 - k / n : k / n; return [M.pic + 32, (W[0] + f * W[2]) / S, (W[1] + (1 - (v + 1) / 2) * W[3]) / S]; }; P.quad(at(t(i), v0, s), at(t(i + 1), v0, s), at(t(i + 1), v1, s), at(t(i), v1, s), '#ffffff', [uv(i, v0), uv(i + 1, v0), uv(i + 1, v1), uv(i, v1)], [s, 0, 0]); }
  return P;
}
/** Surface kinds of the parts that are only told apart by their colour. */
const kinds = (g) => asBy(g, [[[K.white, K.lime, K.grey, K.mid], M.paint], [['#c9cdd0', K.alu], M.metal, 0.1], [K.steel, M.metal], [[K.rubber, '#29292b', '#141416'], M.rubber], ['#8f9496', M.rubber, 0.5], [K.amber, M.plastic, -0.35], ['#f0a236', M.plastic, -0.35], [K.red, M.light, 1.1], ['#fff6da', M.light, 1.2], [['#232528', '#3a3d41'], M.cloth, 1]], [M.plastic, -0.05, 0]);
/** Flat display picture (uv 0..1) and the right brake lever, both in their own space; where they go is in basis. */
export const bikeParts = () => { const f = frame(), l = front.lever(), scr = new THREE.PlaneGeometry(...front.SCREEN).rotateX(-PI / 2).translate(0, 0.0076, 0); return { frame: finish([kinds(f[0]), decals(true)]), back: finish([kinds(f[1]), decals(false)]), fork: fork(), frontWheel: finish([kinds(wheel(true))]), rearWheel: finish([kinds(wheel(false))]), crank: finish([kinds(crank())]), pedal: finish([kinds(pedal())]), leverR: l, leverL: finish([mirrorX(l.toNonIndexed())]), screen: toFork(place(scr, ...DISPLAY[0], [DISPLAY[1], 0, 0], 1.16)), basis: basis() }; };

// ---------------------------------------------------------------- low bike for docks and other riders

/** crank = false: without the parts that turn, see crankLow. */
export function bikeLow(crank = true) {
  const out = [], F = [0, WR, -WB], R = [0, WR, 0], t3 = { seg: 3, caps: [false, false], line: true };
  for (const c of [F, R]) {
    const w = [wheelRing([[-0.022, 0.313], [0, 0.34], [0.022, 0.313], [0, 0.285]], (i, j) => (j < 2 ? K.rubber : '#6d7274'), 16, { loop: true, crease: 1.2 })];
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; w.push(sweep([[0, 0, 0], [0, 0.29 * Math.cos(a), 0.29 * Math.sin(a)]], 0.0028, K.grey, t3)); }
    w.push(turned([-0.05, 0, 0], [1, 0, 0], [[0, 0.03], [0.1, 0.03]], K.mid, 4)); out.push(w.map((g) => g.translate(...c)));
  }
  const guardLow = (c, a0, a1, n) => skin(Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [around(c, 0.35, a, -0.036), around(c, 0.367, a, 0), around(c, 0.35, a, 0.036)]; }), (i) => (i >= n - 1 ? K.lime : K.white), { loop: true, crease: 1 });
  out.push(guardLow(F, 38, 190, 7), guardLow(R, 0, 190, 7));
  out.push(sweep([axis(0.01), [0, 0.60, -0.78], [0, 0.42, -0.64], [0, 0.31, -0.51], [0, 0.29, -0.44]], (t) => [0.036, 0.05], (i, j) => (j === 0 || j === 5 || j === 2 || j === 3 ? (i > 0 && i < 3 && (j === 0 || j === 2) ? K.lime : K.white) : K.white), { n: 4, seg: 6 }));
  out.push(turned(axis(-0.12), axis(1), [[0, 0.03], [0.2, 0.029], [0.2, 0.021], [0.41, 0.021]], (i) => (i < 1 ? K.white : K.grey), 5));
  const st = (y) => [0, y, BB[2] + (y - BB[1]) * (SADDLE[2] - BB[2]) / (SADDLE[1] - BB[1])];
  out.push(turned(st(0.27), st(1), [[0, 0.022], [0.42, 0.022], [0.42, 0.015], [0.67, 0.015]], (i) => (i < 1 ? K.white : K.alu), 4));
  out.push(skin([[0.02, -0.15], [0.03, -0.06], [0.09, 0.05], [0.07, 0.12]].map(([w, z]) => [[-w, 0.93, z], [-w * 0.6, 0.955, z], [w * 0.6, 0.955, z], [w, 0.93, z], [0, 0.9, z]].map(([x, y, q]) => [x, y, SADDLE[2] + q])), '#26282b', { loop: true, caps: [true, true], crease: 0.9 }));
  for (const s of [1, -1]) {
    out.push(sweep([[s * 0.03, 0.29, -0.44], [s * 0.064, WR, 0]], 0.012, K.white, t3), sweep([[s * 0.02, 0.63, st(0.63)[2]], [s * 0.064, WR, 0]], 0.01, K.white, t3));
    out.push(sweep([axis(-0.11, 0, s * 0.048), [s * 0.06, WR, -WB]], 0.014, K.white, { ...t3, seg: 4, caps: [true, false] }));
    out.push(sweep([[0, 1.05, -0.822], [s * 0.1, 1.06, -0.818], [s * 0.2, 1.081, -0.746]], 0.013, K.grey, { line: true, seg: 3, caps: [false, false], side: [0, 1, 0] }));
    out.push(sweep([[s * 0.2, 1.081, -0.746], [s * 0.34, 1.081, -0.711]], 0.02, K.rubber, { line: true, seg: 4, caps: [true, true], side: [0, 1, 0] }));
    if (crank) out.push(ARM(s), PEDAL_LOW().translate(s * PEDAL_X, BB[1] - s * CRANK, BB[2]));
  }
  out.push(plate([[0.57, 0.25], [0.57, 0.33], [0.5, 0.39], [0.38, 0.385], [0, 0.39], [-0.045, 0.34], [0, 0.29], [0.4, 0.18], [0.5, 0.175]], 0.022, 0.066, K.white, { bevel: 0 }));
  // basket: slim posts, two hoops and a floor
  const hoop = (y, w, d, h, c) => { const o = [[-w, -1.065 - d], [w, -1.065 - d], [w, -1.065 + d], [-w, -1.065 + d]]; return [0, 1, 2, 3].map((i) => { const a = o[i], b = o[(i + 1) % 4]; return sweep([[a[0], y, a[1]], [b[0], y, b[1]]], h, c, { line: true, seg: 3, caps: [false, false], side: [0, 1, 0] }); }); };
  out.push(hoop(0.945, 0.18, 0.135, 0.010, K.grey), box(0.29, 0.012, 0.21, K.dark, 0, 0.793, -1.065));
  for (const sx of [1, -1]) for (const sz of [1, -1]) out.push(sweep([[sx * 0.14, 0.8, -1.065 + sz * 0.1], [sx * 0.18, 0.945, -1.065 + sz * 0.135]], 0.005, K.grey, t3));
  out.push(box(0.2, 0.09, 0.006, K.white, 0, 0.82, -1.19, [rad(-13), 0, 0]), box(0.05, 0.03, 0.02, K.red, 0, 0.5, 0.335), box(0.085, 0.014, 0.055, K.dark, 0, 1.08, -0.8, [rad(30), 0, 0]));
  return merge(out.flat(Infinity));
}

const ARM = (s) => box(0.012, 0.18, 0.026, K.alu, s * 0.092, BB[1] - (s > 0 ? 0.175 : 0.005), BB[2]), PEDAL_LOW = () => box(0.09, 0.024, 0.085, K.black, 0, -0.012, 0);
/** Turning parts of the low bike: both crank arms about [0, 0, 0] and one pedal; bb = the axle, r = length of an arm, x = pedal from the middle. The right pedal is down at angle 0. */
export const crankLow = () => ({ arms: merge([ARM(1), ARM(-1)]).translate(0, -BB[1], -BB[2]), pedal: PEDAL_LOW(), bb: BB, r: CRANK, x: PEDAL_X });

// ---------------------------------------------------------------- docking station

/** Where the docked bike's rear contact point goes in the dock's own space (bike facing -z). */
export const DOCK = { bike: [0, 0, 1.42] };
export function dock() {
  const out = [box(0.36, 0.02, 0.62, '#5f666a', 0, 0, 0.02)];
  // leaning post whose top bends towards the bike; two cheeks take the wheel between them
  const sec = (w, y, z0, z1) => { const c = Math.min(0.022, w * 0.3); return [[w - c, y, z0], [w, y, z0 + c], [w, y, z1 - c], [w - c, y, z1], [-w + c, y, z1], [-w, y, z1 - c], [-w, y, z0 + c], [-w + c, y, z0]]; };
  out.push(skin([sec(0.09, 0.02, -0.2, -0.045), sec(0.075, 0.3, -0.19, -0.055), sec(0.07, 0.62, -0.18, -0.06), sec(0.075, 0.78, -0.185, -0.035), sec(0.06, 0.825, -0.165, -0.05)], (i, j) => (i === 3 ? K.lime : i < 1 ? K.mid : '#dfe2e2'), { loop: true, caps: [false, true], crease: 0.5 }));
  for (const s of [1, -1]) {
    out.push(plate([[0.1, 0.02], [0.1, 0.5], [0.02, 0.5], [-0.1, 0.36], [-0.16, 0.2], [-0.16, 0.02]], 0.026, s * 0.062, '#c9cdce', { bevel: 0.004, bevelSeg: 1 }));
    out.push(box(0.003, 0.016, 0.13, K.lime, s * 0.0765, 0.06, 0.03));
  }
  out.push(box(0.07, 0.004, 0.075, '#0e1417', 0, 0.8265, -0.107), box(0.02, 0.002, 0.02, '#b6f53a', 0, 0.8305, -0.092), box(0.03, 0.002, 0.012, '#dfe5e5', 0, 0.8305, -0.125), box(0.06, 0.05, 0.05, K.dark, 0, 0.36, -0.045));
  return merge(out.flat());
}
export function dockTotem() {
  const w = 0.29, d = 0.085, out = [], ring = (y, a = w, b = d, r = 0.03) => { const p = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => { for (let k = 0; k <= 1; k++) { const g = (q + k) * PI / 2; p.push([sx * (a - r) + r * Math.cos(g), y, sz * (b - r) + r * Math.sin(g)]); } }); return p; };
  out.push(box(0.72, 0.03, 0.36, '#5f666a'));
  out.push(skin([ring(0.03), ring(0.2), ring(0.2, w + 0.004, d + 0.004), ring(0.235, w + 0.004, d + 0.004), ring(0.235), ring(1.98), ring(1.98, w + 0.004, d + 0.004), ring(2.1, w - 0.004, d - 0.004)], (i) => (i < 1 ? K.dark : i < 4 || i > 4 ? K.lime : K.white), { loop: true, caps: [false, true], crease: 0.5 }));
  for (const s of [1, -1]) { out.push(box(0.46, 0.7, 0.008, '#0d1316', 0, 1.12, s * (d + 0.001)), box(0.46, 0.012, 0.01, K.lime, 0, 1.06, s * (d + 0.001))); }
  out.push(box(0.12, 0.09, 0.03, K.dark, 0, 0.86, d + 0.01));
  return merge(out);
}

/** Two docked bikes, one empty dock and the totem, as one geometry (for looking at). */
export function station() {
  const g = [], d = dock(), b = bikeLow().translate(...DOCK.bike);
  for (let i = 0; i < 3; i++) { g.push(d.clone().translate(i * 0.75, 0, 0)); if (i < 2) g.push(b.clone().translate(i * 0.75, 0, 0)); }
  return merge(g, dockTotem().translate(-0.9, 0, 0));
}

// ---------------------------------------------------------------- rider

const JACKET = '#4f688a', JACKET_D = '#405572', SKIN = '#c9987a', TROUSER = '#4b4a48', SHOE = '#e6e4de';
/** Hands have their origin in the middle of the grip (grip along x, forearm coming from +z); the wrist is here. */
export const HAND = { wrist: [0, 0.03, 0.082] };

function limb(rs, color, seg = 14, fold = 0) { // rs = [[distance down, radius, dz], ...]; rounded by its own profile
  return skin(rs.map(([d, r, dz = 0], i) => Array.from({ length: seg }, (_, k) => { const w = k / seg * TAU, q = r * (1 + fold * Math.sin(w * 2 + i * 2.1) * (i % 2 ? 1 : -0.6)); return [q * Math.cos(w), -d, q * Math.sin(w) + dz]; })), color, { loop: true, caps: [true, true], crease: 1.3 });
}
function handL() { // left hand: thumb side is +x
  const out = [], x = [0.0315, 0.0105, -0.0105, -0.0305], r = [0.0092, 0.0098, 0.0094, 0.0082], ph = (R, a, X) => [X, R * Math.cos(rad(a)), -R * Math.sin(rad(a))];
  x.forEach((X, i) => {
    const q = r[i], k = i === 3 ? 0.94 : 1, ins = -X * 0.06;
    out.push(sweep([[X * 0.86, 0.031, 0.018], ph(0.0385 * k, 6, X), ph(0.037 * k, 50, X), ph(0.0365 * k, 92, X + ins * 0.4), ph(0.031 * k, 135, X + ins * 0.7), ph(0.0275, 185, X + ins), ph(0.0265, 232, X + ins)],
      (t) => { const b = 1 + 0.07 * Math.exp(-(((t - 0.44) / 0.06) ** 2)) + 0.05 * Math.exp(-(((t - 0.7) / 0.05) ** 2)), e = t > 0.93 ? 0.72 : 1; return [q * b * e, q * b * e * 0.97]; },
      (n) => (n === 1 || n === 5 ? '#b67d5e' : n > 9 ? '#c9957a' : SKIN), { n: 12, seg: 8 }));
  });
  // back of the hand and palm: from the wrist to just behind the knuckles
  const prof = [[0.112, 0.0225, 0.0165, 0.031, 0], [0.09, 0.0235, 0.017, 0.0305, 0], [0.074, 0.028, 0.0175, 0.0295, 0.001], [0.055, 0.036, 0.0175, 0.0285, 0.002], [0.036, 0.0405, 0.016, 0.0285, 0.002], [0.018, 0.0415, 0.0135, 0.0295, 0.001], [0.002, 0.0405, 0.0105, 0.031, 0], [-0.008, 0.036, 0.0055, 0.031, 0]];
  out.push(skin(prof.map(([z, a, b, y, dx]) => Array.from({ length: 16 }, (_, k) => { const w = k / 16 * TAU, c = Math.cos(w), s = Math.sin(w); return [dx + a * Math.sign(c) * Math.abs(c) ** 0.85, y + b * s * (s > 0 ? 1 - 0.12 * c * c : 1) - 0.002 * c, z]; })), SKIN, { loop: true, caps: [true, true], crease: 1.3 }));
  // thumb: from the heel of the hand round the inner side, closing under the index finger
  out.push(sweep([[0.017, 0.022, 0.066], [0.034, 0.018, 0.044], [0.0465, 0.012, 0.022], [0.0515, -0.002, -0.004], [0.047, -0.018, -0.021], [0.0405, -0.0255, -0.0285]],
    (t) => { const e = t > 0.95 ? 0.7 : 1, q = 0.0155 - 0.0055 * Math.min(1, t * 1.5) + 0.001 * Math.exp(-(((t - 0.68) / 0.08) ** 2)); return [q * e, q * e * 0.95]; }, (n) => (n > 9 ? '#c9957a' : SKIN), { n: 12, seg: 9, side: [0, 1, 0] }));
  return merge(out);
}
export function riderArms() {
  const upper = limb([[-0.056, 0.012], [-0.05, 0.034], [-0.03, 0.054], [0, 0.0625], [0.03, 0.0625], [0.07, 0.0585], [0.11, 0.056], [0.15, 0.0525], [0.19, 0.0525], [0.22, 0.049], [0.245, 0.0525], [0.265, 0.0485], [0.285, 0.0515], [0.305, 0.0485], [0.325, 0.04], [0.342, 0.022], [0.347, 0.008]], JACKET, 14, 0.02);
  const lower = limb([[-0.046, 0.008], [-0.04, 0.024], [-0.022, 0.042], [0, 0.0495], [0.02, 0.0465], [0.038, 0.0505], [0.058, 0.0465], [0.085, 0.048], [0.115, 0.045], [0.145, 0.0445], [0.175, 0.0405], [0.2, 0.041], [0.215, 0.0385], [0.222, 0.0395], [0.228, 0.0355], [0.236, 0.0368], [0.244, 0.0352], [0.252, 0.0368], [0.26, 0.0352], [0.268, 0.0362], [0.271, 0.031], [0.262, 0.027]], (i) => (i > 13 ? JACKET_D : JACKET), 14, 0.018);
  const h = handL();
  return { upperL: upper, lowerL: lower, upperR: mirrorX(upper), lowerR: mirrorX(lower), handL: h, handR: mirrorX(h) };
}

/** Joints in the torso's own space (hip middle = origin) for posing the rider in third person. */
export const RIDER = { shoulder: [0.172, 0.425, 0], neck: [0, 0.515, -0.004], hip: [0.088, -0.005, 0] };
/** Surface kinds of the rider's clothes, skin, helmet and shoes. */
export const bodyKinds = (g) => finish([asBy(g, [[[JACKET, JACKET_D, TROUSER, '#e8e6e0'], M.cloth], [[SKIN, '#93574a'], M.skin], [['#eceeec', K.lime], M.paint], [['#5c6b63', '#c9c7c1'], M.cloth, 1], [SHOE, M.rubber, 0.2], ['#c9ccca', M.metal, 0.15], ['#d5dadb', M.metal, 0.3], ['#3a2a20', M.cloth]], [M.plastic, 0, 0])]);
/** Simple rear half of the bike: throws the shadow while the detailed one is out of the rider's sight. */
export function rearShadow() { const g = bikeLow(), p = g.attributes.position.array, o = []; for (let i = 0; i < p.length; i += 9) if ((p[i + 2] + p[i + 5] + p[i + 8]) / 3 > -0.72 && (p[i + 1] + p[i + 4] + p[i + 7]) / 3 < 0.97) for (let k = 0; k < 9; k++) o.push(p[i + k]); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); }
export function riderBody() {
  const ss = (y, a, b, z = 0, p = 0.86, n = 26) => Array.from({ length: n }, (_, k) => { const w = (k + 0.5) / n * TAU, c = Math.cos(w), s = Math.sin(w); return [a * Math.sign(c) * Math.abs(c) ** p, y, z + b * Math.sign(s) * Math.abs(s) ** p]; });
  // torso: [y, half width, half depth, dz]; +z is the back
  const T = [[-0.105, 0.05, 0.04, 0.01], [-0.095, 0.105, 0.08, 0.01], [-0.06, 0.15, 0.112, 0.012], [-0.01, 0.168, 0.122, 0.012], [0.03, 0.166, 0.118, 0.008], [0.034, 0.176, 0.128, 0.006], [0.05, 0.178, 0.13, 0.004], [0.056, 0.17, 0.122, 0.004], [0.11, 0.162, 0.118, -0.002], [0.17, 0.163, 0.118, 0], [0.24, 0.17, 0.12, 0.004], [0.31, 0.18, 0.122, 0.006], [0.37, 0.188, 0.118, 0.006], [0.415, 0.186, 0.108, 0.006], [0.45, 0.168, 0.094, 0.006], [0.478, 0.13, 0.078, 0.004], [0.496, 0.085, 0.066, 0], [0.506, 0.064, 0.06, -0.002], [0.545, 0.06, 0.058, -0.01], [0.548, 0.052, 0.05, -0.01], [0.52, 0.048, 0.046, -0.008]];
  const torso = merge(skin(T.map(([y, a, b, z]) => ss(y, a, b, z)), (i, j) => (i < 4 ? TROUSER : i < 7 || i > 16 ? JACKET_D : (j === 19 && i < 17) ? '#c9ccca' : JACKET), { loop: true, caps: [true, true], crease: 1.1 }),
    skin([[0.33, 0.021], [0.345, 0.021]].map(([y, h]) => ss(y, 0.186, 0.1275, 0.006, 0.86, 26)), (i, j) => (j > 1 && j < 11 ? '#d5dadb' : null), { loop: true, flip: false, crease: 1.1 }));
  // head: neck, skull with a jaw, nose, ears; helmet with vents, visor edge and straps
  const H = [[-0.03, 0.05, 0.052, 0.004], [0.03, 0.05, 0.052, 0.002], [0.055, 0.052, 0.058, -0.008], [0.066, 0.048, 0.074, -0.018], [0.08, 0.059, 0.087, -0.013], [0.105, 0.068, 0.094, -0.008], [0.135, 0.073, 0.096, -0.004], [0.165, 0.076, 0.098, 0], [0.2, 0.077, 0.098, 0.002], [0.24, 0.068, 0.088, 0.004], [0.27, 0.04, 0.055, 0.004], [0.28, 0.01, 0.014, 0.004]];
  const hs = 22, head = [skin(H.map(([y, a, b, z]) => ss(y, a, b, z, 0.95, hs)), (i, j) => (i > 4 && j < 10 && j > 0 ? '#3a2a20' : SKIN), { loop: true, caps: [true, true], crease: 1.3 })];
  head.push(skin([[0.158, 0.004, 0.004, -0.098], [0.14, 0.008, 0.012, -0.1], [0.125, 0.0125, 0.017, -0.098], [0.117, 0.009, 0.011, -0.095]].map(([y, a, b, z]) => ss(y, a, b, z, 1, 8)), SKIN, { loop: true, caps: [true, true], crease: 1.4 }));
  for (const s of [1, -1]) {
    head.push(sphere(0.018, SKIN, s * 0.077, 0.148, 0.008, [0.45, 1.4, 0.95], 8, 6), sphere(0.0075, '#22201f', s * 0.029, 0.158, -0.0905, [1.3, 0.7, 0.5], 8, 5));
    head.push(sweep([[s * 0.081, 0.175, -0.03], [s * 0.076, 0.12, -0.02], [s * 0.045, 0.062, -0.052], [0, 0.055, -0.066]], (t) => [0.006, 0.0018], K.black, { n: 7, seg: 5, side: [0, 0, 1] }));
  }
  head.push(box(0.036, 0.004, 0.006, '#93574a', 0, 0.09, -0.1));
  const hr = [], HN = 9, HS = 28;
  for (let i = 0; i <= HN; i++) { const a = i / HN * PI / 2 * 0.985; hr.push(Array.from({ length: HS }, (_, k) => { const w = k / HS * TAU, c = Math.cos(w), s = Math.sin(w), R = Math.cos(a), low = 0.176 + (s < 0 ? 0.012 * -s : -0.028 * s), rib = 1 + 0.022 * Math.cos(c * R * 16) * Math.sin(a * 1.6); return [0.094 * c * R * rib, low + (0.312 - low) * Math.sin(a) * rib, 0.004 + (s > 0 ? 0.126 : 0.12) * s * R]; })); }
  head.push(skin([hr[0].map(([x, y, z]) => [x * 0.86, y + 0.006, z * 0.86]), ...hr], (i, j) => { if (i === 0) return K.dark; if (i === 1) return K.lime; const v = (j + 28 - 21) % 28; return (v % 4 === 1 || v % 4 === 2) && i > 2 && i < (v % 8 < 4 ? 8 : 6) ? '#2b2e31' : '#eceeec'; }, { loop: true, caps: [false, true], crease: 0.9 }));
  // legs
  const thigh = limb([[-0.07, 0.03], [-0.055, 0.062], [-0.02, 0.083], [0.03, 0.087], [0.09, 0.083], [0.16, 0.077], [0.23, 0.07], [0.3, 0.063], [0.36, 0.058], [0.4, 0.06], [0.43, 0.0585], [0.46, 0.052], [0.483, 0.036], [0.493, 0.014]], TROUSER, 18, 0.012);
  const shin = [limb([[-0.05, 0.014], [-0.04, 0.035], [-0.015, 0.053], [0.02, 0.056], [0.06, 0.056, 0.004], [0.12, 0.057, 0.01], [0.18, 0.053, 0.01], [0.25, 0.046, 0.006], [0.31, 0.043, 0.004], [0.345, 0.045, 0.002], [0.362, 0.047, 0], [0.366, 0.036, 0], [0.4, 0.034, 0.002]], (i) => (i > 10 ? '#e8e6e0' : TROUSER), 18, 0.012)];
  const S = [[0.078, 0.018, 0.415, 0.02], [0.07, 0.029, 0.385, 0.03], [0.045, 0.035, 0.372, 0.042], [0.01, 0.036, 0.37, 0.05], [-0.03, 0.037, 0.385, 0.05], [-0.07, 0.042, 0.405, 0.04], [-0.115, 0.046, 0.418, 0.034], [-0.155, 0.043, 0.424, 0.03], [-0.182, 0.032, 0.43, 0.022], [-0.196, 0.014, 0.438, 0.012]];
  const shoe = (f, c, o) => skin(S.map(f), c, { loop: true, caps: [true, true], crease: 1.0, ...o });
  shin.push(shoe(([z, w, top]) => Array.from({ length: 14 }, (_, k) => { const a = k / 14 * TAU, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(c) * Math.abs(c) ** 0.7, s > 0 ? -0.44 + (0.44 - top) * s ** 0.8 : -0.44 + 0.004 * s, z]; }), (i, j) => (j > 1 && j < 5 && i > 2 && i < 6 ? '#c9c7c1' : '#5c6b63')));
  shin.push(shoe(([z, w]) => { const e = w + 0.0035, q = z + (z > 0 ? 0.003 : -0.003); return [[e, -0.438], [e, -0.455], [e * 0.9, -0.46], [-e * 0.9, -0.46], [-e, -0.455], [-e, -0.438]].map(([x, y]) => [x, y, q]); }, SHOE, { crease: 0.6 }));
  const sh = merge(shin);
  return { torso, head: merge(head), thighL: mirrorX(thigh), shinL: mirrorX(sh), thighR: thigh, shinR: sh };
}

// ---------------------------------------------------------------- put together, for looking at and as a posing example

const mat = (g, m) => g.clone().applyMatrix4(m);
const bone = (g, A, B, roll) => { const d = B.clone().sub(A).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); return mat(g, new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1))); };
/** Middle joint of a two-bone limb from A to C (lengths a, b), bending towards `pole`. */
export function elbow(A, C, a, b, pole) {
  const d = C.clone().sub(A), L = Math.min(d.length(), (a + b) * 0.999); d.normalize(); const k = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - k * k));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return A.clone().addScaledVector(d, k).addScaledVector(p, h);
}
/** Whole bike as one geometry. arms: first-person arms; body: full rider. steer and crank in radians. */
export function assembled(arms = true, steer = 0, turn = 0.6, body = false, bike = null) {
  const p = bikeParts(), b = p.basis; let out = [p.frame, p.back], M = (...a) => new THREE.Matrix4().makeTranslation(...a), Rx = (a) => new THREE.Matrix4().makeRotationX(a), Ry = (a) => new THREE.Matrix4().makeRotationY(a);
  const F = M(...b.head).multiply(Rx(b.tilt)).multiply(Ry(steer));
  out.push(mat(p.fork, F), mat(p.frontWheel, F.clone().multiply(M(...b.axle))), mat(p.rearWheel, M(...b.rear)), mat(p.crank, M(...b.bb).multiply(Rx(turn))));
  const foot = {}; for (const s of [1, -1]) { const q = [s * b.pedalX, b.bb[1] - s * b.crankLen * Math.cos(turn), b.bb[2] - s * b.crankLen * Math.sin(turn)]; foot[s] = q; out.push(mat(p.pedal, M(...q))); }
  if (bike) out = [bike]; // the rider on a given simpler bike
  const join = (l) => (bike ? merge(l) : finish(l)); if (!arms && !body) return join(out);
  const lean = 0.2, hip = new THREE.Vector3(0, 1.005, SADDLE[2] - 0.005), torsoM = M(...hip.toArray()).multiply(Rx(-lean)), A = riderArms();
  for (const [s, k] of [[1, 'R'], [-1, 'L']]) {
    const H = F.clone().multiply(M(...b['grip' + k])).multiply(Rx(-b.tilt)).multiply(Ry(-s * b.gripSweep)), w = vec(HAND.wrist).applyMatrix4(H);
    const S = new THREE.Vector3(s * RIDER.shoulder[0], RIDER.shoulder[1], RIDER.shoulder[2]).applyMatrix4(torsoM), E = elbow(S, w, 0.30, 0.27, new THREE.Vector3(s * 0.75, -0.7, 0.25));
    out.push(bone(A['upper' + k], S, E), bone(A['lower' + k], E, w), mat(A['hand' + k], H));
  }
  if (body) {
    const B = riderBody(); out.push(mat(B.torso, torsoM), mat(B.head, torsoM.clone().multiply(M(...RIDER.neck)).multiply(Rx(lean * 0.9))));
    for (const [s, k] of [[1, 'R'], [-1, 'L']]) {
      const S = new THREE.Vector3(s * RIDER.hip[0], RIDER.hip[1], 0).applyMatrix4(M(...hip.toArray()));
      // the shin piece includes the shoe, so its end is the sole on the pedal
      const sole = new THREE.Vector3(s * 0.125, foot[s][1] + 0.014, foot[s][2] + 0.06), Kn = elbow(S, sole, 0.44, 0.46, new THREE.Vector3(s * 0.05, 0.3, -1));
      out.push(bone(B['thigh' + k], S, Kn), bone(B['shin' + k], Kn, sole));
    }
  }
  return join(out);
}
/** The rider's own view as one geometry: bar, basket, levers, gloves and forearms (for looking at; the game poses the same parts in rider.js). */
export async function firstPerson(brake = 0, steer = 0) {
  const { closeArms, BRAKE } = await import('./hands.js'), p = bikeParts(), A = closeArms(), b = p.basis, T = (...a) => new THREE.Matrix4().makeTranslation(...a), Rx = (a) => new THREE.Matrix4().makeRotationX(a), Ry = (a) => new THREE.Matrix4().makeRotationY(a), F = T(...b.head).multiply(Rx(b.tilt)).multiply(Ry(steer)), out = [mat(p.fork, F), mat(p.frontWheel, F.clone().multiply(T(...b.axle))), p.frame, p.back], tm = T(0, 1.005, SADDLE[2] - 0.005).multiply(Rx(-0.14));
  for (const [s, k] of [[1, 'R'], [-1, 'L']]) { const H = F.clone().multiply(T(...b['grip' + k])).multiply(Rx(-b.tilt)).multiply(Ry(-s * b.gripSweep)), w = vec(HAND.wrist).applyMatrix4(H), S = new THREE.Vector3(s * RIDER.shoulder[0], RIDER.shoulder[1], 0).applyMatrix4(tm), E = elbow(S, w, 0.30, 0.27, new THREE.Vector3(s * 0.75, -0.7, 0.25)), K = BRAKE.knuckle;
    out.push(bone(A['lower' + k], E, w), mat(A['hand' + k], H), mat(A['index' + k], H.clone().multiply(T(-s * K[0], K[1], K[2])).multiply(Rx(-0.15 * brake))), mat(p['lever' + k], H.clone().multiply(T(s * b.lever[0], b.lever[1], b.lever[2])).multiply(Ry(s * -0.17 * brake)))); }
  return finish(out);
}
/** Bike with the full rider on it. */
export const assembledRider = (steer = 0, turn = 0.6) => assembled(true, steer, turn, true);
