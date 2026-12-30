// Sky, sun and moon for Lisbon on a June day. Colours are set by the sun's height; the environment light is taken from this same sky. WebGPU edition.
import * as THREE from 'three'; import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'; import { env, sunFilter, tn, fbm5 } from './env.js'; import { LAYER } from './street_light.js'; import { clamp, smooth } from '../util.js';
import { Fn, If, uniform, texture, float, vec2, vec3, vec4, mix, max, min, dot, length, exp, pow, smoothstep, step, clamp as tclamp, fract, floor, sin, asin, atan, normalize, varying, positionLocal, modelViewMatrix, cameraProjectionMatrix, mat3, select } from 'three/tsl';
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), LAT = 41.72 * Math.PI / 180, DEC = -6 * Math.PI / 180;
// sun height (degrees), zenith, horizon, glow round the sun, sunlight, its strength
const KEY = [[-18, C('#060a18', .8), C('#141a30', .9), C('#0b1020', 0), C('#8fa8d8'), 0], [-9, C('#0c1638', 1), C('#30345a', 1), C('#5a3040', .5), C('#8fa8d8'), 0], [-3, C('#1b3068', .9), C('#ae7f8a', .78), C('#ff7038', 1.1), C('#ff7030'), 0], [2, C('#4468a4', 1), C('#efae88', 1.05), C('#ff9440', 1.7), C('#ff7a38'), 2.4], [9, C('#4a7dbd', 1.1), C('#f4d2ae', 1.15), C('#ffb868', 1.5), C('#ffac62'), 5], [22, C('#4383c9', 1.15), C('#ebe4d6', 1.2), C('#ffdca8', 1), C('#ffd29a'), 6.4], [40, C('#3a7dcc', 1.2), C('#d3e3ee', 1.25), C('#fff0d8', .8), C('#ffe6c4'), 6.8], [75, C('#3376ca', 1.2), C('#cbe0f2', 1.3), C('#fff6ea', .8), C('#fff2de'), 6.9]];
export function sunAt(hour) { const H = (hour - 12.8) * 15 * Math.PI / 180, sh = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H), el = Math.asin(sh); const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DEC) * Math.cos(LAT)) + Math.PI; return { el, az, dir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)) }; }

