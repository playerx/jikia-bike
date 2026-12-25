// Values that every shader shares: time of day, lamps near the rider, wind. WebGPU edition: node materials (TSL) instead of patched GLSL.
import * as THREE from 'three';
import { Fn, If, Loop, Continue, uniform, uniformArray, texture, cubeTexture, float, vec2, vec3, vec4, mix, max, min, dot, length, exp, pow, sqrt, normalize, reflect, smoothstep, clamp, select, inverseSqrt, sin, cos, log2, positionWorld, normalWorld, diffuseColor, output, roughness, screenCoordinate, interleavedGradientNoise, vogelDiskSample, reference, renderGroup, PI2 } from 'three/tsl';
export const NL = 10; // lamps that light their surroundings at once
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
const emptyCube = new THREE.CubeTexture(); // stands in until street_light.js has a picture
export const env = {
  uTime: uniform(0), uNight: uniform(0), uSun: uniform(V3(0, 1, 0)), uEye: uniform(V3()), uWet: uniform(0), uRain: uniform(0), uMist: uniform(0), uCover: uniform(0), // weather.js
  uLamps: uniformArray(Array.from({ length: NL }, () => V4(0, -999, 0, 0))), uLampCol: uniform(new THREE.Color('#ffb765')), uFogCol2: uniform(new THREE.Color()), uFogSun: uniform(new THREE.Color()), uHead: uniform(V4(0, -999, 0, 0)),
  // the live picture of the street (street_light.js): two cubes and how far they are blended, where each was taken, light by direction, street height, and 1 while the picture itself is being taken
  tSt0: cubeTexture(emptyCube), tSt1: cubeTexture(emptyCube), tIrr: cubeTexture(emptyCube), uSt0: uniform(V4(0, -999, 0, 0)), uSt1: uniform(V4(0, -999, 0, 0)), uStMix: uniform(1), uStOn: uniform(0), uStG: uniform(0), uProbe: uniform(0),
};
/** false on phones: no live street picture there, only a fixed estimate of what the houses hide and throw back. Set before the first material is compiled. */
export const look = { street: true };
{ const n = 256, d = new Uint16Array(n * n); let h = 7; for (let i = 0; i < d.length; i++) { h = (Math.imul(h ^ (h >>> 15), 2246822519) + i * 40503) >>> 0; d[i] = THREE.DataUtils.toHalfFloat(((h ^ (h >>> 13)) & 65535) / 65535); } const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; env.noiseTex = t; env.tNoise = texture(t); } // white noise, read smoothly by the surface shaders
/** Noise read at uv without mipmaps. */
export const noise = (uv) => texture(env.noiseTex, uv).level(0).r;
/** Value noise on the noise texture, smooth between texels (the 'tn' of the old shaders). */
export const tn = Fn(([p]) => { const i = p.floor(), f = p.fract().toVar(); f.assign(f.mul(f).mul(f.mul(-2).add(3))); return noise(i.add(f).add(.5).div(256)); });
/** Five octaves of tn, as the sky and the walls use it. */
export const fbm5 = Fn(([p0]) => { const p = p0.toVar(), s = float(0).toVar(), a = float(.5).toVar(); Loop(5, () => { s.addAssign(a.mul(tn(p))); p.assign(vec2(p.x.mul(1.6).add(p.y.mul(-1.2)), p.x.mul(1.2).add(p.y.mul(1.6))).add(3.1)); a.mulAssign(.5); }); return s; });

/* Sun shadows that are crisp where something touches the ground and widen with the distance to whatever throws them.
   Four taps close by ask for any blocker; six taps further out only count blockers far enough away to be that blurred (a cone towards the sun).
   One filter per cascade: the near one widens, the far one only softens. k = how the shadow camera scales x, y and depth. */
