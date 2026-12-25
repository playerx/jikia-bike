// Finishing: the scene is drawn with full light range, then gets contact shade in corners, a soft glow round bright things, film contrast and a little grain. WebGPU edition.
import * as THREE from 'three'; import { env, look } from './env.js';
import { Fn, If, Loop, Break, Continue, uniform, texture, textureSize, float, int, vec2, vec3, vec4, mix, max, min, dot, length, exp, pow, sqrt, normalize, cross, abs, fract, floor, sin, cos, clamp, smoothstep, select, step, inverseSqrt, uv, screenCoordinate, vertexStage, mat3 } from 'three/tsl';
const H = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false };
const L = vec3(.25, .6, .15), LUM = vec3(.2126, .7152, .0722);
export class Post {
  constructor(renderer, { samples = 4, ao = true } = {}) {
    this.r = renderer; this.ao = ao; this.glow = .055;
    this.main = new THREE.RenderTarget(4, 4, { ...H, depthBuffer: true, samples }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.a = [0, 1].map(() => new THREE.RenderTarget(4, 4, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.d = Array.from({ length: 6 }, () => new THREE.RenderTarget(4, 4, H)); this.up = Array.from({ length: 5 }, () => new THREE.RenderTarget(4, 4, H));
    const U = this.u = { uP: uniform(new THREE.Vector4()), uNF: uniform(new THREE.Vector2()), uPx: uniform(new THREE.Vector2()), uSunV: uniform(new THREE.Vector3()), uSunK: uniform(0), uDir: uniform(new THREE.Vector2()), uDPx: uniform(new THREE.Vector2()), uFirst: uniform(0), uUPx: uniform(new THREE.Vector2()), uK: uniform(.6), uFPx: uniform(new THREE.Vector2()), uExp: uniform(1), uGlow: uniform(.05), uNight: uniform(0), uT: uniform(0), uAO: uniform(ao ? 1 : 0), uAd: uniform(0) };
    const T = this.t = { tDepth: texture(this.main.depthTexture), tBlur: texture(this.a[0].texture), tDown: texture(this.main.texture), tUpMap: texture(this.d[0].texture), tUpLow: texture(this.d[5].texture), tMap: texture(this.main.texture), tAO: texture(this.a[0].texture), tBloom: texture(this.up[0].texture) };
    // depth to view space. uP: 1/proj00, 1/proj11
    const vz = (u) => { const d = T.tDepth.sample(u).level(0).x; return U.uNF.x.mul(U.uNF.y).div(U.uNF.y.sub(d.mul(U.uNF.y.sub(U.uNF.x)))); };
    const vp = (u0) => { const s = vec2(textureSize(T.tDepth, 0)), u = floor(u0.mul(s)).add(.5).div(s), z = vz(u); return vec3(u.mul(2).sub(1).mul(U.uP.xy).mul(z), z.negate()); };
    const M = (f) => { const m = new THREE.NodeMaterial(); m.fragmentNode = f; m.depthTest = false; m.depthWrite = false; m.toneMapped = false; m.name = 'post'; return m; };
    this.mAO = M(Fn(() => {
      const vUv = uv(), p = vp(vUv).toVar(), out = vec4(1, 1, 1, 1).toVar();
      If(p.z.negate().lessThanEqual(160), () => {
        const r = vp(vUv.add(vec2(U.uPx.x, 0))).sub(p), l = p.sub(vp(vUv.sub(vec2(U.uPx.x, 0)))), t = vp(vUv.add(vec2(0, U.uPx.y))).sub(p), b = p.sub(vp(vUv.sub(vec2(0, U.uPx.y))));
        const n = normalize(cross(select(abs(r.z).lessThan(abs(l.z)), r, l), select(abs(t.z).lessThan(abs(b.z)), t, b))).toVar();
        const rnd = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))))), a = rnd.mul(6.2832).toVar(), s = float(0).toVar(), R = float(1.7), px = min(R.div(p.z.negate()).div(U.uP.y).mul(.5), .26), w = float(0).toVar(); p.addAssign(n.mul(p.z.negate().mul(.0012)));
        Loop(15, ({ i }) => { const k = float(i).add(fract(rnd.mul(7.31).add(.5))).div(15), q = k.mul(k).mul(.94).add(.012); a.addAssign(2.39996); const o = vec2(cos(a), sin(a)).mul(q).mul(px).mul(vec2(U.uPx.x.div(U.uPx.y), 1)), u = vUv.add(o); If(u.x.lessThan(0).or(u.x.greaterThan(1)).or(u.y.lessThan(0)).or(u.y.greaterThan(1)), () => { Continue(); }); const v = vp(u).sub(p), d2 = dot(v, v), f = max(0, d2.div(R.mul(R)).oneMinus()); s.addAssign(f.mul(f).mul(max(0, dot(v, n).mul(inverseSqrt(d2.add(1e-5))).sub(.09))).mul(k.mul(-.35).add(1))); w.addAssign(1); });
        const ao = clamp(s.div(max(w, 1)).mul(2.9).oneMinus(), 0, 1);
        // short shadows the shadow map is too coarse for: feet, tables, kerbs, window ledges
        const c = float(0).toVar(); If(U.uSunK.greaterThan(.01).and(p.z.negate().lessThan(40)).and(dot(n, U.uSunV).greaterThan(.02)), () => { const len = p.z.negate().mul(.012).add(.10); Loop({ start: 1, end: 9 }, ({ i }) => { const q = p.add(n.mul(.006)).add(U.uSunV.mul(len).mul(float(i).sub(rnd.mul(.8))).div(8)), u = q.xy.div(q.z.negate()).div(U.uP.xy).mul(.5).add(.5), d = q.z.negate().sub(vz(u)); If(d.greaterThan(p.z.negate().mul(.0012).add(.004)).and(d.lessThan(p.z.negate().mul(.02).add(.16))), () => { c.assign(float(i).div(11).oneMinus()); Break(); }); }); c.mulAssign(smoothstep(22, 40, p.z.negate()).oneMinus()); });
        const fade = smoothstep(70, 150, p.z.negate()).oneMinus(); out.assign(vec4(mix(1, ao, fade), c.mul(U.uSunK).oneMinus(), 0, 1));
      });
      return out;
    })());
    this.mBlur = M(Fn(() => { const vUv = uv(), z = vz(vUv), w = float(.2).toVar(), s = T.tBlur.sample(vUv).level(0).xy.mul(w).toVar(); Loop({ start: -3, end: 4 }, ({ i }) => { If(int(i).equal(0), () => { Continue(); }); const u = vUv.add(U.uDir.mul(float(i))), k = exp(float(i).mul(float(i)).mul(-.12)).mul(.2).mul(max(0, abs(vz(u).sub(z)).div(z.mul(.02).add(.04)).oneMinus())); s.addAssign(T.tBlur.sample(u).level(0).xy.mul(k)); w.addAssign(k); }); return vec4(s.div(w), 0, 1); })());
    this.mDown = M(Fn(() => { const vUv = uv(), g = (o) => { const c = min(T.tDown.sample(vUv.add(vec2(...o).mul(U.uDPx))).level(0).rgb, 24); return select(U.uFirst.greaterThan(.5), c.div(dot(c, vec3(.25, .5, .25)).mul(.12).add(1)), c); }; const a = g([-1, -1]).add(g([1, -1])).add(g([-1, 1])).add(g([1, 1])), b = g([-2, 0]).add(g([2, 0])).add(g([0, -2])).add(g([0, 2])); return vec4(max(a.mul(.16).add(b.mul(.06)).add(g([0, 0]).mul(.12)), 0), 1); })());
    this.mUp = M(Fn(() => { const vUv = uv(), s = vec3(0).toVar(); for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) s.addAssign(T.tUpLow.sample(vUv.add(vec2(x, y).mul(U.uUPx))).level(0).rgb.mul((x === 0 ? 2 : 1) * (y === 0 ? 2 : 1))); return vec4(mix(T.tUpMap.sample(vUv).level(0).rgb, s.div(16), U.uK), 1); })());
    // The eye gets used to the light: a street in the shade is shown brighter than a sunny square. Worked out once per corner of the picture.
    const l_ = (c) => dot(c, L), irr = (d) => l_(env.tIrr.sample(vec3(...d)).level(0).rgb);
    const vEye = look.street ? vertexStage(mix(1, clamp(pow(float(1.95).div(max(irr([0, 1, 0]).mul(.4).add(irr([1, 0, 0]).add(irr([-1, 0, 0])).add(irr([0, 0, 1])).add(irr([0, 0, -1])).mul(.15)), .05)), .75), .72, 1.95), U.uAd)) : float(1);
    const M3 = (...v) => mat3(new THREE.Matrix3().fromArray(v)); // column-major, as a GLSL literal (TSL's mat3(numbers) goes through Matrix3.set, which is row-major)
    const ACES_IN = M3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), ACES_OUT = M3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
    const aces = (c0) => { const c = ACES_IN.mul(c0), d = c.mul(c.add(.0245786)).sub(.000090537).div(c.mul(c.mul(.983729).add(.4329510)).add(.238081)); return clamp(ACES_OUT.mul(d), 0, 1); };
    this.mEnd = M(Fn(() => {
      const vUv = uv(), tm = (u) => T.tMap.sample(u).level(0).rgb, c0 = tm(vUv), m = tm(vUv.add(vec2(U.uFPx.x, 0))).add(tm(vUv.sub(vec2(U.uFPx.x, 0)))).add(tm(vUv.add(vec2(0, U.uFPx.y)))).add(tm(vUv.sub(vec2(0, U.uFPx.y)))).mul(.25), c = max(c0.add(clamp(c0.sub(m).mul(.32), c0.mul(-.22), c0.mul(.22))), 0).toVar();
      If(U.uAO.greaterThan(.5), () => { const s = vec2(textureSize(T.tAO, 0)), q0 = vUv.mul(s).sub(.5), f = fract(q0), q = floor(q0).add(.5).div(s), z = vz(vUv), w = float(0).toVar(), a = vec2(0).toVar(); for (let i = 0; i < 4; i++) { const o = vec2(i & 1, i >> 1), u = q.add(o.div(s)), k = mix(f.x.oneMinus(), f.x, o.x).mul(mix(f.y.oneMinus(), f.y, o.y)).add(.02).div(abs(vz(u).sub(z)).div(z).add(.01)); a.addAssign(T.tAO.sample(u).level(0).xy.mul(k)); w.addAssign(k); } a.divAssign(w);
        const lum = dot(c, L), base = clamp(c.div(max(lum, 1e-3)), .3, 1.7), x = mix(a.x, 1, smoothstep(.5, 3.2, lum).mul(.55)), bounce = mix(vec3(x), vec3(pow(x, .72)), base.mul(.5)); c.mulAssign(bounce.mul(mix(vec3(1), vec3(.42, .46, .56), a.y.oneMinus().mul(smoothstep(.12, .6, lum))))); });
      c.assign(mix(c, T.tBloom.sample(vUv).level(0).rgb, U.uGlow)); const d = vUv.sub(.5); c.mulAssign(dot(d, d).mul(.38).oneMinus());
      c.mulAssign(exp(dot(c, LUM).mul(-7)).mul(.2).mul(U.uNight.oneMinus()).add(1)); c.assign(aces(c.mul(U.uExp).mul(vEye).div(.6))); const l = dot(c, LUM); c.assign(mix(vec3(l), c, 1.06)); c.assign(mix(c, c.mul(c).mul(c.mul(-2).add(3)), mix(.18, .22, U.uNight))); c.addAssign(vec3(-.004, 0, .010).mul(l.oneMinus()).add(vec3(.004, .002, -.003).mul(l)).mul(U.uNight.oneMinus()));
      c.assign(mix(c.mul(12.92), pow(max(c, 1e-5), vec3(1 / 2.4)).mul(1.055).sub(.055), step(.0031308, c))); const g = fract(sin(dot(screenCoordinate.xy.add(fract(U.uT).mul(61)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5); return vec4(c.add(g.mul(.014).mul(l.mul(-.6).add(1))), 1);
    })());
    this.q = new THREE.QuadMesh(this.mEnd); this.size = new THREE.Vector2(); this.screen = null; // a render target instead of the canvas, for tests
  }
  /** Builds all shaders before the first picture. */
  async warm(scene, cam) {
    const r = this.r, late = new Promise((ok) => setTimeout(ok, 12000)), culled = []; scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }); // everything, not only what the first camera sees: a pipeline built later stalls the picture
    r.setRenderTarget(this.main); const all = r.compileAsync(scene, cam); r.setRenderTarget(null); await Promise.race([all, late]); for (const o of culled) o.frustumCulled = true;
  }
  fit() { const s = this.r.getDrawingBufferSize(new THREE.Vector2()); if (s.equals(this.size)) return; this.size.copy(s); this.main.setSize(s.x, s.y); const h = (n) => [Math.max(1, Math.ceil(s.x / 2 ** n)), Math.max(1, Math.ceil(s.y / 2 ** n))]; for (const a of this.a) a.setSize(...h(1)); this.d.forEach((d, i) => d.setSize(...h(i + 1))); this.up.forEach((d, i) => d.setSize(...h(i + 1))); }
  pass(m, rt) { this.q.material = m; this.r.setRenderTarget(rt); this.q.render(this.r); }
  render(scene, cam, { sun, sunK = 0, night = 0, time = 0 } = {}) {
    this.fit(); const r = this.r, U = this.u, T = this.t; r.setRenderTarget(this.main); r.render(scene, cam); const e = cam.projectionMatrix.elements; U.uP.value.set(1 / e[0], 1 / e[5], 0, 0); U.uNF.value.set(cam.near, cam.far);
    if (this.ao) { const [w, h] = [this.a[0].width, this.a[0].height]; U.uPx.value.set(1 / w, 1 / h); U.uSunK.value = sunK; if (sun) U.uSunV.value.copy(sun).transformDirection(cam.matrixWorldInverse); this.pass(this.mAO, this.a[0]); T.tBlur.value = this.a[0].texture; U.uDir.value.set(1 / w, 0); this.pass(this.mBlur, this.a[1]); T.tBlur.value = this.a[1].texture; U.uDir.value.set(0, 1 / h); this.pass(this.mBlur, this.a[0]); }
    let src = this.main; this.d.forEach((d, i) => { T.tDown.value = src.texture; U.uDPx.value.set(1 / src.width, 1 / src.height); U.uFirst.value = i ? 0 : 1; this.pass(this.mDown, d); src = d; }); let low = this.d[5]; for (let i = 4; i >= 0; i--) { T.tUpMap.value = this.d[i].texture; T.tUpLow.value = low.texture; U.uUPx.value.set(1 / low.width, 1 / low.height); this.pass(this.mUp, this.up[i]); low = this.up[i]; }
    T.tMap.value = this.main.texture; T.tAO.value = this.a[0].texture; T.tBloom.value = this.up[0].texture; U.uFPx.value.set(1 / this.size.x, 1 / this.size.y); U.uExp.value = r.toneMappingExposure; U.uGlow.value = this.glow + night * .05; U.uNight.value = night; U.uAd.value = env.uStOn.value * (1 - night); U.uT.value = time; this.pass(this.mEnd, this.screen);
  }
}
