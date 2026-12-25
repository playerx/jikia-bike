// Real props and trees, made by tools/bake_props.mjs from Poly Haven models (CC0). Loads public/props once and gives back geometry with materials.
//   const R = await loadRealProps(renderer)
//   R.<prop> = { near: { geometry, material }, far: { geometry, material }, size: [w, h, d] }      all props share one material
//   R.trees.<kind> = { near: [{ wood, leaf }, { wood, leaf }], mid: [the same two], far: [{ geometry, material }, ...], size }   wood, leaf = { geometry, material, depth }
// Trees cross-fade by themselves (leaf clusters shrink away one by one, the wood of both stages stands together for that stretch, far cards are dithered): near ends and mid begins at FADE.near, mid ends and far begins at FADE.mid (metres from the eye). So the pools must overlap there.
import * as THREE from 'three'; import { env, wire } from './env.js'; import { openFile, fetchPacked } from '../worldfile.js';
export const FADE = { near: [24, 31], mid: [78, 94] }, NEVER = 1e7, FAR_VIEWS = 8;
const MOON = 'vec3(-.4518, .6225, .6426)'; // where sky.js puts the moon

async function pic(url, { srgb = false, crop, repeat = false, aniso = 8 } = {}, renderer) {
  const r = await fetch(url); if (!r.ok || !/image/.test(r.headers.get('content-type') ?? '')) throw new Error('missing ' + url); const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, b = await r.blob(), m = crop ? await createImageBitmap(b, ...crop, o) : await createImageBitmap(b, o);
  const t = new THREE.Texture(m); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(aniso, renderer?.capabilities.getMaxAnisotropy() ?? 1); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.onUpdate = () => { t.image.close?.(); t.onUpdate = null; }; t.needsUpdate = true; renderer?.initTexture(t); return t;
}
function geometryOf(d, e) { // slice one mesh out of the shared buffers
  const g = new THREE.BufferGeometry(), a = d.buf, v = e.v0, n = e.nv, P = new Float32Array(n * 3), k = e.s / 32767; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] = a.p[(v + i) * 4 + q] * k + e.o[q];
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const s = (name, b, m) => g.setAttribute(name, new THREE.BufferAttribute(b.slice(v * m, (v + n) * m), m, true)); s('normal', a.n, 4); s('uv', a.u, 2); s('aV', a.x, 4); s('aT', a.t, 4);
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(a.i.subarray(e.i0, e.i0 + e.ni)) : a.i.slice(e.i0, e.i0 + e.ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

// ------------------------------------------------------------------------------------------ shaders
/* Shared by every tree part: which stage shows at this distance, wind, and the light that reaches a point inside the crown.
   uFade = comes in from x to y, goes out from z to w. uCrown = centre and radius of the crown in the model's space. */
const TREE_V = /* glsl */`uniform vec4 uFade, uCrown; uniform float uTall;
#ifndef LAMPS_IN
uniform float uTime; uniform vec3 uSun, uEye;
#endif
vec3 org() { return (modelMatrix * instanceMatrix[3]).xyz; } float sizeOf() { return length(instanceMatrix[1].xyz); }
vec3 sway(vec3 p, vec3 o) { float k = smoothstep(.12, 1., p.y / uTall), g = .65 + .45 * sin(uTime * .37 + o.x * .045 + o.z * .03); vec2 d = vec2(sin(uTime * 1.15 + o.x) + .5 * sin(uTime * 2.6 + p.z * .7 + o.z), .8 * cos(uTime * .95 + o.z) + .5 * sin(uTime * 2.2 + p.x * .8)); return vec3(d.x, 0., d.y).xyz * k * g * uTall * .0042; }`;
const LIT_V = /* glsl */`vec3 L_ = uSun.y > -.03 ? uSun : ${MOON}; vec3 o_ = org(); mat3 im_ = mat3(instanceMatrix); float s_ = sizeOf(); vec3 Lo_ = normalize(transpose(im_) * L_);`;
const FADE_F = /* glsl */`varying vec2 vF; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
const FADE_CUT = 'if (vF.x < .999 || vF.y > .001) { float n_ = ign(gl_FragCoord.xy); if (n_ >= vF.x || n_ < vF.y) discard; }';
const TINT_V = /* glsl */`vec3 vary(vec3 o) { vec2 q = fract(o.xz * vec2(.7123, .3719)); q = fract(q + dot(q, q.yx + 19.19)); return (.9 + .2 * q.x) * mix(vec3(1.07, 1., .86), vec3(.94, 1., 1.07), q.y); }`;
const uni = (s, m) => { for (const [k, v] of Object.entries(m.userData.u)) s.uniforms[k] = v; for (const k of ['uTime', 'uSun', 'uEye']) s.uniforms[k] ??= env[k]; };
const LEAF_LIGHT = /* glsl */`
varying vec3 vLit; varying vec3 vTint; float gThrough, gGloss, gSolid = 0.; vec3 gLeaf; // vLit: sun, sky, gloss
void RE_Direct_Leaf(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
  float nl = dot(gn, dl.direction), front = clamp(mix(nl * .72 + .28, nl, gSolid), 0., 1.), back = clamp(.42 - nl * .58, 0., 1.), thru = pow(clamp(-dot(gv, dl.direction), 0., 1.), 4.); vec3 c = dl.color * vLit.x;
  r.directDiffuse += c * BRDF_Lambert(m.diffuseColor) * front; r.directDiffuse += c * BRDF_Lambert(gLeaf) * gThrough * (back * .62 + thru * 1.15);
  ReflectedLight t = ReflectedLight(vec3(0.), vec3(0.), vec3(0.), vec3(0.)); RE_Direct_Physical(dl, gp, gn, gv, gc, m, t); r.directSpecular += t.directSpecular * vLit.x * gGloss;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`;
const LEAF_AO = /* glsl */`{ float k_ = vLit.y; reflectedLight.indirectDiffuse *= k_; reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * gThrough * .35 * gLeaf / max(diffuseColor.rgb, .02); reflectedLight.indirectSpecular *= k_ * k_ * gGloss * .7; }`;
/** Colour of light that has gone through a leaf or petal: greens turn yellow-green, violets turn pinker. */
const THROUGH = 'gLeaf = diffuseColor.rgb; { float g_ = smoothstep(.0, .06, gLeaf.g - gLeaf.b); gLeaf = mix(gLeaf * vec3(1.12, .98, 1.12) + vec3(.02, .012, .03), gLeaf * vec3(1.32, 1.18, .5) + vec3(.01, .012, 0.), g_); }';

function leafMaterial(tex, u) {
  const m = new THREE.MeshStandardMaterial({ map: tex.leaf, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62, metalness: 0 }); m.userData.u = u;
  wire(m, (s) => { uni(s, m); s.uniforms.tNrm = { value: tex.leafN };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aV, aT; varying vec3 vLit, vTint; varying vec2 vF; varying float vPh; uniform vec3 uLeaf; uniform float uSlim;\n${TREE_V}${TINT_V}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIT_V}
      float d_ = distance(uEye, o_), ph_ = normal4.w; vPh = aT.a < .5 ? -1. : fract(ph_ * 7.31 + .5); /* below 0: solid bark of a palm trunk */ vF = vec2(1. - smoothstep(uFade.z, uFade.w, d_), 1. - smoothstep(uFade.x, uFade.y, d_)); vec3 nO_ = normalize(normal);
      float lit_ = aV.x + aV.y * 1.5 * dot(nO_, Lo_); vLit = vec3(clamp(lit_ * 1.35, .02, 1.), aV.z, aV.w); vTint = aT.rgb * 2. * vary(o_) * mix(vec3(1.), uLeaf, aT.a);
      if (d_ > uFade.w || d_ < uFade.x) transformed = vec3(0.); else { transformed += sway(position, o_); transformed += nO_ * sin(uTime * (3.2 + ph_) + ph_ * 21. + o_.x) * .012 * aT.a; }`).replace('#include <beginnormal_vertex>', 'vec4 normal4 = aN; vec3 objectNormal = normal;')
      .replace('attribute vec4 aV, aT;', 'attribute vec4 aV, aT, aN;')
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
        { vec3 c_ = (modelMatrix * instanceMatrix * vec4(uCrown.xyz, 1.)).xyz, q_ = vSunShadowWorldPosition.xyz - c_; q_.y *= 1. - uSlim; float R_ = uCrown.w * s_, b_ = dot(q_, L_), h_ = b_ * b_ - dot(q_, q_) + R_ * R_; vSunShadowWorldPosition.xyz += L_ * clamp(h_ > 0. ? sqrt(h_) - b_ : 0., 0., 2. * R_) * .92; } // the crown's own shade is baked, so ask the shadow map from outside it
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tNrm; varying vec2 vF; varying float vPh;`).replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`)
      .replace('#include <map_fragment>', `float in_ = clamp((1. - vF.y) * 1.6 - vPh * .6, 0., 1.), out_ = clamp(vF.x * 1.6 - vPh * .6, 0., 1.), keep_ = min(in_, out_); if (keep_ < .01) discard;
      vec4 t_ = texture2D(map, vMapUv); vec3 px_ = dFdx(vWp), py_ = dFdy(vWp), gn_ = normalize(cross(px_, py_)); vec2 ux_ = dFdx(vMapUv), uy_ = dFdy(vMapUv); vec2 sz_ = vec2(textureSize(map, 0)); float lod_ = max(0., .5 * log2(max(dot(ux_ * sz_, ux_ * sz_), dot(uy_ * sz_, uy_ * sz_)))), eo_ = abs(dot(gn_, normalize(uEye - vWp)));
      diffuseColor.a = t_.a * (1. + lod_ * .22) * smoothstep(.15, .44, eo_) * smoothstep(0., .8, keep_); if (vPh < 0.) { diffuseColor.a = 1.; gSolid = 1.; } diffuseColor.rgb = t_.rgb * vTint;`)
      .replace('#include <normal_fragment_begin>', `vec3 nt_ = texture2D(tNrm, vMapUv).xyz; vec3 normal = normalize(vNormal); float det_ = ux_.x * uy_.y - uy_.x * ux_.y; vec3 T_ = (px_ * uy_.y - py_ * ux_.y) * sign(det_), B_ = (px_ * uy_.x - py_ * ux_.x) * sign(det_); T_ = normalize(T_ + 1e-9); B_ = normalize(B_ + 1e-9); vec2 dn_ = nt_.xy * 2. - 1.;
      normal = normalize(normal + mat3(viewMatrix) * (T_ * dn_.x + B_ * dn_.y) * .85); vec3 nonPerturbedNormal = normal; float faceDirection = 1.; gThrough = nt_.z; gGloss = .35 + vLit.z; ${THROUGH}`).replace('#include <normal_fragment_maps>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, vLit.z);').replace('#include <aomap_fragment>', LEAF_AO);
  }, 'rleaf'); return m;
}
function woodMaterial(tex, u, key) { // bark laid on from the sides, so it needs no texture coordinates
  const m = new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0 }); m.userData.u = { ...u, tBark: { value: tex[key] } };
  wire(m, (s) => { uni(s, m); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aV, aT; varying vec3 vLit, vTint, vOp, vOn; varying vec2 vF; uniform vec3 uBark;\n${TREE_V}${TINT_V}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIT_V}
      float d_ = distance(uEye, o_); vF = vec2(1. - smoothstep(uFade.z, uFade.w, d_), 1. - smoothstep(uFade.x, uFade.y, d_)); vLit = vec3(1., aV.z, 0.); vTint = aT.rgb * 2. * uBark * mix(vec3(1.), vary(o_), .6); vOp = position + o_ * .37; vOn = normal; if (d_ > uFade.w || d_ < uFade.x) transformed = vec3(0.); else transformed += sway(position, o_);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tBark; uniform float uTile, uBump; varying vec3 vLit, vTint, vOp, vOn;`).replace('#include <map_fragment>', `
      vec3 w_ = pow(abs(normalize(vOn)), vec3(4.)); w_ /= w_.x + w_.y + w_.z; vec3 q_ = vOp * uTile; vec3 b_ = texture2D(tBark, q_.zy).rgb * w_.x + texture2D(tBark, q_.xy).rgb * w_.z + texture2D(tBark, q_.xz * .7).rgb * w_.y; diffuseColor.rgb = b_ * vTint;`)
      .replace('#include <normal_fragment_maps>', `{ float h_ = dot(b_, vec3(.33)) * uBump / max(1., pow(max(length(dFdx(q_)), length(dFdy(q_))) * 400., 1.5)); vec3 sx_ = dFdx(-vViewPosition), sy_ = dFdy(-vViewPosition), r1_ = cross(sy_, normal), r2_ = cross(normal, sx_); float dt_ = dot(sx_, r1_); vec3 gr_ = sign(dt_) * (dFdx(h_) * r1_ + dFdy(h_) * r2_); normal = normalize(abs(dt_) * normal - clamp(gr_, -abs(dt_) * 1.5, abs(dt_) * 1.5)); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.42, 1., vLit.y); reflectedLight.indirectSpecular *= vLit.y * vLit.y;'); }, 'rwood'); return m;
}
/** Far trees: a card that always faces the eye and shows the two nearest of 8 pictures of the tree. */
const FAR_V = /* glsl */`uniform vec4 uRow; // first row, height of the picture's middle, half its size, rows in all
void farCard(vec3 toEye, out vec3 p, out float view) { vec3 d = normalize(vec3(toEye.x, 0., toEye.z) + 1e-5), r = vec3(d.z, 0., -d.x); view = atan(d.x, d.z) / 6.2831853 * ${FAR_VIEWS}. + ${FAR_VIEWS}.; p = r * position.x * uRow.z + vec3(0., uRow.y + position.y * uRow.z, 0.); }`;
const FAR_UV = /* glsl */`vec2 cell(float v) { vec2 q = clamp(vQ, .006, .994); return vec2((mod(v, ${FAR_VIEWS}.) + q.x) / ${FAR_VIEWS}., (uRow.x + 1. - q.y) / uRow.w); }`;
function farMaterial(tex, u) {
  const m = new THREE.MeshStandardMaterial({ map: tex.far, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .8, metalness: 0 }); m.userData.u = u;
  wire(m, (s) => { uni(s, m); s.uniforms.tNrm = { value: tex.farN }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vTint, vLo; varying vec2 vF, vQ; flat varying float vView; flat varying mat3 vRot; ${TREE_V}${TINT_V}${FAR_V}`).replace('#include <begin_vertex>', `${LIT_V}\nvec3 transformed; float view_; farCard(transpose(im_) * (uEye - o_), transformed, view_); vView = view_; vQ = position.xy * .5 + .5; vTint = vary(o_); vLo = Lo_; vRot = mat3(viewMatrix) * im_ / s_; float d_ = distance(uEye, o_); vF = vec2(1. - smoothstep(uFade.z, uFade.w, d_), 1. - smoothstep(uFade.x, uFade.y, d_)); if (d_ < uFade.x) transformed = vec3(0.);`)
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
        vSunShadowWorldPosition.xyz += L_ * uCrown.w * s_ * 1.25;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tNrm; uniform vec4 uRow; varying vec3 vLo; varying vec2 vQ; flat varying float vView; flat varying mat3 vRot; ${FADE_F}${FAR_UV} uniform vec3 uLeaf; uniform float uShine;`).replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT.replace('varying vec3 vLit;', 'vec3 vLit;')}`)
      .replace('#include <map_fragment>', `${FADE_CUT}
      float v0_ = floor(vView), k_ = smoothstep(.25, .75, vView - v0_); vec2 c0_ = cell(v0_), c1_ = cell(v0_ + 1.), gx_ = dFdx(vQ) / vec2(${FAR_VIEWS}., -uRow.w), gy_ = dFdy(vQ) / vec2(${FAR_VIEWS}., -uRow.w); vec4 a0_ = textureGrad(map, c0_, gx_ * .6, gy_ * .6), a1_ = textureGrad(map, c1_, gx_ * .6, gy_ * .6), t_ = mix(a0_, a1_, k_); t_.rgb = mix(a0_.rgb * a0_.a, a1_.rgb * a1_.a, k_) / max(t_.a, .01);
      vec2 ts_ = vec2(textureSize(map, 0)); float lod_ = max(0., .5 * log2(max(dot(gx_ * ts_, gx_ * ts_), dot(gy_ * ts_, gy_ * ts_)))); diffuseColor = vec4(t_.rgb * vTint, t_.a * (1. + lod_ * .2));`)
      .replace('#include <normal_fragment_begin>', `vec4 n0_ = textureGrad(tNrm, c0_, gx_ * .6, gy_ * .6), n1_ = textureGrad(tNrm, c1_, gx_ * .6, gy_ * .6); diffuseColor.rgb *= mix(1., .55 + .9 * smoothstep(.0, .6, mix(n0_.z, n1_.z, k_)), .45); /* sharper than the mip level asks for, with deeper gaps between the leaf masses */ vec2 ne_ = mix(n0_.xy, n1_.xy, k_) * 2. - 1.; float va_ = vView / ${FAR_VIEWS}. * 6.2831853; vec3 no_ = normalize(vec3(cos(va_), 0., -sin(va_)) * ne_.x + vec3(0., ne_.y, 0.) + vec3(sin(va_), 0., cos(va_)) * sqrt(max(.02, 1. - dot(ne_, ne_)))); vec3 normal = normalize(vRot * no_), nonPerturbedNormal = normal; float faceDirection = 1., open_ = mix(n0_.z, n1_.z, k_), lf_ = mix(n0_.w, n1_.w, k_); diffuseColor.rgb *= .9 * mix(vec3(1.), uLeaf, lf_); vLit = vec3(clamp((open_ + min(open_ * 1.1, .55) * dot(no_, vLo)) * 1.35, .02, 1.), min(open_ * 1.25 + .06, 1.), 0.); gThrough = .7 * lf_; gGloss = uShine; ${THROUGH}`).replace('#include <normal_fragment_maps>', '').replace('#include <aomap_fragment>', LEAF_AO); }, 'rfar'); return m;
}
function depthMaterial(kind, u) { // what the sun sees; stages switch without a fade here
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.userData.u = u; m.onBeforeCompile = (s) => { uni(s, m); const far = kind === 'far';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TREE_V}${far ? `${FAR_V} varying vec2 vQ; flat varying float vView; varying float vCut;` : ''}`).replace('#include <begin_vertex>', `vec3 transformed = position, o_ = org(); float d_ = distance(uEye, o_), a_ = (uFade.x + uFade.y) * .5, b_ = (uFade.z + uFade.w) * .5; ${far ? 'float view_; vec3 l_ = normalize(transpose(mat3(instanceMatrix)) * vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])); farCard(l_, transformed, view_); vView = view_; vQ = position.xy * .5 + .5; { float h_ = smoothstep(.45, .8, l_.y); vec3 u_ = normalize(vec3(0., 1., 0.) - l_ * l_.y), a0_ = vec3(0., uCrown.y, 0.); transformed = mix(transformed, vec3(transformed.x, 0., transformed.z) + a0_ + u_ * (transformed.y - uCrown.y), h_); vCut = h_ * clamp((uCrown.y - uCrown.w * .8 - uRow.y) / uRow.z * .5 + .5, 0., 1.); } /* a high sun gets a leaning card without the trunk */ if (d_ < a_) transformed = vec3(0.);' : 'transformed += sway(position, o_); if (d_ > b_) transformed = vec3(0.);'}`);
    if (kind === 'leaf') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec2 ux_ = dFdx(vMapUv), uy_ = dFdy(vMapUv); vec2 sz_ = vec2(textureSize(map, 0)); diffuseColor.a = texture2D(map, vMapUv).a * (1. + max(0., .5 * log2(max(dot(ux_ * sz_, ux_ * sz_), dot(uy_ * sz_, uy_ * sz_)))) * .16);');
    if (far) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uRow; varying vec2 vQ; flat varying float vView; varying float vCut; ${FAR_UV}`).replace('#include <map_fragment>', `diffuseColor.a = textureLod(map, cell(floor(vView + .5)), 1.).a * step(vCut, vQ.y);`); }; m.customProgramCacheKey = () => 'rdepth' + kind; return m;
}
/** One material for all props: sheet with alpha, normals and roughness; leaves on it let light through. aV = metal, leaf, shade, sway */
function propMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex.prop, normalMap: tex.propN, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }); m.normalScale.set(1, 1);
  wire(m, (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 aV, aT; varying vec4 vX; varying vec3 vTint;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvX = aV; vTint = aT.rgb * 2.; 
      #ifdef USE_INSTANCING
      { vec2 o_ = instanceMatrix[3].xz; transformed.xz += vec2(sin(uTime * 1.7 + o_.x + position.y * 5.), cos(uTime * 1.3 + o_.y + position.x * 6.)) * .014 * aV.w; }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vX; varying vec3 vTint;').replace('#include <map_fragment>', 'vec4 t_ = texture2D(map, vMapUv); vec2 gx_ = dFdx(vMapUv), gy_ = dFdy(vMapUv); diffuseColor = vec4(t_.rgb * vTint, t_.a * (1. + vX.y * .2 * max(0., .5 * log2(max(dot(gx_, gx_), dot(gy_, gy_)) * 4194304.))));')
      .replace('#include <roughnessmap_fragment>', 'vec3 nr_ = texture2D(normalMap, vNormalMapUv).xyz; float roughnessFactor = clamp(nr_.z, .12, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vX.x;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(nr_.xy * 2. - 1., 0.); mapN.z = sqrt(max(0., 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nif (vX.y > .01) reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb * vec3(1.35, 1.35, .6)) * vX.y * clamp(.35 - .65 * dot(normal, directLight.direction), 0., 1.) * .8;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vX.z; reflectedLight.indirectSpecular *= vX.z; reflectedLight.directDiffuse *= mix(1., vX.z, .3);'); }, 'rprop'); return m;
}

const BARK = { jacaranda: ['barkR', '#d8cdc4', .8, 1.7], plane: ['barkP', '#ffffff', .62, .95, [1, 1, 1], .3, .010], nettle: ['barkR', '#dcdad6', .55, 1.9], orange: ['barkR', '#cfc6b6', 1.6, 1.7, [1.75, 1.5, 1.0], 1.1], olive: ['barkR', '#d2cabb', .9, 1.9],
  palm: ['barkR', '#ffffff', .8, 1.9, [.70, .65, .86], .5], pine: ['barkR', '#dcb898', .42, 2.0, [.86, .88, .92], .25, .09], cypress: ['barkR', '#d2c4b2', .8, 1.6, [1.3, 1.2, 1.15], .2] };
let once = null;
/** Loads everything (about 4 MB) and returns the table described at the top. Later calls give the same promise. */
export function loadRealProps(renderer, base = 'props/') { return once ??= load(renderer, base).catch((e) => { once = null; throw e; }); }
async function load(renderer, base) {
  const bin = fetchPacked(base + 'props.json').then((b) => openFile(b)), P = (n, o) => pic(base + n, o, renderer), S = { srgb: true }, far = Promise.all([P('far.webp', { ...S, aniso: 2 }), P('farn.webp', { aniso: 2 })]).catch(() => [null, null]);
  const [d, leaf, leafN, prop, propN, barkP, barkR, [f, fn]] = await Promise.all([bin, P('leaves.webp', { ...S, aniso: 4 }), P('leavesn.webp', { aniso: 2 }), P('props.webp', S), P('propsn.webp'), P('bark.webp', { ...S, crop: [0, 0, 512, 512], repeat: true }), P('bark.webp', { ...S, crop: [0, 512, 512, 512], repeat: true }), far]), tex = { leaf, leafN, prop, propN, barkP, barkR, far: f, farN: fn };
  const R = { trees: {}, tex }, M = propMaterial(tex), kinds = Object.keys(d.trees), quad = new THREE.PlaneGeometry(2, 2); quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  for (const k of kinds) { const o = d.trees[k], [bk, tint, tile, lift, leafTint = [1, 1, 1], shine = .3, bump = .05] = BARK[k], T = R.trees[k] = { near: [{}, {}], mid: [{}, {}], far: [], size: o.size, sizes: [o.size, (o.other ?? o).size] }; let made = null;
    for (const v of [0, 1]) { // the two trees of a kind share their materials, unless they differ in size as the two palms do
      if (!v || o.other) { const { crown, size } = v ? o.other : o, c = { uCrown: { value: new THREE.Vector4(...crown) }, uTall: { value: size[1] }, uSlim: { value: o.slim ?? 0 }, uBark: { value: new THREE.Color(tint).multiplyScalar(lift) }, uTile: { value: tile }, uLeaf: { value: new THREE.Vector3(...leafTint) }, uShine: { value: shine }, uBump: { value: bump } }, stage = (a, b, z, w) => ({ ...c, uFade: { value: new THREE.Vector4(a, b, z, w) } }), un = stage(-2, -1, ...FADE.near), um = stage(...FADE.near, ...FADE.mid), uf = stage(...FADE.mid, NEVER, NEVER + 1);
        made = { uf, size, mats: { near: { wood: woodMaterial(tex, un, bk), leaf: leafMaterial(tex, un) }, mid: { wood: woodMaterial(tex, um, bk), leaf: leafMaterial(tex, um) } }, dep: { wood: depthMaterial('wood', um), leaf: depthMaterial('leaf', um) } }; }
      const { mats, dep, uf, size } = made; for (const e of d.list) if (e.name === k && e.v === v) { const g = geometryOf(d, e); if (e.part === 'leaf') g.setAttribute('aN', g.attributes.normal); g.setAttribute('normal', new THREE.BufferAttribute(three(g.attributes.normal), 3, true)); T[e.lod][v][e.part] = { geometry: g, material: mats[e.lod][e.part], depth: dep[e.part] }; }
      if (f) { const h = Math.max(size[0] * .53, size[1] * .515), u = { ...uf, uRow: { value: new THREE.Vector4(kinds.indexOf(k) * 2 + v, size[1] * .5, h, kinds.length * 2) } }; T.far.push({ geometry: quad, material: farMaterial(tex, u), depth: depthMaterial('far', u) }); } } }
  for (const e of d.list) if (e.part === 'prop') { const o = R[e.name] ??= { size: e.size }, g = geometryOf(d, e); g.setAttribute('normal', new THREE.BufferAttribute(three(g.attributes.normal), 3, true)); o[e.lod] = { geometry: g, material: M }; } R.material = M; return R;
}
const three = (a) => { const n = a.count, o = new Int8Array(n * 3); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) o[i * 3 + q] = a.array[i * 4 + q]; return o; };
