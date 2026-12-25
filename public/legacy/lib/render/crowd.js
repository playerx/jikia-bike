// People: textured, skinned on the graphics card, drawn as instances. Made by tools/bake_people.mjs from the Microsoft Rocketbox library (MIT).
//   const c = crowd(scene, { quality }); c.load();              one shared crowd; nothing is drawn before c.ready
//   every frame: c.begin(); c.add(x, y, z, yaw, { … }); c.end();     yaw 0 = north (-z), clockwise; y = height of the soles
//   c.seat(M, x, y, z, yaw, { … })                              somebody in or on a vehicle with the matrix M; x, y, z in the vehicle's own space, y = the floor a seat of 0.45 m would stand on. Needs its own { … } object, used again every frame
//   c.keep('guests', [[x, y, z, yaw, { … }], …])                people who stay: drawn every frame until the list is replaced
//   const p = c.person(key, x, z, { sex, child, bike, sit })     a person for a place: { who, seed, look }, the same one for the same key; heads that are about already are avoided. c.free(key) lets them go
// { … }: who, seed, look (from c.person) · move: walk idle look talk phone sit sit2 lap drive tuk bike bikeS bikeR · phase: turns of the move, for walk = distance / c.stride(who, scale), for bike = turns of the crank
// speed: pace of a timed move (1), or metres a second if a walk should run by itself · scale · bare: no bags
// from, fromPhase, mix: another move to blend in (mix 0..1), so that nobody jumps from one move to the next.
// c.tables = [[x, z, radius], …]     walkers go round these
// c.ground = (x, z) => height        lets the soft spot under the feet lie flat on slopes
// A kind is a body with a head: everybody in pipeline/people.json, then heads on other bodies (PAIRS in the bake). Up to 42 m a kind has its own meshes and sheet; further away, and for all shadows, one small mesh takes its corners from a texture, so that any mix of people is one draw call.
import * as THREE from 'three'; import { env, wire } from './env.js'; import { openFile, fetchPacked } from '../worldfile.js'; import { rng, clamp } from '../util.js';
const LODS = [[15, 10], [43, 24]], INSIDE = [8, 28], FAR = 130, COLS = 4, NFAR = 520, NSHADE = 110; // up to this distance, places a kind
const GEAR = { phone: 1, cap: 4, sunhat: 8, glasses: 16, backpack: 32, tote: 64, shopping: 128, helmet: 256, indoors: 1024, lit: 2048, sill: 4096 }, HATS = GEAR.cap | GEAR.sunhat | GEAR.helmet, BAGS = GEAR.backpack | GEAR.tote | GEAR.shopping; // bit = zone - 5
const VERT = /* glsl */`
#ifdef FAR
uniform highp sampler2D uCorners; vec4 aP, aN, aJ, aW; vec2 fuv_;
#else
attribute vec4 aP, aN, aJ, aW;
#endif
attribute vec4 aA, aB, aC, aD; uniform highp sampler2D uBones; uniform vec4 uGain, uYm, uHatC; uniform vec3 uHatR, uPalm, uRatio; varying vec4 vCloth, vPart; varying vec3 vSkin;
void bone_(int r, int b, vec3 p, vec3 n, float w, inout vec3 P, inout vec3 N) { ivec2 c = ivec2((r / ROWS) * BONES * 2 + b * 2, r % ROWS); vec4 q = texelFetch(uBones, c, 0); vec3 t = texelFetch(uBones, c + ivec2(1, 0), 0).xyz; P += w * (p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p) + t); N += w * (n + 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n)); }
void pose_(float r, vec3 p, vec3 n, vec3 hang, out vec3 P, out vec3 N) { P = vec3(0.); N = vec3(0.); int k = int(r + .5); if (hang.y < 0.) { bone_(k, HAND, p, n, 1., P, N); P += hang; N = n; return; } for (int i = 0; i < 4; i++) { if (aW[i] < .004) break; bone_(k, int(aJ[i] + .5), p, n, aW[i], P, N); } }
vec3 un_(float f) { vec3 c = floor(mod(abs(f) / vec3(65536., 256., 1.), 256.)) / 255.; return c * c; }
void body_(out vec3 P, out vec3 N) {
  vec4 Ym = uYm, hC = uHatC; vec3 hR = uHatR, palm = uPalm, ratio = uRatio;
  #ifdef FAR
  { int k = int(aB.w + .5) * 4, i = int(position.x + .5); aP = texelFetch(uCorners, ivec2(i, k), 0); aN = texelFetch(uCorners, ivec2(i, k + 1), 0); vec4 q = texelFetch(uCorners, ivec2(i, k + 2), 0); fuv_ = q.xy; aJ = vec4(mod(q.z, 32.), floor(q.z / 32.), 0., 0.); aW = vec4(q.w, 1. - q.w, 0., 0.);
    Ym = texelFetch(uCorners, ivec2(0, k + 3), 0); hC = texelFetch(uCorners, ivec2(1, k + 3), 0); hR = texelFetch(uCorners, ivec2(2, k + 3), 0).xyz; palm = texelFetch(uCorners, ivec2(3, k + 3), 0).xyz; ratio = texelFetch(uCorners, ivec2(4, k + 3), 0).xyz; }
  float raw = aP.w;
  #else
  float raw = floor(aP.w * 32767. + .5);
  #endif
  vec3 p = aP.xyz * 2., n = aN.xyz, P2, N2, hang = vec3(0.); float z = floor(raw / 64.), belly = (raw - z * 64.) / 63.; int flags = int(aB.y + .5), zi = int(z + .5); vPart = vec4(z, aN.w, 1., .2); vCloth = vec4(0.); vSkin = un_(aD.y) * 2. * (zi == 0 ? vec3(1.) : ratio);
  if (zi > 4) { int bit = 1 << (zi == 6 ? 0 : zi - 5); if ((flags & bit) == 0) { P = vec3(0., -9., 0.); N = vec3(0., 1., 0.); return; }
    #ifdef FAR
    vec2 g = fuv_;
    #else
    vec2 g = uv;
    #endif
    vCloth = vec4(mix(un_(zi == 7 || zi == 8 || zi == 13 ? aD.z : zi == 12 ? aD.w : aC.w) * g.x, vec3(.14 * g.x), g.y), 1.); if (zi == 12) { hang = p - palm; hang.y = min(hang.y, -1e-5); p = palm; } }
  else { float c = zi == 0 || zi == 4 ? aD.x : zi == 1 ? aC.x : zi == 2 ? aC.y : aC.z; vCloth = vec4(un_(c), c > .5 ? 1. : 0.); vPart.zw = zi == 0 || zi == 4 ? vec2(uGain.x, Ym.x) : zi == 1 ? vec2(uGain.y, Ym.y) : zi == 2 ? vec2(uGain.z, Ym.z) : vec2(uGain.w, Ym.w);
    if ((flags & ${HATS}) != 0 && (zi == 0 || zi == 4)) { vec3 q = p - hC.xyz; float h = q.y + .161 * q.z; if (h > -.003) { float l = length(vec3(q.x, h, q.z) / hR); if (l > .965) p = hC.xyz + q * .965 / l; } } // hair stays under the hat
    if (belly > .01) { vec2 d = p.xz - vec2(0., hC.w); p.xz += d / max(length(d), .01) * belly * aB.z; } }
  if ((flags & 1024) != 0) vPart.y *= .3; if ((flags & 2048) != 0) vCloth.w += 2.;
  pose_(aA.x, p, n, hang, P, N);
  #ifndef COARSE
  pose_(aA.y, p, n, hang, P2, N2); P = mix(P, P2, aA.z); N = mix(N, N2, aA.z); if (aA.w > .001) { pose_(aB.x, p, n, hang, P2, N2); P = mix(P, P2, aA.w); N = mix(N, N2, aA.w); }
  #endif
  if ((flags & 4096) != 0 && P.y < .98) { P.y = .98; N = vec3(0., 1., 0.); } // leaning on a window sill: nothing below it
}`;
const PAINT = /* glsl */`
  int z_ = int(vPart.x + .5); float m_ = 0., s_ = 0., lit_ = step(1.5, vCloth.w), own_ = vCloth.w - 2. * lit_; diffuseColor.a = 1.;
  if (z_ < 5) { vec2 gx_ = dFdx(vMapUv), gy_ = dFdy(vMapUv);
    #ifdef PAIR
    vec4 tx_ = z_ == 0 || z_ == 4 ? textureGrad(uFaceMap, vMapUv, gx_, gy_) : textureGrad(map, vMapUv, gx_, gy_);
    #else
    vec4 tx_ = texture2D(map, vMapUv);
    #endif
    if (z_ == 4) { vec2 g_ = (abs(gx_) + abs(gy_)) * 1024.; diffuseColor.a = tx_.a * (1. + .3 * max(0., log2(max(g_.x, g_.y)))); m_ = 1.; } else { m_ = (1. - smoothstep(.15, .42, tx_.a)); s_ = smoothstep(.62, .88, tx_.a); }`;