const L3 = vec3(.25, .6, .15), hash = (p0) => { const p = fract(p0.mul(vec2(123.34, 345.45))).toVar(); p.addAssign(dot(p, p.add(34.3))); return fract(p.x.mul(p.y)); };
/** The sky as a function of the view direction. U: uniform nodes, disc: 1 for the dome, 0 for the picture the lighting is taken from. */
function skyColor(U, disc, far) {
  const photo = (d, s) => { const e = asin(tclamp(d.y, 0, 1)).mul(57.2958), a = atan(d.z, d.x).sub(atan(s.z, s.x)), x = fract(a.div(6.28318).add(.5)), o = vec3(0).toVar(), w0 = smoothstep(6, 17, U.uEl).oneMinus(), w2 = smoothstep(24, 46, U.uEl), E = tclamp(U.uEl, 2, 80);
    [[w0, 6.1], [w0.add(w2).oneMinus(), 19.1], [w2, 49.8]].forEach(([w, h], i) => { If(w.greaterThanEqual(.004), () => { const y = select(e.lessThan(E), e.mul(h).div(E), e.sub(E).mul(90 - h).div(E.negate().add(90)).add(h)), c = U.tSky.sample(vec2(x, tclamp(y.div(90), .004, .994).add(2 - i).div(3))).level(0).rgb; o.addAssign(w.mul(c).div(max(c.oneMinus(), .02))); }); }); return o; };
  return Fn(() => {
    const d = normalize(varying(positionLocal)), y = max(d.y, 0), sd = max(dot(d, U.uSunD), 0), hor = U.hor, zen = U.zen, glow = U.glow, sunC = U.sunC, night = U.night, uT = U.uT;
    const c = mix(hor, zen, exp(y.mul(-4.2)).oneMinus()).toVar(); c.assign(mix(c, zen.mul(.82), smoothstep(.4, 1, y))); c.addAssign(glow.mul(pow(sd, 5).mul(.28).mul(y.mul(-.6).add(1)).add(pow(sd, 48).mul(.55))));
    If(U.uPh.greaterThan(.01).and(d.y.greaterThan(-.02)), () => { const q = photo(d, U.uSunD).toVar(); { const l = dot(q, L3), e = smoothstep(4, 24, U.uEl); q.assign(max(mix(vec3(l), q, e.mul(.34).add(1)), 0).mul(mix(vec3(1), mix(vec3(.80, .95, 1.08), vec3(1), pow(sd, 6).mul(.6)), e))); } /* the photographs are pale; a June sky in Lisbon is not */ q.assign(mix(q, q.mul(hor).div(max(dot(hor, vec3(.33)), .01)), smoothstep(4, 20, U.uEl).oneMinus().mul(.55))); c.assign(mix(c, q.mul(.92).add(glow.mul(pow(sd, 40).mul(.6).add(pow(sd, 420).mul(1.6)))).add(sunC.mul(pow(sd, 2600)).mul(3 * disc)), U.uPh)); });
    If(night.greaterThan(.1), () => { const q = d.xz.div(d.y.add(.35)).mul(95), g = floor(q), o = fract(q).sub(.5).sub(vec2(hash(g.add(7)), hash(g.add(13))).sub(.5).mul(.6)), s = hash(g); c.addAssign(vec3(.9, .95, 1).mul(step(.955, s)).mul(pow(hash(g.add(3)), 4).mul(1.3).add(.25)).mul(smoothstep(.02, .14, length(o)).oneMinus()).mul(smoothstep(.02, .3, d.y)).mul(night).mul(sin(uT.mul(3).add(s.mul(900))).mul(.25).add(.75))); const m = dot(d, U.uMoon); c.addAssign(vec3(.9, .92, .85).mul(smoothstep(.99985, .99991, m).mul(2.4).add(pow(max(m, 0), 400).mul(.12))).mul(night)); });
    const hid = float(0).toVar(); If(d.y.greaterThan(.012), () => { const p = d.xz.div(d.y.add(.19)).mul(1.45).add(5.3).add(vec2(uT.mul(.0016), 0)), l2 = normalize(U.uSunD.xz.add(1e-4)).mul(.16); // heaps of cloud: a large shape, eaten away at its edge by a finer one
      const a = fbm5(p.mul(vec2(1, 1.25))), det = fbm5(p.mul(4.3).add(17)).sub(.5), w = a.add(det.mul(.20)), T = U.uCl.negate().add(.592), k = smoothstep(T, T.add(.085), w).mul(smoothstep(.012, .10, d.y)), core = smoothstep(T.add(.03), T.add(.24), w), to = a.sub(fbm5(p.add(l2).mul(vec2(1, 1.25)))), th = tclamp(to.mul(3.2).add(.62).add(det.mul(1.1)), 0, 1);
      const v0 = vec2(p.x.mul(.80).sub(p.y.mul(.60)), p.x.mul(.60).add(p.y.mul(.80))), v_ = v0.add(vec2(tn(p.mul(.55).add(4)), tn(p.mul(.55).add(31))).sub(.5).mul(2.2)), veil = smoothstep(.50, .92, fbm5(v_.mul(vec2(.62, 1.35)).add(9))).mul(smoothstep(.30, .62, tn(p.mul(.42).add(60)))).mul(.26).mul(smoothstep(.05, .3, d.y)), rim = pow(sd, 8).mul(core.oneMinus()); /* high thin cloud: short curved wisps, in patches */
      const lit = mix(sunC, vec3(dot(sunC, vec3(.33))), .35).mul(.86).add(hor.mul(.42)).add(glow.mul(rim).mul(1.1)), shad = mix(zen, hor, .62).mul(.66).add(sunC.mul(.07)), cl = mix(shad, lit, tclamp(th.mul(core.mul(-.55).add(1.12)), 0, 1));
      c.assign(mix(c, mix(hor, lit, .55), veil.mul(night.mul(-.8).add(1)))); c.assign(mix(c, cl, k.mul(.95).mul(night.mul(-.75).add(1)))); hid.assign(k); });
    If(U.uCover.greaterThan(.004), () => { const p = d.xz.div(max(d.y, 0).add(.16)).mul(1.1).add(uT.mul(vec2(.012, .005))), b = fbm5(p).mul(.7).add(fbm5(p.mul(2.7).add(8)).mul(.3)), g0 = mix(hor, zen, .22), g = mix(vec3(dot(g0, vec3(.3, .55, .15))), g0, .30).mul(smoothstep(.28, .72, b).mul(.62).add(.50)).mul(mix(1.05, .82, y)).add(sunC.mul(.05)); c.assign(mix(c, g, U.uCover)); hid.assign(max(hid, U.uCover)); }); // one grey lid, darker where it is thick
    If(U.uMist.greaterThan(.003), () => { const k = exp(U.uMist.mul(-5)).oneMinus().mul(smoothstep(0, U.uMist.mul(.42).add(.16), d.y).oneMinus()); c.assign(mix(c, mix(U.uFogCol2, U.uFogSun, pow(sd, 6).mul(.75)), k)); });
    c.addAssign(sunC.mul(disc).mul(smoothstep(.99982, .99992, dot(d, U.uSunD)).mul(26)).mul(U.uProbe.oneMinus()).mul(hid.mul(-.97).add(1)).mul(step(0, d.y.add(.01))));
    If(d.y.lessThan(0), () => { c.assign(mix(c, mix(hor.mul(vec3(.42, .40, .37)), vec3(.42, .37, .30).mul(hor.mul(.8).add(sunC.mul(.75))), 1 - disc), smoothstep(-.06, 0, d.y).oneMinus())); });
    if (disc < .5) { const l = dot(c, vec3(.3, .55, .15)), w = mix(vec3(l), c, .42).mul(mix(vec3(1), vec3(1.08, 1, .9), night.oneMinus())).add(sunC.mul(.17).mul(y.oneMinus()).mul(night.oneMinus())); c.assign(w); }
    return vec4(c, select(U.uProbe.greaterThan(.5), 0, 1));
  })();
}
/** Two shadow cascades on the sun, each with its own filter: the near one widens with the distance to the caster, the far one only softens. */
class SunShadow extends CSMShadowNode {
  _init(b) { super._init(b); this.lights.forEach((l, i) => { const s = l.shadow, k = uniform(new THREE.Vector3()).onRenderUpdate((f, self) => { const c = s.camera; self.value.set(1 / (c.right - c.left), 1 / (c.top - c.bottom), 1 / (c.far - c.near)); }); s.filterNode = sunFilter(i === 0, k); s.autoUpdate = false; s.needsUpdate = true; }); }
}
/** The sky photograph as plain pixels, checked before use: all light in the shade comes from it, and an iPhone short of memory can hand over a black picture. */
export async function skyPhoto(url) {
  let why; for (let go = 0; go < 3; go++) { if (go) await new Promise((r) => setTimeout(r, 400 * go)); try {
    const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status); const b = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = b.width, h = b.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, h); g.scale(1, -1); /* bottom row first, as textures are read */ g.drawImage(b, 0, 0); b.close(); const d = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer); c.width = c.height = 0;
    if (!litEverywhere(d, w, h)) throw new Error('the picture came out black');
    const t = new THREE.DataTexture(d, w, h); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.onUpdate = () => { t.image.data = null; }; /* on the graphics card now */ t.needsUpdate = true; return t;
  } catch (e) { why = e; } } throw why;
}
/** Whether each of the three skies stacked in the picture has light in it. */
export const litEverywhere = (d, w, h) => [0, 1, 2].every((k) => { let s = 0, n = 0; for (let y = Math.floor(h * (k + .1) / 3); y < h * (k + .9) / 3; y += 16) for (let x = 0; x < w; x += 16) { const i = (y * w + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; n += 3; } return s / n > 12; });
const GREY = new THREE.Color();
export class Sky {
  constructor(renderer, scene, { shadow = 2048, far = 300 } = {}) {
    this.r = renderer; this.scene = scene; this.hour = 19; const blank = new THREE.DataTexture(new Uint8Array([90, 120, 160, 255]), 1, 1); blank.needsUpdate = true;
    const U = this.u = { zen: uniform(C('#fff')), hor: uniform(C('#fff')), glow: uniform(C('#fff')), sunC: uniform(C('#fff')), uSunD: env.uSun, uProbe: env.uProbe, uMoon: uniform(new THREE.Vector3(-.45, .62, .64).normalize()), uT: env.uTime, uMist: env.uMist, uCover: env.uCover, uFogCol2: env.uFogCol2, uFogSun: env.uFogSun, night: env.uNight, uCl: uniform(0), uPh: uniform(0), uEl: uniform(40), tSky: texture(blank) };
    skyPhoto('assets/tex/sky.webp').then((t) => { U.tSky.value = t; this.photo = 1; this.last = -9; }).catch((e) => console.warn('sky photo not used, the sky is painted instead:', e)); // without the photo uPh stays 0
    const farZ = renderer.reversedDepthBuffer ? 0 : 1;
    const M = (disc) => { const m = new THREE.NodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.depthTest = true; m.fog = false; m.name = 'sky' + disc; const p = cameraProjectionMatrix.mul(vec4(mat3(modelViewMatrix).mul(positionLocal), 1)); m.vertexNode = vec4(p.xy, p.w.mul(farZ), p.w); m.fragmentNode = skyColor(U, disc); return m; };
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), M(1)); this.dome.frustumCulled = false; this.dome.renderOrder = 5; this.dome.layers.enable(LAYER); scene.add(this.dome);
    this.probe = new THREE.Scene(); const d = new THREE.Mesh(this.dome.geometry, M(0)); d.frustumCulled = false; this.probe.add(d); this.rt = new THREE.CubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cc = new THREE.CubeCamera(.1, 10, this.rt); this.probe.add(this.cc);
    this.sun = new THREE.DirectionalLight('#fff', 1); this.sun.castShadow = true; const s = this.sun.shadow, side = Math.round(shadow * .71 / 64) * 64; s.mapSize.set(side, side); /* two cascades of this size hold as many texels as the one map of the WebGL build */ s.camera.near = .5; s.camera.far = far; s.bias = -.00012; s.normalBias = .09; s.radius = 1.6; s.autoUpdate = false; this.csm = s.shadowNode = new SunShadow(this.sun, { cascades: 2, maxFar: far, mode: 'practical', lightMargin: 120 }); this.csm.fade = true; this.sun.layers.enable(LAYER); scene.add(this.sun); scene.add(this.sun.target); this.last = -9;
  }
  /** Whether the shadow maps are redrawn in this frame. */
  shadows(on) { for (const l of this.csm.lights) l.shadow.needsUpdate = on; }
  /** hour = local summer time, 0–24. */
  set(hour, force = false) {
    this.hour = hour = ((hour % 24) + 24) % 24; const { el, dir } = sunAt(hour), e = el * 180 / Math.PI; let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] < e) i++; const a = KEY[i], b = KEY[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]), 0, 1), U = this.u;
    U.zen.value.lerpColors(a[1], b[1], t); U.hor.value.lerpColors(a[2], b[2], t); U.glow.value.lerpColors(a[3], b[3], t); U.sunC.value.lerpColors(a[4], b[4], t); const I = a[5] + (b[5] - a[5]) * t; env.uSun.value.copy(dir); env.uNight.value = smooth(6.5, -5, e); this.el = e; U.uEl.value = e; U.uPh.value = this.photo ? smooth(-1.5, 3.5, e) : 0;
    const moon = smooth(-5, -9, e); if (I > .02 && moon < .01) { this.sun.position.copy(dir).multiplyScalar(100); this.sun.color.copy(U.sunC.value); this.sun.intensity = I * smooth(-2.5, 1.5, e); } else { this.sun.position.copy(U.uMoon.value).multiplyScalar(100); this.sun.color.set('#9db6e6'); this.sun.intensity = .6 * moon; U.sunC.value.multiplyScalar(.25); }
    env.uFogCol2.value.copy(U.hor.value).lerp(U.zen.value, .16); env.uFogSun.value.copy(U.hor.value).add(new THREE.Color().copy(U.glow.value).multiplyScalar(.3));
    { const k = env.uCover.value; if (k > .002) { this.sun.intensity *= 1 - .955 * k; const F = env.uFogCol2.value, l = F.r * .3 + F.g * .55 + F.b * .15; F.lerp(GREY.setRGB(l * .66, l * .68, l * .71), k * .9); env.uFogSun.value.lerp(F, k); } }
    this.scene.environmentIntensity = .80 + .28 * smooth(4, 24, e) + env.uNight.value * 2.5;
    if (force || Math.abs(hour - this.last) > .035) { this.last = hour; this.cc.update(this.r, this.probe); this.rt.texture.pmremVersion = (this.rt.texture.pmremVersion || 0) + 1; this.scene.environment = this.rt.texture; }
  }
}
