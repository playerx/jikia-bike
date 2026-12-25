// A small picture of the street all round the rider, taken again and again: one side of a cube at a time, two cubes in turn, blended.
// Paint, glass, metal and polished stone mirror it, and an even smaller, blurred copy (tIrr) says how much light reaches each direction in the shade:
// the strip of sky between the houses, plus what sunlit walls and ground throw back. The alpha channel holds 1 / distance, so mirrors can look at the right place.
import * as THREE from 'three'; import { env } from './env.js';
export const LAYER = 2; // objects that show in the picture: ground, houses, landmarks, water, sky. Trees and lamps get stand-ins of their own.
const IRR = /* glsl */`varying vec2 vUv; uniform samplerCube tSrc; uniform vec3 uX, uY, uZ; uniform float uSkyK, uSat, uTurn;
void main() { vec3 n = normalize(uZ + uX * (vUv.x * 2. - 1.) + uY * (vUv.y * 2. - 1.)), t = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))), b = cross(n, t); vec4 s = vec4(0.);
  for (int i = 0; i < 72; i++) { float r2 = (float(i) + .5) / 72., a = float(i) * 2.39996323 + uTurn, r = sqrt(r2); vec4 c = textureLod(tSrc, t * cos(a) * r + b * sin(a) * r + n * sqrt(1. - r2), 3.); float sky = 1. - smoothstep(.002, .018, c.a); c.rgb = min(c.rgb, 9.); c.rgb = mix(mix(vec3(dot(c.rgb, vec3(.25, .6, .15))), c.rgb, .62), mix(vec3(dot(c.rgb, vec3(.25, .6, .15))), c.rgb, uSat) * uSkyK, sky); s += vec4(c.rgb, sky); }
  gl_FragColor = vec4(s.rgb / 72. * 3.14159265, s.a / 72.); gl_FragColor.a = clamp(gl_FragColor.a, 0., 1.); }`;
export class StreetLight {
  constructor(renderer, scene, { size = 256 } = {}) {
    this.r = renderer; this.scene = scene; const C = (n, mip) => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: mip });
    this.c = [C(size, true), C(size, true)]; this.irr = [C(8, false), C(8, false)]; this.cc = new THREE.CubeCamera(.35, 700, this.c[0]); this.cc.layers.set(LAYER); this.cc.coordinateSystem = renderer.coordinateSystem; this.cc.updateCoordinateSystem(); this.cc.updateMatrixWorld(true);
    this.now = 0; this.face = -1; this.fade = 1; this.wait = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.pos = new THREE.Vector3(); this.hour = -9; this.ready = false; this.jump = this.quick = 0; this.trees = new Map(); this.k = 0; this.f = 0;
    this.m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: IRR, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1, uniforms: { tSrc: { value: null }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uZ: { value: new THREE.Vector3() }, uSkyK: { value: 1 }, uSat: { value: .36 }, uTurn: { value: 0 } } });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.cam = new THREE.Camera();
    env.tSt0.value = env.tSt1.value = this.c[0].texture; env.tIrr.value = this.irr[0].texture;
  }
  /** What else shows in the picture: trees near the rider as cards, street lamps as bright dots. props belongs to others, so everything here is optional. */
  extras(props) {
    if (!this.lamps && props.gg) { this.lamps = new THREE.Points(props.gg, new THREE.ShaderMaterial({ uniforms: { uNight: env.uNight, uCol: env.uLampCol }, vertexShader: 'void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(70. / max(-p.z, .1), 1.5, 14.); }', fragmentShader: 'uniform vec3 uCol; uniform float uNight; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(uCol * (6. + 12. * smoothstep(0., .6, 1. - d)) * uNight, .05); }' })); this.lamps.frustumCulled = false; this.lamps.layers.set(LAYER); this.scene.add(this.lamps); }
    if (this.lamps) this.lamps.visible = env.uNight.value > .05; const real = props.real; if (!real?.t || !real.R?.trees) return;
    for (const [k, t] of Object.entries(real.t)) for (const v of [0, 1]) { const card = real.R.trees[k]?.far?.[v], near = t.mid?.[v], u = card?.material?.userData?.u?.uFade; if (!card || !near?.mx || !u) continue; let o = this.trees.get(k + v); if (!o) { o = new THREE.InstancedMesh(card.geometry, card.material, 1); o.frustumCulled = false; o.layers.set(LAYER); o.matrixAutoUpdate = false; o.userData.u = u; this.trees.set(k + v, o); this.scene.add(o); } o.instanceMatrix = near.mx; o.count = near.n; o.visible = near.n > 0; }
  }
  shoot(face) {
    const r = this.r, to = this.c[1 - this.now], T = to.texture, a = r.shadowMap.autoUpdate, mw = this.scene.matrixWorldAutoUpdate, eye = env.uEye.value, ex = eye.x, ey = eye.y, ez = eye.z, keep = []; if (face === 0) { this.cc.position.copy(this.pos); this.cc.updateMatrixWorld(true); this.at.copy(this.pos); }
    for (const o of this.trees.values()) { keep.push(o.userData.u.value.clone()); o.userData.u.value.set(-2, -1, 1e7, 1e7 + 1); } eye.copy(this.at); env.uProbe.value = 1; env.tSt0.value = env.tSt1.value = this.c[this.now].texture; T.mipmapsAutoUpdate = face === 5; r.shadowMap.autoUpdate = false; this.scene.matrixWorldAutoUpdate = false; r.setRenderTarget(to, face); r.render(this.scene, this.cc.children[face]);
    r.setRenderTarget(null); r.shadowMap.autoUpdate = a; this.scene.matrixWorldAutoUpdate = mw; env.uProbe.value = 0; eye.set(ex, ey, ez); let i = 0; for (const o of this.trees.values()) o.userData.u.value.copy(keep[i++]);
  }
  /** Blends one side of the light picture towards the newest street picture. */
  soak(face, k, src = this.now) { const r = this.r, u = this.m.uniforms, d = FACES[face]; u.tSrc.value = this.c[src].texture; u.uX.value.set(...d[0]); u.uY.value.set(...d[1]); u.uZ.value.set(...d[2]); u.uSkyK.value = (this.skyK ?? 1.4) + 3.4 * env.uNight.value; u.uTurn.value = this.k * 1.7; this.m.blendAlpha = k; r.setRenderTarget(this.irr[0], face); const c = r.autoClear; r.autoClear = false; r.render(this.s, this.cam); r.autoClear = c; r.setRenderTarget(null); }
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
