// Turns the traced map into placements (cars, trees, lamps, props) and collision shapes.
// Pure data, no graphics: the robot test runs this file and sim.js outside the browser.
import { BLOCKS, OTHERS, ROADS, AREAS, COURTS, PATHS, BOUNDS, START, LAP, PLACES, PLAY, TABLES, FENCES, BEDS, SHELTER, HOOPS } from './data.js';
import { PITS3 } from './terrain.js';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
export const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
export const lineDist = (x, z, p) => { let d = 1e9; for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, z, p[i - 1], p[i])); return d; };
export const polyDist = (x, z, p) => inPoly(p, x, z) ? 0 : Math.min(...p.map((a, i) => segDist(x, z, a, p[(i + 1) % p.length])));
export const centroid = (p) => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];
// walk a polyline, calling fn(x, z, dirx, dirz, s) every step metres
export function walk(p, step, start, fn) { let s = start, base = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dz); if (!L) continue; while (s <= base + L) { const t = (s - base) / L; fn(p[i - 1][0] + dx * t, p[i - 1][1] + dz * t, dx / L, dz / L, s); s += step; } base += L; } return base; }

const SOLID = [...BLOCKS, ...OTHERS], KEEP_OUT = [...SOLID, ...PITS3]; // nothing is placed in the sunken walkways, but the bike may ride down into them
export const buildDist = (x, z) => { let d = 1e9; for (const b of KEEP_OUT) { d = Math.min(d, polyDist(x, z, b.p)); if (d === 0) return 0; } return d; };
const roadGap = (x, z, skip) => { let d = 1e9; for (const r of ROADS) if (r !== skip) d = Math.min(d, lineDist(x, z, r.p) - r.w / 2); return d; };
const pathGap = (x, z) => { let d = 1e9; for (const p of PATHS) d = Math.min(d, lineDist(x, z, p)); return d; };
const inBounds = (x, z, m = 0) => x > BOUNDS.x0 + m && x < BOUNDS.x1 - m && z > BOUNDS.z0 + m && z < BOUNDS.z1 - m;