export function sunFilter(wide, k) {
  return Fn(({ depthTexture, shadowCoord, shadow }) => {
    const mapSize = reference('mapSize', 'vec2', shadow).setGroup(renderGroup), px = vec2(.5, 1).div(mapSize), ph = interleavedGradientNoise(screenCoordinate.xy).mul(PI2), q = shadowCoord;
    const tap = (uv, z) => texture(depthTexture, uv).compare(z);
    const a = float(0).toVar(); Loop(4, ({ i }) => { a.addAssign(tap(q.xy.add(vogelDiskSample(i, 4, ph).mul(px).mul(1.25)), q.z)); });
    const r = float(0).toVar(); If(a.lessThan(.01), () => { r.assign(0); }).Else(() => { a.mulAssign(.25); if (!wide) r.assign(a); else {
      const b = float(0).toVar(); Loop(6, ({ i }) => { const R = float(i).mul(.085).add(.07), t = float(i).mul(2.399963).add(ph); b.addAssign(tap(q.xy.add(vec2(cos(t), sin(t)).mul(R).mul(k.xy)), q.z.sub(R.mul(52).mul(k.z)))); }); r.assign(a.mul(b).div(6)); } });
    return r;
  });
}
/** Light of the street lamps, added to whatever a material has worked out. */
export const lampLight = Fn(([p, n]) => {
  const s = float(0).toVar();
  Loop(NL, ({ i }) => { const L = env.uLamps.element(i), d = L.xyz.sub(p), r2 = dot(d, d); If(r2.greaterThan(700), () => { Continue(); }); const k = max(dot(n, d).mul(inverseSqrt(r2.add(.01))), 0).mul(.85).add(.15); s.addAssign(k.mul(L.w).div(r2.mul(.55).add(1.2)).mul(smoothstep(150, 700, r2).oneMinus())); });
  const h = p.sub(env.uHead.xyz), hd = length(h), hf = dot(h.xz, vec2(sin(env.uHead.w), cos(env.uHead.w).negate())).div(max(hd, .01)), c = s.mul(env.uLampCol).toVar();
  If(hf.greaterThan(.5).and(hd.lessThan(42)), () => { c.addAssign(vec3(1, .96, .88).mul(smoothstep(.72, .985, hf)).mul(smoothstep(.1, 1.6, h.y).oneMinus()).mul(float(13).div(hd.mul(hd).mul(.42).add(5))).mul(max(dot(n, h.negate()).div(max(hd, .01)), 0).mul(.65).add(.35))); }); // front light: place and heading
  return c;
});
/** The same haze for everything. */
export const haze = Fn(([c, p]) => {
  const v = p.sub(env.uEye), d = length(v), vn = v.div(max(d, .001)), h = exp(max(p.y, 0).mul(-.006)), f = pow(d.mul(.0004).mul(h.mul(.65).add(.45)), 1.08).negate().exp().oneMinus().toVar();
  If(env.uMist.greaterThan(.003), () => { f.assign(f.oneMinus().mul(exp(d.mul(env.uMist).mul(-.0085).mul(exp(max(p.y.add(env.uEye.y).mul(.5).sub(5), 0).mul(-.034)).mul(.84).add(.16)))).oneMinus()); }); /* mist lies low */
  const s = pow(max(dot(vn, env.uSun), 0), 6);
  return mix(c, mix(env.uFogCol2, env.uFogSun, s.mul(.75)), clamp(f, 0, .97));
});
/** What shiny things mirror (stMirror) and how much light comes from each side in the shade (tIrr). */
export const stNear = Fn(([p]) => env.uStOn.mul(smoothstep(34, 56, p.distance(env.uSt1.xyz)).oneMinus()));
export const stLod = Fn(([r]) => clamp(log2(max(r, .04)).mul(2).add(7.6), 0, 8));
const stOne = (t, o, R, lod) => { const b = dot(o, R), q = b.mul(b).sub(dot(o, o)), r0 = float(1).div(max(t.sample(R).level(3).a, .003)), d0 = o.add(R.mul(sqrt(max(q.add(r0.mul(r0)), 0)).sub(b))), r1 = float(1).div(max(t.sample(d0).level(1).a, .003)), d = o.add(R.mul(sqrt(max(q.add(r1.mul(r1)), 0)).sub(b))); return t.sample(d).level(max(lod, smoothstep(-.42, 0, d.y.div(length(d))).mul(-3.2).add(3.2))).rgb; }; // the ground is only a soft tone in a mirror
export const stMirror = Fn(([p, R, lod]) => { const c = stOne(env.tSt1, p.sub(env.uSt1.xyz), R, lod).toVar(); If(env.uStMix.lessThan(.995), () => { c.assign(mix(stOne(env.tSt0, p.sub(env.uSt0.xyz), R, lod), c, env.uStMix)); }); return c; });
export const stSoft = Fn(([p, R, lod]) => { const o0 = p.sub(env.uSt1.xyz), o = o0.mul(min(1, float(9).div(max(length(o0), .1)))), b = dot(o, R), d = o.add(R.mul(sqrt(max(b.mul(b).sub(dot(o, o)).add(170), 0)).sub(b))), c = env.tSt1.sample(d).level(lod).rgb.toVar(); If(env.uStMix.lessThan(.995), () => { c.assign(mix(env.tSt0.sample(d).level(lod).rgb, c, env.uStMix)); }); return c; });
/** Light in the shade: what the houses leave of the sky, and what they throw back. Returns rgb and, in a, the share of the sky that is seen from here. */
export const shadeLight = Fn(([sky, n, p]) => {
  if (look.street) { const e = env.tIrr.sample(n), h = smoothstep(5, 26, p.y.sub(env.uStG)).mul(.75), open = mix(.6, mix(e.a, 1, h), env.uStOn); return vec4(mix(sky.mul(.7), max(mix(e.rgb, max(sky, e.rgb), h), sky.mul(.52)), env.uStOn), open); } // never less than some open sky: the picture is taken at the rider, and a tree over him does not darken the whole street
  const h = smoothstep(3, 24, p.y.sub(env.uStG)); return vec4(sky.mul(mix(1, 1.12, h)), mix(.6, 1, h));
});
/** Turns a classic material description into the node material of the same kind. */
const KIND = { MeshStandardMaterial: 'MeshStandardNodeMaterial', MeshPhysicalMaterial: 'MeshPhysicalNodeMaterial', MeshBasicMaterial: 'MeshBasicNodeMaterial', MeshDepthMaterial: 'MeshDepthNodeMaterial', MeshLambertMaterial: 'MeshLambertNodeMaterial' };
const FIELDS = ['color', 'map', 'roughness', 'metalness', 'emissive', 'emissiveMap', 'emissiveIntensity', 'normalMap', 'normalScale', 'alphaMap', 'envMapIntensity', 'clearcoat', 'clearcoatRoughness', 'specularIntensity', 'specularColor', 'ior', 'depthPacking'];
export function toNode(mat) {
  if (mat.isNodeMaterial) return mat; const nm = new THREE[KIND[mat.type] || 'MeshStandardNodeMaterial'](); nm.copy(mat); for (const f of FIELDS) if (mat[f] !== undefined) { if (mat[f]?.isColor || mat[f]?.isVector2) nm[f].copy(mat[f]); else nm[f] = mat[f]; } nm.defines = mat.defines || {}; nm.userData = mat.userData; return nm;
}
/** The last step of every material: lamp light, haze and, while the street picture is taken, the distance in alpha. */
export const finish = (c0, a) => { const c = c0.toVar(); If(env.uNight.greaterThan(.02), () => { c.addAssign(diffuseColor.rgb.mul(lampLight(positionWorld, normalWorld)).mul(env.uNight)); }); c.assign(haze(c, positionWorld)); return vec4(c, look.street ? select(env.uProbe.greaterThan(.5), float(1).div(max(length(positionWorld.sub(env.uEye)), .3)), a) : a); };
/** Hook street-lamp light, haze and the shade estimate into a material. extra(material) may add more; key names the variant. */
export function wire(mat, extra, key = '') {
  const m = toNode(mat); m.fog = false; const gloss = !!(m.defines?.GLOSS), own = !!(m.defines?.OWN_SHADE);
  if (m.setupLightingModel) { const base = m.setupLightingModel.bind(m); m.setupLightingModel = (builder) => { const lm = base(builder); if (lm && !lm._wired) { lm._wired = true; const ind = lm.indirect.bind(lm), dir = lm.direct.bind(lm);
    lm.indirect = (b) => { const c = b.context; if (c.irradiance) { if (!own) { const r = shadeLight(c.irradiance, normalWorld, positionWorld); c.irradiance.assign(r.rgb); c.radiance.mulAssign(r.a); if (gloss && look.street) { const rr = roughness; c.radiance.assign(mix(c.radiance, stSoft(positionWorld, normalize(mix(reflect(normalize(positionWorld.sub(env.uEye)), normalWorld), normalWorld, rr.mul(rr).mul(rr).mul(rr))), stLod(rr)), env.uStOn)); } } m._before?.(c, b, lm); } ind(b); m._after?.(b.context, b, lm); }; // stone underfoot picks up the bright end of the street
    lm.direct = (a, b) => m._direct ? m._direct(a, b, dir) : dir(a, b); } return lm; }; } // materials may hook _before (radiance, irradiance), _after (reflected light) and _direct (each light)
  m.outputNode = Fn(() => finish(output.rgb, output.a))();
  m.name = 'w' + key; if (mat.isNodeMaterial) extra?.(m); return m; // old GLSL patch callbacks (classic materials) are skipped until their module is ported
}
/** Standard vertex-coloured material for props and models. */
export const propMat = (o = {}, extra, key = 'p') => wire(new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: .72, metalness: .05, ...o }), extra, key);
