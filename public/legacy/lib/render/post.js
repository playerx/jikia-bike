// Finishing: the scene is drawn with full light range, then gets contact shade in corners, a soft glow round bright things, film contrast and a little grain.
import * as THREE from 'three'; import { env, look } from './env.js';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec4 uP; uniform vec2 uNF; // uP: 1/proj00, 1/proj11
float vz(vec2 u) { float d = textureLod(tDepth, u, 0.).x; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 vp(vec2 u) { vec2 s = vec2(textureSize(tDepth, 0)); u = (floor(u * s) + .5) / s; float z = vz(u); return vec3((u * 2. - 1.) * uP.xy * z, -z); }`;
const AO = /* glsl */`varying vec2 vUv; uniform vec2 uPx; uniform vec3 uSunV; uniform float uSunK; ${DEPTH}
void main() {
  vec3 p = vp(vUv); if (-p.z > 160.) { gl_FragColor = vec4(1., 1., 1., 1.); return; }
  vec3 r = vp(vUv + vec2(uPx.x, 0.)) - p, l = p - vp(vUv - vec2(uPx.x, 0.)), t = vp(vUv + vec2(0., uPx.y)) - p, b = p - vp(vUv - vec2(0., uPx.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  float rnd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), a = rnd * 6.2832, s = 0., R = 1.7, px = min(R / -p.z / uP.y * .5, .26); p += n * -p.z * .0012;
  const int N = 15; float w = 0.;
  for (int i = 0; i < N; i++) { float k = (float(i) + fract(rnd * 7.31 + .5)) / float(N), q = k * k * .94 + .012; a += 2.39996; vec2 o = vec2(cos(a), sin(a)) * q * px; o.x *= uPx.x / uPx.y; vec2 u = vUv + o; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue; vec3 v = vp(u) - p; float d2 = dot(v, v), f = max(0., 1. - d2 / (R * R)); s += f * f * max(0., dot(v, n) * inversesqrt(d2 + 1e-5) - .09) * (1. - .35 * k); w += 1.; }
  float ao = clamp(1. - s / max(w, 1.) * 2.9, 0., 1.); 
  // short shadows the shadow map is too coarse for: feet, tables, kerbs, window ledges
  float c = 0.; if (uSunK > .01 && -p.z < 40. && dot(n, uSunV) > .02) { float len = .10 + .012 * -p.z; for (int i = 1; i <= 8; i++) { vec3 q = p + n * .006 + uSunV * len * (float(i) - rnd * .8) / 8.; vec2 u = (q.xy / -q.z / uP.xy) * .5 + .5; float d = -q.z - vz(u); if (d > .004 + .0012 * -p.z && d < .16 + .02 * -p.z) { c = 1. - float(i) / 11.; break; } } c *= (1. - smoothstep(22., 40., -p.z)); }
  float fade = (1. - smoothstep(70., 150., -p.z)); gl_FragColor = vec4(mix(1., ao, fade), 1. - c * uSunK, 0., 1.);
}`;
const BLUR = /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir; ${DEPTH}
void main() { float z = vz(vUv), w = .2; vec2 s = textureLod(tMap, vUv, 0.).xy * w; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + uDir * float(i); float k = exp(-float(i * i) * .12) * .2 * max(0., 1. - abs(vz(u) - z) / (.02 * z + .04)); s += textureLod(tMap, u, 0.).xy * k; w += k; } gl_FragColor = vec4(s / w, 0., 1.); }`;
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst;
vec3 g(vec2 o) { vec3 c = textureLod(tMap, vUv + o * uPx, 0.).rgb; c = min(c, 24.); return uFirst > .5 ? c / (1. + dot(c, vec3(.25, .5, .25)) * .12) : c; }
void main() { vec3 a = g(vec2(-1, -1)) + g(vec2(1, -1)) + g(vec2(-1, 1)) + g(vec2(1, 1)), b = g(vec2(-2, 0)) + g(vec2(2, 0)) + g(vec2(0, -2)) + g(vec2(0, 2)); gl_FragColor = vec4(max(a * .16 + b * .06 + g(vec2(0.)) * .12, 0.), 1.); }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tMap, tLow; uniform vec2 uPx; uniform float uK;
void main() { vec3 s = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += textureLod(tLow, vUv + vec2(x, y) * uPx, 0.).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(mix(textureLod(tMap, vUv, 0.).rgb, s / 16., uK), 1.); }`;
// The eye gets used to the light: a street in the shade is shown brighter than a sunny square. Worked out once per corner of the picture.
const VEND = /* glsl */`varying vec2 vUv; flat varying float vEye; uniform float uAd;
#ifdef STREET
uniform samplerCube tIrr;
#endif
float l_(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); vEye = 1.;
#ifdef STREET
  float e = l_(textureLod(tIrr, vec3(0., 1., 0.), 0.).rgb) * .4 + .15 * (l_(textureLod(tIrr, vec3(1., 0., 0.), 0.).rgb) + l_(textureLod(tIrr, vec3(-1., 0., 0.), 0.).rgb) + l_(textureLod(tIrr, vec3(0., 0., 1.), 0.).rgb) + l_(textureLod(tIrr, vec3(0., 0., -1.), 0.).rgb));
  vEye = mix(1., clamp(pow(1.95 / max(e, .05), .75), .72, 1.95), uAd);
#endif
}`;
const FINAL = /* glsl */`varying vec2 vUv; flat varying float vEye; uniform sampler2D tMap, tAO, tBloom; uniform vec2 uPx; uniform float uExp, uGlow, uNight, uT, uAO; ${DEPTH}
vec3 aces(vec3 c) { c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main() {
  vec3 c = textureLod(tMap, vUv, 0.).rgb, m = (textureLod(tMap, vUv + vec2(uPx.x, 0.), 0.).rgb + textureLod(tMap, vUv - vec2(uPx.x, 0.), 0.).rgb + textureLod(tMap, vUv + vec2(0., uPx.y), 0.).rgb + textureLod(tMap, vUv - vec2(0., uPx.y), 0.).rgb) * .25; c = max(c + clamp((c - m) * .32, -.22 * c, .22 * c), 0.);
  if (uAO > .5) { vec2 s = textureSize(tAO, 0) == ivec2(0) ? vec2(1.) : vec2(textureSize(tAO, 0)), q = vUv * s - .5, f = fract(q); q = (floor(q) + .5) / s; float z = vz(vUv), w = 0.; vec2 a = vec2(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), u = q + o / s; float k = (mix(1. - f.x, f.x, o.x) * mix(1. - f.y, f.y, o.y) + .02) / (.01 + abs(vz(u) - z) / z); a += textureLod(tAO, u, 0.).xy * k; w += k; } a /= w;
    float lum = dot(c, vec3(.25, .6, .15)); vec3 base = clamp(c / max(lum, 1e-3), .3, 1.7); float x = mix(a.x, 1., smoothstep(.5, 3.2, lum) * .55); vec3 bounce = mix(vec3(x), vec3(pow(x, .72)), base * .5); c *= bounce * mix(vec3(1.), vec3(.42, .46, .56), (1. - a.y) * smoothstep(.12, .6, lum)); }
  c = mix(c, textureLod(tBloom, vUv, 0.).rgb, uGlow); vec2 d = vUv - .5; c *= 1. - dot(d, d) * .38;
  c *= 1. + .2 * (1. - uNight) * exp(-dot(c, vec3(.2126, .7152, .0722)) * 7.); c = aces(c * uExp * vEye / .6); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.06); c = mix(c, c * c * (3. - 2. * c), mix(.18, .22, uNight)); c += (vec3(-.004, 0., .010) * (1. - l) + vec3(.004, .002, -.003) * l) * (1. - uNight);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(c + g * .014 * (1. - .6 * l), 1.);
}`;
export class Post {
  constructor(renderer, { samples = 4, ao = true } = {}) {
    this.r = renderer; this.ao = ao; this.glow = .055; const H = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...H, depthBuffer: true, samples }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.a = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.d = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, H)); this.up = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, H));
    const D = { tDepth: { value: this.main.depthTexture }, uP: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() } }; this.D = D; const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), V = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null });
    this.mAO = M(AO, { ...D, uPx: V(), uSunV: { value: new THREE.Vector3() }, uSunK: { value: 0 } }); this.mBlur = M(BLUR, { ...D, tMap: T(), uDir: V() }); this.mDown = M(DOWN, { tMap: T(), uPx: V(), uFirst: { value: 0 } }); this.mUp = M(UP, { tMap: T(), tLow: T(), uPx: V(), uK: { value: .6 } }); this.mEnd = M(FINAL, { ...D, tMap: T(), tAO: T(), tBloom: T(), uPx: V(), uExp: { value: 1 }, uGlow: { value: .05 }, uNight: { value: 0 }, uT: { value: 0 }, uAO: { value: ao ? 1 : 0 }, tIrr: env.tIrr, uAd: { value: 0 } }); this.mEnd.vertexShader = VEND; if (look.street) this.mEnd.defines.STREET = '';
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.s.matrixAutoUpdate = false; this.c = new THREE.Camera(); this.size = new THREE.Vector2();
  }
  /** Lets the browser build all shaders side by side instead of one by one at the first picture (Safari and Firefox need seconds for that). */
  async warm(scene, cam) {
    const r = this.r, late = new Promise((ok) => setTimeout(ok, 12000)); if (!this.hot) { this.hot = true; for (const m of [this.mAO, this.mBlur, this.mDown, this.mUp, this.mEnd]) { this.q.material = m; r.setRenderTarget(m === this.mEnd ? null : this.d[0]); r.compile(this.s, this.c); } }
    r.setRenderTarget(this.main); const all = r.compileAsync(scene, cam); r.setRenderTarget(null); await Promise.race([all, late]);
  }
  fit() { const s = this.r.getDrawingBufferSize(new THREE.Vector2()); if (s.equals(this.size)) return; this.size.copy(s); this.main.setSize(s.x, s.y); const h = (n) => [Math.max(1, Math.ceil(s.x / 2 ** n)), Math.max(1, Math.ceil(s.y / 2 ** n))]; for (const a of this.a) a.setSize(...h(1)); this.d.forEach((d, i) => d.setSize(...h(i + 1))); this.up.forEach((d, i) => d.setSize(...h(i + 1))); }
  pass(m, rt) { this.q.material = m; this.r.setRenderTarget(rt); this.r.render(this.s, this.c); }
  render(scene, cam, { sun, sunK = 0, night = 0, time = 0 } = {}) {
    this.fit(); const r = this.r, auto = r.shadowMap.autoUpdate, u = (m) => m.uniforms; r.setRenderTarget(this.main); r.render(scene, cam); r.shadowMap.autoUpdate = false; const e = cam.projectionMatrix.elements; this.D.uP.value.set(1 / e[0], 1 / e[5], 0, 0); this.D.uNF.value.set(cam.near, cam.far);
    if (this.ao) { const [w, h] = [this.a[0].width, this.a[0].height]; u(this.mAO).uPx.value.set(1 / w, 1 / h); u(this.mAO).uSunK.value = sunK; if (sun) u(this.mAO).uSunV.value.copy(sun).transformDirection(cam.matrixWorldInverse); this.pass(this.mAO, this.a[0]); u(this.mBlur).tMap.value = this.a[0].texture; u(this.mBlur).uDir.value.set(1 / w, 0); this.pass(this.mBlur, this.a[1]); u(this.mBlur).tMap.value = this.a[1].texture; u(this.mBlur).uDir.value.set(0, 1 / h); this.pass(this.mBlur, this.a[0]); }
    let src = this.main; this.d.forEach((d, i) => { u(this.mDown).tMap.value = src.texture; u(this.mDown).uPx.value.set(1 / src.width, 1 / src.height); u(this.mDown).uFirst.value = i ? 0 : 1; this.pass(this.mDown, d); src = d; }); let low = this.d[5]; for (let i = 4; i >= 0; i--) { u(this.mUp).tMap.value = this.d[i].texture; u(this.mUp).tLow.value = low.texture; u(this.mUp).uPx.value.set(1 / low.width, 1 / low.height); this.pass(this.mUp, this.up[i]); low = this.up[i]; }
    const f = u(this.mEnd); f.tMap.value = this.main.texture; f.tAO.value = this.a[0].texture; f.tBloom.value = this.up[0].texture; f.uPx.value.set(1 / this.size.x, 1 / this.size.y); f.uExp.value = r.toneMappingExposure; f.uGlow.value = this.glow + night * .05; f.uNight.value = night; f.uAd.value = env.uStOn.value * (1 - night); f.uT.value = time; this.pass(this.mEnd, null); r.shadowMap.autoUpdate = auto;
  }
}