export function makeLayout() {
  const R = rng(1343), cars = [], trees = [], lamps = [], shrubs = [], benches = [], tufts = [];
  const near = (list, x, z, d) => list.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < d * d);
  const keyPts = [[START.x, START.z], ...LAP, ...PLACES.map(p => p.at)];
  const keyFar = (x, z, d) => keyPts.every(k => Math.hypot(k[0] - x, k[1] - z) > d);

  // parked cars along the inner streets, with a gap every few cars
  for (const r of ROADS) if (r.park) for (const side of [-1, 1]) {
    if (!r.park[side < 0 ? 0 : 1]) continue;
    let k = 0;
    walk(r.p, 5.7, 5, (x, z, dx, dz) => {
      k++; if (k % 5 === 0 || R() < .16) return;
      const o = r.w / 2 + 1.05, cx = x - dz * o * side, cz = z + dx * o * side;
      if (!inBounds(cx, cz, 6)) return;
      const ends = [-2.1, 0, 2.1].map(t => [cx + dx * t, cz + dz * t]);
      if (ends.some(([a, b]) => buildDist(a, b) < 1.25 || roadGap(a, b, r) < 1.3 || pathGap(a, b) < 2.2) || !keyFar(cx, cz, 4.5) || near(cars, cx, cz, 4.7)) return;
      cars.push({ x: cx, z: cz, yaw: Math.atan2(-dx, -dz) + (R() < .4 ? Math.PI : 0), k: R() });
    });
  }
  // open car park west of blocks 3/17 and 3/18: rows across
  const lot = AREAS[0].p;
  for (const row of [[[535, 98], [512, 285]], [[475, 98], [440, 325]], [[405, 100], [378, 325]]]) {
    const w = (q) => [(q[0] - 697) * .2558, (q[1] - 456) * .2558], a = w(row[0]), b = w(row[1]);
    walk([a, b], 2.75, 1, (x, z, dx, dz) => {
      if (R() < .22) return; const yaw = Math.atan2(-dx, -dz) + Math.PI / 2;
      const px = -dz, pz = dx;
      if ([-2, 0, 2].some(t => roadGap(x + px * t * .95, z + pz * t * .95) < .02 || !inPoly(lot, x + px * t * .7, z + pz * t * .7))) return;
      cars.push({ x, z, yaw: yaw + (R() < .5 ? Math.PI : 0), k: R() });
    });
  }

  const props = [...PLAY.map(p => [...p.at, 6]), ...TABLES.map(p => [...p, 2.4]), [...SHELTER, 5]];
  const free = (x, z, d) => props.every(p => Math.hypot(p[0] - x, p[1] - z) > p[2]) && !AREAS.some(a => a.s === 'soil' && inPoly(a.p, x, z)) && inBounds(x, z, 2) && buildDist(x, z) > d && roadGap(x, z) > .7 && pathGap(x, z) > 1.7 && COURTS.every(c => polyDist(x, z, c.p) > 1.2) && !cars.some(c => Math.hypot(c.x - x, c.z - z) < 3) && keyFar(x, z, 3.2);
  // street trees and lamps on the inner pavements
  for (const r of ROADS) if (['main', 'north', 'polit', 'west'].includes(r.n)) for (const side of [-1, 1]) {
    const o = r.n === 'main' ? r.w / 2 + 2.9 : r.n === 'north' ? r.w / 2 + 2.75 : r.w / 2 + 1.7;
    walk(r.p, 11, side > 0 ? 6 : 9, (x, z, dx, dz) => { const X = x - dz * o * side, Z = z + dx * o * side; if (buildDist(X, Z) > 1.6 && inBounds(X, Z, 2) && roadGap(X, Z, r) > .8 && pathGap(X, Z) > 1.3 && keyFar(X, Z, 3)) trees.push({ x: X, z: Z, t: r.n === 'polit' ? 1 : 2, s: r.n === 'polit' ? .95 + R() * .4 : .5 + R() * .22, r: R() * 6.3 }); });
    walk(r.p, 24, side > 0 ? 12.5 : 23, (x, z, dx, dz) => { const X = x - dz * o * side, Z = z + dx * o * side; if (buildDist(X, Z) > .8 && inBounds(X, Z, 2) && roadGap(X, Z, r) > .6 && pathGap(X, Z) > 1 && !near(trees, X, Z, 1.6)) lamps.push({ x: X, z: Z }); });
  }
  for (const p of PATHS) walk(p, 21, 8, (x, z, dx, dz) => { const X = x - dz * 1.7, Z = z + dx * 1.7; if (buildDist(X, Z) > 1.2 && roadGap(X, Z) > .8 && pathGap(X, Z) > 1.25 && !near(lamps, X, Z, 12) && !cars.some(c => Math.hypot(c.x - X, c.z - Z) < 2.6) && COURTS.every(c => polyDist(X, Z, c.p) > .6)) lamps.push({ x: X, z: Z }); });
  for (const p of PATHS) walk(p, 17, 11, (x, z, dx, dz) => { const X = x + dz * 1.9, Z = z - dx * 1.9; if (AREAS.some(a => a.s === 'grass' && inPoly(a.p, X, Z)) && buildDist(X, Z) > 2.5 && roadGap(X, Z) > 1 && pathGap(X, Z) > 1.6 && !near(lamps, X, Z, 1.8) && COURTS.every(c => polyDist(X, Z, c.p) > 1)) benches.push({ x: X, z: Z, yaw: Math.atan2(-dz, dx) }); });

  // trees, bushes and grass tufts inside the green areas
  for (const a of AREAS) if (a.s === 'grass') {
    const xs = a.p.map(p => p[0]), zs = a.p.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), area = (x1 - x0) * (z1 - z0);
    for (let i = 0; i < area * .11 * a.dens; i++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!inPoly(a.p, x, z) || !free(x, z, 3) || near(trees, x, z, a.wood ? 4.6 : 6.4) || near(lamps, x, z, 1.5) || near(benches, x, z, 1.8)) continue; const con = R() < (a.wood ? .5 : .28); trees.push({ x, z, t: con ? 0 : R() < .6 ? 1 : 2, s: con ? .75 + R() * .6 : .7 + R() * .5, r: R() * 6.3 }); }
    for (let i = 0; i < area * .035; i++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!inPoly(a.p, x, z) || !free(x, z, 1.2) || near(trees, x, z, 1) || near(benches, x, z, 1.4)) continue; shrubs.push({ x, z, s: .45 + R() * .5, r: R() * 6.3, k: R() }); }
    for (let i = 0; i < area * 1.5; i++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!inPoly(a.p, x, z) || roadGap(x, z) < .3 || COURTS.some(c => inPoly(c.p, x, z)) || AREAS.some(b => b.s === 'sand' && inPoly(b.p, x, z)) || pathGap(x, z) < 1.15) continue; tufts.push({ x, z, s: .6 + R() * .8, r: R() * 6.3 }); }
  }
  // planted strip under the courtyard walls
  for (const b of BLOCKS) if (!b.low) b.p.forEach((q, i) => {
    const e = b.p[(i + 1) % 4], c = centroid(b.p), L = Math.hypot(e[0] - q[0], e[1] - q[1]); let nx = (e[1] - q[1]) / L, nz = -(e[0] - q[0]) / L; if ((q[0] - c[0]) * nx + (q[1] - c[1]) * nz < 0) { nx = -nx; nz = -nz; }
    walk([q, e], 1.7, 1, (x, z) => { const X = x + nx * .75, Z = z + nz * .75; if (R() < .45 && roadGap(X, Z) > .5 && pathGap(X, Z) > 1.5 && AREAS.some(a => a.s === 'grass' && polyDist(X, Z, a.p) < 1.5) && buildDist(X, Z) > .5) shrubs.push({ x: X, z: Z, s: .45 + R() * .45, r: R() * 6.3, k: R(), wall: 1 }); });
  });

  // ---- collision shapes
  const solids = [];
  const circle = (x, z, r) => solids.push({ x, z, r });
  for (const c of cars) for (const t of [-1.45, 0, 1.45]) circle(c.x - Math.sin(c.yaw) * t, c.z - Math.cos(c.yaw) * t, .92);
  for (const t of trees) circle(t.x, t.z, t.t === 2 ? .14 : .24);
  for (const l of lamps) circle(l.x, l.z, .1);
  for (const b of benches) for (const t of [-.6, 0, .6]) circle(b.x + Math.cos(b.yaw) * t, b.z - Math.sin(b.yaw) * t, .3);
  for (const f of FENCES) for (let i = 1; i < f.p.length; i++) walk([f.p[i - 1], f.p[i]], .4, 0, (x, z) => circle(x, z, .08));
  // sunken walkways: the retaining wall, the dead end beside the stairs and the edge of the stairs
  for (const q of PITS3) { const P = (s, d) => [q.a[0] + q.t[0] * s + q.n[0] * d, q.a[1] + q.t[1] * s + q.n[1] * d]; walk([P(0, q.W - .1), P(q.L, q.W - .1)], .4, 0, (x, z) => circle(x, z, .1)); for (const e of q.ends) { walk([P(e.s, .1), P(e.s, 1.25)], .35, 0, (x, z) => circle(x, z, .1)); walk([P(e.s + e.dir * .3, 1.3), P(e.s + e.dir * (e.len - .2), 1.3)], .4, 0, (x, z) => circle(x, z, .08)); } }
  for (const p of PLAY) for (const [a, b, r] of [[-2, 0, 1.1], [-.4, 0, .45], [2, -1, .15], [2, 1, .15], [3.6, -1, .15], [3.6, 1, .15]]) circle(p.at[0] + a * Math.cos(p.yaw) + b * Math.sin(p.yaw), p.at[1] - a * Math.sin(p.yaw) + b * Math.cos(p.yaw), r);
  for (const t of TABLES) circle(t[0], t[1], .9);
  for (const b of BEDS) circle(b[0], b[1], .9);
  for (const h of HOOPS) circle(h.at[0], h.at[1], .12);
  for (const t of [-1.6, 0, 1.6]) circle(SHELTER[0] + t, SHELTER[1] - .5 + t * .15, .4);
  const polys = SOLID.map(b => { const xs = b.p.map(p => p[0]), zs = b.p.map(p => p[1]); return { p: b.p, x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs) - 1, z1: Math.max(...zs) + 1 }; });
  return { cars, trees, lamps, shrubs, benches, tufts, solids, polys };
}
