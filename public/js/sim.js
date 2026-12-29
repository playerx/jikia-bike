// Bicycle physics and collisions at a fixed 120 steps a second. No graphics here.
import { BOUNDS } from './data.js';
import { H } from './terrain.js';
import { inPoly, polyDist } from './layout.js';
export const STEP = 1 / 120;

export class World {
  constructor(layout) {
    this.polys = layout.polys; this.cell = 6; this.grid = new Map(); this.moving = [];
    for (const s of layout.solids) this.add(s);
  }
  key(x, z) { return Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell); }
  add(s) { const k = this.key(s.x, s.z); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(s); }
  inside(x, z) { for (const b of this.polys) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(b.p, x, z)) return true; return false; }
  nearWall(x, z, r) { for (const b of this.polys) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && polyDist(x, z, b.p) < r) return true; return false; }
  // pushes a disc out of everything solid; returns the summed push
  push(x, z, r) {
    let ox = 0, oz = 0;
    for (const b of this.polys) {
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      const P = b.p; let best = 1e9, nx = 0, nz = 0;
      for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1]; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - a[0] - t * dx, ez = z - a[1] - t * dz, d = Math.hypot(ex, ez); if (d < best) { best = d; nx = ex; nz = ez; } }
      const ins = inPoly(P, x, z), l = Math.hypot(nx, nz) || 1e-6;
      if (ins) { const k = -(best + r) / l; ox += nx * k; oz += nz * k; } else if (best < r) { const k = (r - best) / l; ox += nx * k; oz += nz * k; }
      x += 0;
    }
    const hit = (s) => { const dx = x + ox - s.x, dz = z + oz - s.z, d = Math.hypot(dx, dz), q = r + s.r; if (d < q) { const k = (q - d) / (d || 1e-6); ox += dx * k; oz += dz * k; } };
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const g = this.grid.get((cx + i) * 4096 + cz + j); if (g) for (const s of g) hit(s); }
    for (const s of this.moving) hit(s);
    const B = BOUNDS, e = 5; if (x < B.x0 + e) ox += B.x0 + e - x; if (x > B.x1 - e) ox -= x - B.x1 + e; if (z < B.z0 + e) oz += B.z0 + e - z; if (z > B.z1 - e) oz -= z - B.z1 + e;
    return [ox, oz];
  }
}

export class Bike {
  constructor(x, z, yaw) { this.reset(x, z, yaw); }
  reset(x, z, yaw) { Object.assign(this, { x, z, yaw, v: 0, steer: 0, lean: 0, crank: 0, wheel: 0, bump: 0, dist: 0, grade: 0 }); }
  // input: go 0..1, brake 0..1, turn -1 (right) .. 1 (left); grip 0..1 for soft ground
  step(input, world, soft) {
    const dt = STEP, top = soft ? 4.2 : 8.6;
    let a = 0;
    if (input.go > 0) a += input.go * 3.6 * Math.max(0, 1 - Math.max(this.v, 0) / top);
    if (input.brake > 0) a -= this.v > .15 ? 8 * input.brake : (this.v > -1.3 ? 2.2 * input.brake : 0);
    const hx = -Math.sin(this.yaw), hz = -Math.cos(this.yaw); this.grade = (H(this.x + hx * .8, this.z + hz * .8) - H(this.x - hx * .8, this.z - hz * .8)) / 1.6; // up is positive
    if (Math.abs(this.v) > .2 || input.go > 0) a -= 9.81 * this.grade / Math.hypot(1, this.grade); a -= Math.max(0, this.v - 7) ** 2 * .05;
    a -= this.v * (soft ? .55 : .07) + Math.sign(this.v) * (Math.abs(this.v) > .03 ? .12 : 0);
    this.v += a * dt; if (!input.go && !input.brake && Math.abs(this.v) < .16) this.v = 0; // a foot goes down
    // steering: wide at walking pace, limited by sideways grip when fast
    const v = Math.abs(this.v), maxS = Math.min(.72, Math.atan(1.05 * 5.6 / Math.max(v * v, .6)));
    this.steer += (input.turn * maxS - this.steer) * Math.min(1, dt * 7);
    const w = this.v * Math.tan(this.steer) / 1.05; this.yaw += w * dt;
    this.lean += (Math.max(-.6, Math.min(.6, Math.atan(this.v * w / 9.81))) - this.lean) * Math.min(1, dt * 8);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), px = this.x, pz = this.z;
    this.x += fx * this.v * dt; this.z += fz * this.v * dt;
    // two discs: front wheel and saddle
    this.bump = 0;
    for (const o of [.62, -.25]) { const [ox, oz] = world.push(this.x + fx * o, this.z + fz * o, .27), l = Math.hypot(ox, oz); if (l > 1e-5) { this.x += ox; this.z += oz; const along = (ox * fx + oz * fz) / l; const loss = Math.abs(along); this.bump = Math.max(this.bump, loss * v); this.v *= 1 - Math.min(1, loss * loss * .5); const side = (ox * -fz + oz * fx) / l; if (o > 0) this.yaw -= side * Math.min(.02, l) * 1.6; } }
    const moved = Math.hypot(this.x - px, this.z - pz); this.dist += moved;
    this.wheel += this.v * dt / .34; if (input.go > 0 && this.v > -.1) this.crank += Math.max(1.2, this.v) * dt * 1.05;
  }
}

/** On foot: tank controls like the bike (go forward, brake walks back, turn), one disc against the world. phase runs π per step for the gait. */
export class Walker {
  constructor(x = 0, z = 0, yaw = 0) { this.reset(x, z, yaw); }
  reset(x, z, yaw) { Object.assign(this, { x, z, yaw, v: 0, phase: 0, dist: 0, amp: 0, run: 0, grade: 0, bump: 0, stepLen: .6 }); }
  step(input, world) {
    const dt = STEP, want = input.go * (input.run ? 4.4 : 2.0) - input.brake * 1.1;
    this.v += (want - this.v) * Math.min(1, dt * (Math.abs(want) > Math.abs(this.v) ? 7 : 10)); if (!input.go && !input.brake && Math.abs(this.v) < .05) this.v = 0;
    this.yaw += input.turn * dt * (3.0 - Math.min(1.3, Math.abs(this.v) * .3));
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); this.grade = (H(this.x + fx * .5, this.z + fz * .5) - H(this.x - fx * .5, this.z - fz * .5));
    this.x += fx * this.v * dt; this.z += fz * this.v * dt; const [ox, oz] = world.push(this.x, this.z, .3); this.x += ox; this.z += oz; this.bump = Math.hypot(ox, oz);
    const sp = Math.abs(this.v); this.dist += sp * dt; this.run += ((sp > 2.5 ? 1 : 0) - this.run) * Math.min(1, dt * 4);
const wl = Math.min(.88, .42 + .21 * sp), rl = .55 + .205 * sp; this.stepLen = wl + (rl - wl) * this.run; /* as people do: about 2.4 steps a second walking briskly, 3 running, faster means longer steps */ this.phase += Math.sign(this.v || 1) * sp * dt / this.stepLen * Math.PI; // phase runs π per step, 2π per gait cycle
    this.amp += (Math.min(1, sp / .8) - this.amp) * Math.min(1, dt * 7);
  }
}
