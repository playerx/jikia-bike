// A small picture of the street all round the rider, taken again and again: one side of a cube at a time, two cubes in turn, blended. WebGPU edition.
// Paint, glass, metal and polished stone mirror it, and an even smaller, blurred copy (tIrr) says how much light reaches each direction in the shade:
// the strip of sky between the houses, plus what sunlit walls and ground throw back. The alpha channel holds 1 / distance, so mirrors can look at the right place.
import * as THREE from 'three'; import { env } from './env.js';
import { Fn, Loop, uniform, cubeTexture, float, vec2, vec3, vec4, min, dot, normalize, cross, sqrt, sin, cos, smoothstep, mix, clamp, select, abs, uv } from 'three/tsl';
export const LAYER = 2; // objects that show in the picture: ground, houses, landmarks, water, sky. Trees and lamps get stand-ins of their own.
export class StreetLight {
  constructor(renderer, scene, { size = 256 } = {}) {
    this.r = renderer; this.scene = scene; const C = (n, mip) => new THREE.CubeRenderTarget(n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: mip });
    this.c = [C(size, true), C(size, true)]; this.irr = [C(8, false), C(8, false)]; this.cc = new THREE.CubeCamera(.35, 700, this.c[0]); this.cc.layers.set(LAYER); this.cc.coordinateSystem = renderer.coordinateSystem; this.cc.updateCoordinateSystem(); this.cc.updateMatrixWorld(true);
    this.now = 0; this.face = -1; this.fade = 1; this.wait = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.pos = new THREE.Vector3(); this.hour = -9; this.ready = false; this.jump = this.quick = 0; this.trees = new Map(); this.k = 0; this.f = 0;
    // the blurred copy: 72 looks into the street picture over the hemisphere of each direction, blended into the old one at a constant rate
    const U = this.u = { tSrc: cubeTexture(this.c[0].texture), uX: uniform(new THREE.Vector3()), uY: uniform(new THREE.Vector3()), uZ: uniform(new THREE.Vector3()), uSkyK: uniform(1), uSat: uniform(.36), uTurn: uniform(0) };
    const m = this.m = new THREE.NodeMaterial(); m.depthTest = false; m.depthWrite = false; m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.ConstantAlphaFactor; m.blendDst = THREE.OneMinusConstantAlphaFactor; m.blendSrcAlpha = THREE.ConstantAlphaFactor; m.blendDstAlpha = THREE.OneMinusConstantAlphaFactor; m.blendAlpha = 1; m.fog = false; m.name = 'irr';
    m.fragmentNode = Fn(() => { const vUv = uv(), n = normalize(U.uZ.add(U.uX.mul(vUv.x.mul(2).sub(1))).add(U.uY.mul(vUv.y.mul(2).sub(1)))), t = normalize(select(abs(n.y).lessThan(.9), cross(n, vec3(0, 1, 0)), cross(n, vec3(1, 0, 0)))), b = cross(n, t), s = vec4(0).toVar(), L = vec3(.25, .6, .15);
      Loop(72, ({ i }) => { const r2 = float(i).add(.5).div(72), a = float(i).mul(2.39996323).add(U.uTurn), r = sqrt(r2), c = U.tSrc.sample(t.mul(cos(a)).mul(r).add(b.mul(sin(a)).mul(r)).add(n.mul(sqrt(r2.oneMinus())))).level(3), sky = smoothstep(.002, .018, c.a).oneMinus(), rgb = min(c.rgb, 9), l = dot(rgb, L); s.addAssign(vec4(mix(mix(vec3(l), rgb, .62), mix(vec3(l), rgb, U.uSat).mul(U.uSkyK), sky), sky)); });
      return vec4(s.rgb.div(72).mul(3.14159265), clamp(s.a.div(72), 0, 1)); })();
    this.q = new THREE.QuadMesh(m);
    env.tSt0.value = env.tSt1.value = this.c[0].texture; env.tIrr.value = this.irr[0].texture;
  }
  /** What else shows in the picture: nothing yet in this edition (the trees of the yard are cards far away). */
  extras() {}
  shoot(face) {
    const r = this.r, to = this.c[1 - this.now], mw = this.scene.matrixWorldAutoUpdate, eye = env.uEye.value, ex = eye.x, ey = eye.y, ez = eye.z; if (face === 0) { this.cc.position.copy(this.pos); this.cc.updateMatrixWorld(true); this.at.copy(this.pos); }
    eye.copy(this.at); env.uProbe.value = 1; env.tSt0.value = env.tSt1.value = this.c[this.now].texture; this.scene.matrixWorldAutoUpdate = false; r.setRenderTarget(to, face); r.render(this.scene, this.cc.children[face]);
    r.setRenderTarget(null); this.scene.matrixWorldAutoUpdate = mw; env.uProbe.value = 0; eye.set(ex, ey, ez);
  }
  /** Blends one side of the light picture towards the newest street picture. */
  soak(face, k, src = this.now) { const r = this.r, u = this.u, d = FACES[face]; u.tSrc.value = this.c[src].texture; u.uX.value.set(...d[0]); u.uY.value.set(...d[1]); u.uZ.value.set(...d[2]); u.uSkyK.value = (this.skyK ?? 1.4) + 3.4 * env.uNight.value; u.uTurn.value = this.k * 1.7; this.m.blendAlpha = k; r.setRenderTarget(this.irr[0], face); const c = r.autoClear; r.autoClear = false; this.q.render(r); r.autoClear = c; r.setRenderTarget(null); }
  /** Everything at once: before the ride starts and after a jump. */
  all(pos, ground, hour) { this.pos.copy(pos); for (let n = 0; n < 2; n++) { for (let f = 0; f < 6; f++) this.shoot(f); this.now = 1 - this.now; for (let f = 0; f < 6; f++) this.soak(f, 1); env.uStOn.value = 1; env.uStG.value = ground; this.place(1); } this.hour = hour; this.face = -1; this.fade = 1; this.wait = 0; this.ready = true; }
  place(both) { const p = env.uSt1.value, o = env.uSt0.value; if (both) o.copy(this.at); else o.copy(p); p.copy(this.at); env.tSt0.value = both ? this.c[this.now].texture : this.c[1 - this.now].texture; env.tSt1.value = this.c[this.now].texture; env.uStMix.value = both ? 1 : 0; }
  /** Once per frame. pos = the rider's eyes, ground = height of the street there. */
  step(pos, ground, hour, dt, props) {
    if (!this.ready) return; const far = this.at.distanceTo(pos); if (far > 40) { this.extras(props); return this.all(pos, ground, hour); } env.uStG.value += (ground - env.uStG.value) * Math.min(1, dt * 2); this.f++;
    if (this.face >= 0) { if (this.f % 2 === 0) { if (this.face === 0) this.extras(props); this.shoot(this.face++); if (this.face === 6) { this.face = -1; this.now = 1 - this.now; this.fade = 0; this.place(false); if (this.jump) { this.jump--; this.quick = 14; this.wait = 9; } } } else this.soak(this.k++ % 6, .16, this.now); return; }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / .28); env.uStMix.value = this.fade * this.fade * (3 - 2 * this.fade); if (this.fade === 1) env.tSt0.value = env.tSt1.value, env.uSt0.value.copy(env.uSt1.value); }
    else if (far > .5 || Math.abs(hour - this.hour) > .01 || (this.wait += dt) > 1.5) { if (Math.abs(hour - this.hour) > .06) this.jump = 3; this.wait = 0; this.hour = hour; this.pos.copy(pos); this.face = 0; } // after a jump of the clock: three pictures in a row, so no daylight lingers in the night
    this.soak(this.k++ % 6, this.quick > 0 ? (this.quick--, .85) : .16);
  }
}
// sides of a cube picture as the graphics chip lays them out: right, up, forward
const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];