/** wire() has a texture of its own to look after the light; this adds bones, hair cards and the colours of skin, hair and clothes. */
function material(kind, defs, u) {
  const far = kind === 'far', D = `#define BONES ${defs.bones}\n#define ROWS ${defs.rows}\n#define HAND ${defs.hand}\n${far ? '#define FAR\n#define COARSE\n' : ''}`, hook = (s, first) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `${D}#include <common>\n${VERT}`).replace('#include <uv_vertex>', far ? '' : '#include <uv_vertex>').replace('#include <begin_vertex>', '').replace(first, `vec3 transformed, objectNormal; body_(transformed, objectNormal);${far ? ' vMapUv = fuv_;' : ''}`); };
  const m = wire(new THREE.MeshStandardMaterial({ map: u.map_.value, roughness: .85, metalness: 0, side: THREE.DoubleSide, alphaTest: .45, alphaToCoverage: !far, ...(far ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) }) /* soft hair edges, while the picture itself stays opaque */, (s) => {
    hook(s, '#include <beginnormal_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `${u.uFaceMap ? '#define PAIR\nuniform sampler2D uFaceMap;\n' : ''}#include <common>\nvarying vec4 vCloth, vPart; varying vec3 vSkin;`).replace('#include <map_fragment>', `${PAINT}
    vec3 c_ = tx_.rgb ${far ? '' : '/ mix(1., vPart.z, m_)'}; float y_ = max(dot(c_, vec3(.2126, .7152, .0722)), 0.); c_ = mix(c_, vCloth.rgb * pow(min(y_ / vPart.w, 5.), .82), m_ * own_) * mix(vec3(1.), vSkin, s_); diffuseColor.rgb = c_ * mix(${far ? '.75' : '.45'}, 1., vPart.y); }
  else diffuseColor.rgb = z_ == 6 ? vec3(.02, .025, .03) : vCloth.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = z_ > 4 ? (z_ == 9 ? .1 : z_ < 7 || z_ == 13 ? .3 : .82) : z_ == 4 ? .6 : z_ == 3 ? .6 : z_ == 0 ? mix(.56, .7, m_) : mix(.62, .92, m_);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (z_ == 4) normal = normalize(vNormal); { vec3 e_ = normalize(vViewPosition); normal = normalize(normal + e_ * max(0., .12 - dot(normal, e_))); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .78, .5) * lit_ * uNight * 1.1; if (z_ == 6) totalEmissiveRadiance += vec3(.35, .42, .5) * (.25 + uNight);');
  }, 'crowd_' + kind + (u.uFaceMap ? '2' : '')); if (!far) return { m };
  const d = new THREE.MeshDepthMaterial({ map: u.map_.value, side: THREE.DoubleSide, alphaTest: .45 }); d.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n//here'); hook(s, '//here'); s.vertexShader = s.vertexShader.replace('#define COARSE\n', ''); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCloth, vPart;').replace('#include <map_fragment>', `${PAINT} }`); }; d.customProgramCacheKey = () => 'crowdShade'; return { m, d };
}
// ---- who wears what
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, pack = (c, k = 1) => 1 + c.reduce((a, x) => a * 256 + Math.min(255, Math.max(0, Math.round(Math.sqrt(x / k) * 255))), 0) | 0, L = (s) => s.split(' ').map((h) => lin('#' + h)), lum = (c) => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
const TOPS = { f: L('e4e0d6 cfc6b4 24272c 2b3548 63303a 75836f a3b2c0 bd9d94 85888c ab8450 56667a 4c5846 8f5644 d5d8da 3b3f46 6f8ca3'), m: L('e2dfd8 24272c 2a3446 57616e 84888c 48533f 6a7c91 7f684f 58302f aeb4b8 39475b c0b6a3 33363b 8d9aa6') }, LOWS = L('2a374d 394b66 566880 22252b 1c1d20 857861 a1957c 56554f 3d433b 6d7078 2f3f58'), SHOES = L('1b1a1a 382a21 583d2a cfccc5 827e78 2a2f38 e3e1dc 1f1f21'), HAIR = L('130f0d 1f1611 2c1f17 3f2d1f 563f2a 75593a 9a7d53 54301f'), GREY = L('77746f 98958f b6b3ad 5f5c58'), HATCOL = { cap: L('1f2329 2b3548 d8d4ca 5a2d2d 4b5644 7d7f82 8a7a62'), sunhat: L('c9b083 d9c8a4 bfa77c e6dfcf 3a3a3d'), helmet: L('dcdcd8 24272b 3c4a5c 8c2f2b 6f7b74') }, BAGCOL = L('22252a 2f3b4c 5a4632 7a5a3a 4a5546 8a8d90 6b2f30 a68d67 b7b0a2'), SACK = L('c9b48f e6e4de b99b6c 6f8f8a c7ccd0');
const X = new THREE.Vector3(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
let slice = 0; const breathe = async () => { if (performance.now() - slice < 5) return; await new Promise((r) => setTimeout(r)); slice = performance.now(); } /* loading works in pieces of 5 ms between pictures */, STAND = new Set(['walk', 'idle', 'look', 'talk', 'phone']);

export class Crowd {
  constructor(scene, { quality = 1, base = 'people/', all = quality > .6 } = {}) { this.scene = scene; this.q = quality; this.base = base; this.all = all; this.ready = false; this.people = []; this.kept = new Map(); this.list = []; this.tables = []; this.looks = new Map(); this.cast = new Map(); this.warm = 0; this.open = 0; this.tick = 0; }
  load() { return this.loading ??= this.fetch().catch((e) => { console.warn('people:', e.message); return this; }); }
  async get(f) { const r = await fetch(this.base + f); if (!r.ok) throw new Error(`${r.status} ${f}`); return r; }
  async fetch() { const t0 = performance.now(), log = this.log = [], note = (k) => log.push(k + ' ' + Math.round(performance.now() - t0));
    const [bin, far] = await Promise.all([fetchPacked(this.base + 'people.json').then((b) => openFile(b)), this.get('far.webp').then(async (r) => createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]), NB = this.bones = bin.bones, total = Object.values(bin.skels).reduce((s, p) => s + p.frames, 0), rows = Math.ceil(total / COLS), W = NB * 2 * COLS, data = new Uint16Array(W * rows * 4), half = THREE.DataUtils.toHalfFloat;
    let at = 0; this.skels = bin.skels; for (const [k, p] of Object.entries(bin.skels)) { await breathe(); const a = bin.buf[k + '_a'], n = p.frames; p.row = at; let o = 0; for (let b = 0; b < NB; b++) for (let c = 0; c < 7; c++) { let v = 0; for (let i = 0; i < n; i++) { v += a[o++]; const R = at + i, w = Math.floor(R / rows) * NB * 2 + b * 2; data[((R % rows) * W + w) * 4 + c] = half(v / 8192); } } at += n; }
    const bt = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.HalfFloatType); bt.needsUpdate = true; this.uBones = { value: bt }; this.defs = { bones: NB, rows, hand: bin.hand };
    // the far mesh: corners of every kind in one texture, four rows a kind
    const NK = this.NK = bin.total + bin.pairs.length, F = this.F = 1536; this.corners = new Float32Array(F * NK * 4 * 4); this.uCorners = { value: new THREE.DataTexture(this.corners, F, NK * 4, THREE.RGBAFormat, THREE.FloatType) }; const ft = this.texture(far); this.used = 0;
    const m = material('far', this.defs, { uBones: this.uBones, uCorners: this.uCorners, map_: { value: ft }, uGain: { value: new THREE.Vector4(1, 1, 1, 1) } }); this.farPool = this.pool({ position: new THREE.BufferAttribute(Float32Array.from({ length: F * 3 }, (_, i) => (i % 3 ? 0 : i / 3)), 3), normal: new THREE.BufferAttribute(new Float32Array(F * 3), 3) }, Math.ceil(NFAR * Math.min(1, .3 + this.q * .7)), m.m); this.view = new THREE.Matrix4(); this.lens = [9, 9]; this.look_ = (r, s, c) => { if (!c.isPerspectiveCamera || r.getRenderTarget()?.isWebGLCubeRenderTarget) return; this.view.copy(c.matrixWorldInverse); const e = c.projectionMatrix.elements; this.lens = [1 / e[0], 1 / e[5]]; }; this.farPool.o.onBeforeRender = this.look_; this.shade = this.pool({ position: this.farPool.o.geometry.attributes.position, normal: this.farPool.o.geometry.attributes.normal }, NSHADE, m.m); { const o = this.shade.o; o.customDepthMaterial = m.d; o.castShadow = true; o.receiveShadow = false; o.onBeforeRender = () => { o.count = 0; }; o.onBeforeShadow = () => { o.count = this.shade.n; }; } // drawn into the shadow map only
    const bg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, vertexShader: 'varying vec2 q; void main() { q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; void main() { float d = length(q); gl_FragColor = vec4(0., 0., 0., .62 * pow(max(1. - d, 0.), 1.4)); }' });
    this.soft = new THREE.InstancedMesh(bg, bm, 60); this.soft.frustumCulled = false; this.soft.matrixAutoUpdate = false; this.soft.count = 0; this.soft.renderOrder = 1; this.scene.add(this.soft); // the soft dark spot where shoes meet the ground
    this.base_ = []; this.pairs = bin.pairs; await this.admit(bin); this.ready = true; note('ready'); await this.dress(bin.people); note('12 near'); if (this.all) { const more = await openFile(await fetchPacked(this.base + 'people2.json')); await this.admit(more); await this.dress(more.people); } this.complete = true; note('all'); return this;
  }
  texture(img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
  /** New people: they can be seen from afar at once, close up when their sheet is there. */
  async admit(f) {
    const add = []; for (const p of f.people) { this.base_[p.k] = p; p.buf = f.buf; add.push({ ...p, head: p.k, body: p.k, ratio: [1, 1, 1] }); }
    for (const q of this.pairs) { const [h, b, ratio] = q, H = this.base_[h], B = this.base_[b]; if (q.used || !H || !B) continue; q.used = true; add.push({ ...B, name: H.name + ' + ' + B.name, head: h, body: b, ratio, pair: true, eye: H.eye, hat: H.hat, ownHat: H.ownHat, covered: H.covered, own: H.own, face: H.face, gain: [H.gain[0], ...B.gain.slice(1)], Y: [H.Y[0], ...B.Y.slice(1)], rgb: [H.rgb[0], ...B.rgb.slice(1)], rare: Math.min(H.rare, B.rare) }); }
    for (const p of add) { await breathe(); const i = p.id = this.used++; p.moves = this.skels[p.sk].moves; p.row = this.skels[p.sk].row; this.corner(i, p); p.pools = null; p.dark = p.face ? lum(p.face) : .3; p.grey = !p.covered && (() => { const c = p.rgb[0], y = lum(c); return y > .1 && Math.max(...c) - Math.min(...c) < y * .75; })(); this.people[i] = p; } this.uCorners.value.needsUpdate = true;
  }
  corner(k, p) { const F = this.F, D = this.corners; let n = 0; const put = (row, i, a, b, c, d) => { const o = ((k * 4 + row) * F + i) * 4; D[o] = a; D[o + 1] = b; D[o + 2] = c; D[o + 3] = d; };
    for (const [who, part] of [[p.body, 'b'], [p.head, 'h']]) { const B = this.base_[who].buf, q = `${who}_2${part}`, I = B[q + 'i']; if (!I) continue; const P = B[q + 'p'], N = B[q + 'n'], U = B[q + 't'], J = B[q + 'j'], G = B[q + 'w'], tx = who & 7, ty = who >> 3; for (const v of I) { if (n >= F) return; const gear = P[v * 4 + 3] >= 320, u = U[v * 2] / 65535, w = U[v * 2 + 1] / 65535, s = G[v * 4] + G[v * 4 + 1] || 1; put(0, n, P[v * 4] / 32767, P[v * 4 + 1] / 32767, P[v * 4 + 2] / 32767, P[v * 4 + 3]); put(1, n, N[v * 4] / 127, N[v * 4 + 1] / 127, N[v * 4 + 2] / 127, N[v * 4 + 3] / 127); put(2, n, gear ? u : (tx + .01 + u * .98) / 8, gear ? w : (ty + .01 + w * .98) / 4, J[v * 4] + 32 * J[v * 4 + 1], G[v * 4] / s); n++; } }
    put(3, 0, ...p.Y); const h = p.hat ?? { c: [0, 9, 0], r: [1, 1, 1] }; put(3, 1, ...h.c, p.axis); put(3, 2, ...h.r, 0); put(3, 3, ...(p.palm ?? [0, 0, 0]), 0); put(3, 4, ...p.ratio, 0); }
  async dress(list) { // sheets, four at a time, then the near meshes; one kind a frame reaches the graphics card
    const small = this.q < .75 ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' } : {}, todo = list.map((p) => p.k); this.maps ??= [];
    const work = async () => { while (todo.length) { const k = todo.shift(), b = await createImageBitmap(await (await this.get(`p${k}.webp`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...small }); await breathe(); this.maps[k] = this.texture(b); for (const p of this.people) if (!p.pools && this.maps[p.head] && this.maps[p.body]) this.near(p); } }; await Promise.all([work(), work(), work(), work()]);
  }
  near(p) { const h = p.hat ?? { c: [0, 9, 0], r: [1, 1, 1] }, u = { uBones: this.uBones, map_: { value: this.maps[p.body] }, uGain: { value: new THREE.Vector4(...p.gain) }, uYm: { value: new THREE.Vector4(...p.Y) }, uHatC: { value: new THREE.Vector4(...h.c, p.axis) }, uHatR: { value: new THREE.Vector3(...h.r) }, uPalm: { value: new THREE.Vector3(...(p.palm ?? [0, 0, 0])) }, uRatio: { value: new THREE.Vector3(...p.ratio) }, ...(p.pair ? { uFaceMap: { value: this.maps[p.head] } } : {}) }, { m } = material('near', this.defs, u);
    const join = (l) => { const parts = [[p.body, 'b'], [p.head, 'h']].map(([w, s]) => [this.base_[w].buf, `${w}_${l}${s}`]).filter(([b, q]) => b[q + 'i']), n = parts.reduce((a, [b, q]) => a + b[q + 'p'].length / 4, 0), cat = (s, C, k) => { const o = new C(n * k); let at = 0; for (const [b, q] of parts) { o.set(b[q + s], at); at += b[q + s].length; } return o; }, ix = []; let o = 0; for (const [b, q] of parts) { for (const i of b[q + 'i']) ix.push(i + o); o += b[q + 'p'].length / 4; } const A = (a, s, norm) => new THREE.BufferAttribute(a, s, norm), P = A(cat('p', Int16Array, 4), 4, true), N = A(cat('n', Int8Array, 4), 4, true); return { position: P, aP: P, normal: N, aN: N, uv: A(cat('t', Uint16Array, 2), 2, true), aJ: A(cat('j', Uint8Array, 4), 4, false), aW: A(cat('w', Uint8Array, 4), 4, true), index: A(new Uint16Array(ix), 1, false) }; };
    p.pools = LODS.map(([, cap], l) => this.pool(join(l), Math.max(4, Math.ceil(cap * Math.min(1, this.q))), m)); p.open = this.open = Math.max(this.open + 1, this.warm + 2); }
  pool(att, cap, mat) {
    const g = new THREE.BufferGeometry(), I = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), a = [I(), I(), I(), I()]; for (const [k, v] of Object.entries(att)) if (k === 'index') g.setIndex(v); else g.setAttribute(k, v); ['aA', 'aB', 'aC', 'aD'].forEach((n, i) => g.setAttribute(n, a[i]));
    const o = new THREE.InstancedMesh(g, mat, cap); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; o.matrixAutoUpdate = false; o.count = 0; o.visible = false; this.scene.add(o); return { o, a, n: 0, cap };
  }
  meshes() { return this.ready ? [this.farPool.o, this.shade.o, this.soft, ...this.people.flatMap((p) => p.pools?.map((l) => l.o) ?? [])] : []; }
  /** Size, colours, bags and hats that go with a seed. */
  look(who, seed) {
    const id = seed * 64 + who; let l = this.looks.get(id); if (l) return l; if (this.looks.size > 4000) this.looks.clear(); const p = this.people[who], r = rng((seed * 7 + who * 131 + 5) | 0), sex = p.female ? 'f' : 'm', any = (a) => a[(r() * a.length) | 0], vary = (c) => { const k = .86 + r() * .28; return c.map((x) => Math.min(1, x * k)); };
    const own = p.pair ? .12 : .34; let top = r() < own ? 0 : vary(any(TOPS[sex])); const dark = top && lum(top) < .03; let low = r() < own + .08 ? 0 : vary(any(LOWS)); if (low && dark && lum(low) < .02 && r() < .7) low = vary(LOWS[(r() * 3) | 0]); if (p.suit && r() < .8) { top = vary(L('1d2026 2a3040 34363b 4b4d52 8d8069')[(r() * 5) | 0]); low = top; } const shoe = r() < .4 ? 0 : any(SHOES), hs = p.dark < .1 ? 2 : p.dark < .24 ? 4 : HAIR.length, hair = p.covered || p.own || r() < .25 ? 0 : p.grey ? any(GREY) : HAIR[(r() * hs) | 0], tan = .9 + r() * .17, warm = r() * .05;
    let gear = 0, hat = [.1, .1, .1], q = r(); if (!p.child) { if (p.bag) gear |= GEAR[p.bag]; else if (p.covered) ; /* no straps over a scarf */ else if (q < .15) gear |= GEAR.backpack; else if (q < (p.female ? .36 : .2)) gear |= GEAR.tote; if (r() < .1) gear |= GEAR.shopping; } if (!p.ownHat && p.hat) { q = r(); if (q < (p.female ? .05 : .12) || (p.child && q < .3)) { gear |= GEAR.cap; hat = any(HATCOL.cap); } else if (q < (p.female ? .18 : .16)) { gear |= GEAR.sunhat; hat = any(HATCOL.sunhat); } } if (!p.child && p.name !== 'Female_Adult_10' && r() < .2) gear |= GEAR.glasses;
    const fat = p.child ? 0 : Math.max(-.006, (r() ** 1.6) * .034 - .006), wide = p.child ? 1 : .955 + r() * .085 + fat * .8; this.looks.set(id, l = { scale: .955 + r() * .085, wide, fat, gear, helmet: pack(any(HATCOL.helmet)), top: top ? pack(top) : 0, low: low ? pack(low) : 0, shoe: shoe ? pack(shoe) : 0, hair: hair ? pack(hair) : 0, skin: pack([tan, tan * (1 - warm), tan * (1 - warm * 1.8)], 2), bag: pack(any(BAGCOL)), hat: pack(hat), sack: pack(any(SACK)) }); return l;
  }
  /** Somebody for a place. want: { sex: 'f' | 'm', child, bike, seat } */
  person(key, x, z, want = {}) { let p = this.cast.get(key); if (p) { p.x = x; p.z = z; p.t = this.tick; return p; } if (this.cast.size > 700) for (const [k, q] of this.cast) if (this.tick - q.t > 900) this.cast.delete(k); const r = this.dice ??= rng(4711); p = { x, z, t: this.tick, want, seed: (r() * 1e6) | 0 }; p.who = this.pick(p); p.look = this.look(p.who, p.seed); p.full = this.people.length; this.cast.set(key, p); return p; }
  free(key) { this.cast.delete(key); }
  twin(p, far = 1e9) { let d = far; const h = this.people[p.who].head; for (const q of this.cast.values()) if (q !== p && this.tick - q.t < 200 && this.people[q.who].head === h) d = Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)); return d; } // how far to the next one with this head
  /** Is this place in the picture that was drawn last, or close to its edge? */
  seen(x, y, z) { const v = X.set(x, y + 1, z).applyMatrix4(this.view), w = -v.z; return w > -2 && Math.abs(v.x) < w * this.lens[0] * 1.15 + 1.5 && Math.abs(v.y) < w * this.lens[1] * 1.15 + 2; }
  pick(me) {
    const { want: w, x, z } = me, N = this.people.length, H = new Float32Array(64).fill(99), B = new Float32Array(64).fill(99), r = this.dice; for (const q of this.cast.values()) if (q !== me && this.tick - q.t < 200) { const p = this.people[q.who], d = Math.hypot(q.x - x, q.z - z); if (d < H[p.head]) H[p.head] = d; if (d < B[p.body]) B[p.body] = d; }
    let best = 0, s = -1e9; for (let i = 0; i < N; i++) { const p = this.people[i]; if (p.child !== !!w.child || (w.sex && (w.sex === 'f') !== p.female) || (w.bike ? !p.bike : p.only === 'bike') || (w.plain && (p.covered || p.rare < 1)) || (p.rare < 1 && r() > p.rare)) continue; const v = (w.name === p.name ? 9 : 0) + Math.min(H[p.head], 60) / 60 * 3 + Math.min(B[p.body], 40) / 40 * 1.3 + r() * .5 + (w.bike && p.only === 'bike' ? -.45 : 0); if (v > s) { s = v; best = i; } } return best;
  }
  /** Metres one turn of the walk covers. */
  stride(who, scale = 1) { const m = this.people[who].moves.walk; return m.speed * m.dur * scale; }
  /** Is a cafe table within r of this place? */
  table(x, z, r = 2.1) { return this.tables.some((t) => Math.hypot(t[0] - x, t[1] - z) < r); }
  begin() { this.list.length = 0; }
  add(x, y, z, yaw, o = {}) { if (this.ready) this.list.push([x, y, z, yaw, o]); }
  seat(V, x, y, z, yaw, o) { if (!this.ready) return; const s = o.scale ?? 1, m = o.mat ??= new THREE.Matrix4(); m.multiplyMatrices(V, M.compose(X.set(x, y, z), Q.setFromAxisAngle(UP, -yaw), S.set(s, s, s))); const e = m.elements; this.list.push([e[12], e[13], e[14], yaw, o]); }
  keep(name, list) { this.kept.set(name, list); }
  end() {
    if (!this.ready) return; this.warm++; this.tick++; for (const p of this.people) if (p.pools) for (const l of p.pools) l.n = 0; this.farPool.n = this.shade.n = 0; const E = env.uEye.value, near = this.near_ ??= [], k = Math.min(1, .6 + this.q * .4); near.length = 0; this.dark = env.uNight.value > .45;
    const take = (e) => { const d = Math.hypot(e[0] - E.x, e[1] + 1 - E.y, e[2] - E.z); if (d < (e[4].mat && !e[4].inside ? 185 : FAR)) { const o = e[4]; if (o.key !== undefined) { const p = this.person(o.key, e[0], e[2], o.want); o.who = p.who; o.seed = p.seed; o.look = p.look; } near.push([d, e]); } }; this.list.forEach(take); for (const l of this.kept.values()) l.forEach(take); near.sort((a, b) => a[0] - b[0]); // the nearest get the good places
    let n = 0; for (const [d, [x, y, z, yaw, o]] of near) { if (d > 34 || n >= 60) break; if (o.mat || o.inside) continue; const G = this.ground, sit = o.move === 'sit' || o.move === 'sit2', fz = sit ? .3 : 0, X_ = x + Math.sin(yaw) * fz, Z_ = z - Math.cos(yaw) * fz, sx = G ? (G(X_ + .3, Z_) - G(X_ - .3, Z_)) / .6 : 0, sz = G ? (G(X_, Z_ + .3) - G(X_, Z_ - .3)) / .6 : 0; Q.setFromUnitVectors(UP, X.set(-sx, 1, -sz).normalize()).multiply(T.setFromAxisAngle(UP, -yaw)); M.compose(X.set(X_, y + .012, Z_), Q, S.set(sit ? .9 : .78, 1, sit ? 1.1 : .66)).toArray(this.soft.instanceMatrix.array, n++ * 16); } this.soft.count = n; this.soft.visible = n > 0; this.soft.instanceMatrix.needsUpdate = true;
    for (const [d, e] of near) { const D = e[4].mat ? INSIDE : [LODS[0][0], LODS[1][0]]; this.draw(e, d < D[0] * k ? 0 : d < D[1] * k ? 1 : 2, d < 46 && !e[4].inside); }
    const send = (l) => { l.o.count = l.n; l.o.visible = l.n > 0 || l === this.farPool; /* that one keeps an eye on the camera */ if (!l.n) return; for (const [a, s] of [[l.o.instanceMatrix, 16], ...l.a.map((q) => [q, 4])]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * s); a.needsUpdate = true; } }; for (const p of this.people) if (p.pools) p.pools.forEach(send); send(this.farPool); send(this.shade);
  }
  row(P, move, phase, speed) { const m = P.moves[move] ?? P.moves.idle, u = phase + (move === 'walk' ? speed / (m.speed * m.dur) : speed / m.dur) * env.uTime.value, f = (u - Math.floor(u)) * m.n, i = Math.floor(f) % m.n; return [P.row + m.at + i, P.row + m.at + (i + 1) % m.n, f - Math.floor(f)]; }
  draw([x, y, z, yaw, o], lod, cast) {
    const seed = o.seed ?? 0, who = o.who ?? this.who(seed), P = this.people[who]; if (!P) return; let l = this.farPool; if (P.pools && this.warm >= P.open) while (lod < 2) { if (P.pools[lod].n < P.pools[lod].cap) { l = P.pools[lod]; break; } lod++; }
    const L = o.look ?? this.look(who, seed), s = o.scale ?? L.scale, wd = o.wide ?? L.wide, w = s * wd, move = o.move ?? 'walk', [a, b, f] = this.row(P, move, o.phase ?? 0, o.speed ?? (move === 'walk' || move.startsWith('bike') ? 0 : 1)), mix = o.from ? o.mix ?? 0 : 0, r0 = mix ? this.row(P, o.from, o.fromPhase ?? 0, o.from === 'walk' || o.from.startsWith('bike') ? 0 : 1)[0] : 0; let g = L.gear; if (o.bare) g &= ~BAGS; if (o.gear !== undefined) g = o.gear; if (this.dark) g &= ~(GEAR.glasses | GEAR.sunhat); if (move === 'phone') g |= GEAR.phone; if (o.inside) g = (g & ~GEAR.sunhat) | o.inside; const hat = g & GEAR.helmet ? L.helmet : L.hat;
    if (o.mat) M.copy(o.mat).scale(S.set(wd, 1, wd)); else M.compose(X.set(x, y + (STAND.has(move) ? P.lift * s : 0), z), Q.setFromAxisAngle(UP, -yaw), S.set(w, s, w));
    const put = (l) => { if (l.n >= l.cap) return; const i = l.n++, j = i * 4; M.toArray(l.o.instanceMatrix.array, i * 16); const [A, B, C, D] = l.a.map((q) => q.array); A[j] = a; A[j + 1] = b; A[j + 2] = f; A[j + 3] = mix; B[j] = r0; B[j + 1] = g; B[j + 2] = L.fat; B[j + 3] = who; C[j] = L.top; C[j + 1] = L.low; C[j + 2] = L.shoe; C[j + 3] = L.bag; D[j] = L.hair; D[j + 1] = L.skin; D[j + 2] = hat; D[j + 3] = L.sack; }; put(l); if (cast) put(this.shade);
  }
  who(seed) { return Math.abs(Math.imul(seed | 0, 2654435761) >>> 8) % this.people.length; }
}
export { GEAR };
let shared; /** The one crowd that walkers and cafe guests share. */
export const crowd = (scene, o) => (shared ??= new Crowd(scene, o));
