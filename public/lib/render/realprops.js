// Real props and trees, made by tools/bake_props.mjs from Poly Haven models (CC0). Loads public/props once and gives back geometry with materials. WebGPU edition (TSL).
//   const R = await loadRealProps(renderer)
//   R.<prop> = { near: { geometry, material }, far: { geometry, material }, size: [w, h, d] }      all props share one material
//   R.trees.<kind> = { near: [{ wood, leaf }, { wood, leaf }], mid: [the same two], far: [{ geometry, material }, ...], size }   wood, leaf = { geometry, material }
// Trees cross-fade by themselves (leaf clusters shrink away one by one, the wood of both stages stands together for that stretch, far cards are dithered): near ends and mid begins at FADE.near, mid ends and far begins at FADE.mid (metres from the eye). So the pools must overlap there.
import * as THREE from 'three'; import { env, wire } from './env.js'; import { openFile, fetchPacked } from '../worldfile.js';
import { Fn, If, property, varying, attribute, uniform, referenceAttribute, texture, textureSize, float, vec2, vec3, vec4, mix, max, min, dot, length, distance, pow, sqrt, normalize, cross, abs, fract, floor, sin, cos, clamp, smoothstep, select, step, sign, mod, atan, log2, dFdx, dFdy, uv, positionGeometry, positionLocal, positionWorld, positionView, positionViewDirection, normalView, normalViewGeometry, cameraViewMatrix, modelWorldMatrix, diffuseColor, roughness, screenCoordinate, BRDF_Lambert } from 'three/tsl';
export const FADE = { near: [24, 31], mid: [78, 94] }, NEVER = 1e7, FAR_VIEWS = 8;
const MOON = vec3(-.4518, .6225, .6426); // where sky.js puts the moon

async function pic(url, { srgb = false, crop, repeat = false, aniso = 8 } = {}, renderer) {
  const r = await fetch(url); if (!r.ok || !/image/.test(r.headers.get('content-type') ?? '')) throw new Error('missing ' + url); const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, b = await r.blob(), m = crop ? await createImageBitmap(b, ...crop, o) : await createImageBitmap(b, o);
  const t = new THREE.Texture(m); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(aniso, renderer?.getMaxAnisotropy?.() ?? 4); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; renderer?.initTexture(t); return t; // the bitmap stays open: the WebGPU backend reads it again later
}
function geometryOf(d, e) { // slice one mesh out of the shared buffers
  const g = new THREE.BufferGeometry(), a = d.buf, v = e.v0, n = e.nv, P = new Float32Array(n * 3), k = e.s / 32767; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] = a.p[(v + i) * 4 + q] * k + e.o[q];
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const s = (name, b, m) => g.setAttribute(name, new THREE.BufferAttribute(b.slice(v * m, (v + n) * m), m, true)); s('normal', a.n, 4); s('uv', a.u, 2); s('aV', a.x, 4); s('aT', a.t, 4);
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(a.i.subarray(e.i0, e.i0 + e.ni)) : a.i.slice(e.i0, e.i0 + e.ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

// ------------------------------------------------------------------------------------------ shaders
/* Shared by every tree part: which stage shows at this distance, wind, and the light that reaches a point inside the crown.
   uFade = comes in from x to y, goes out from z to w. uCrown = centre and radius of the crown in the model's space. */
const uniforms = new WeakMap(), U = (u) => { let o = uniforms.get(u); if (!o) { o = {}; for (const [k, v] of Object.entries(u)) o[k] = uniform(v.value); uniforms.set(u, o); } return o; };
/** The instance of a tree: its origin, axes and size, and small helpers in its frame. */
function tree(u) {
  const im = referenceAttribute('instanceMatrix', 'mat4'), c0 = im.element(0).xyz, c1 = im.element(1).xyz, c2 = im.element(2).xyz, org = modelWorldMatrix.mul(im.element(3)).xyz, size = length(c1);
  const toW = (v) => c0.mul(v.x).add(c1.mul(v.y)).add(c2.mul(v.z)), toL = (v) => vec3(dot(c0, v), dot(c1, v), dot(c2, v)); // the instance's rotation, and its transpose
  const sway = (p, o) => { const k = smoothstep(.12, 1, p.y.div(u.uTall)), g = sin(env.uTime.mul(.37).add(o.x.mul(.045)).add(o.z.mul(.03))).mul(.45).add(.65), d = vec2(sin(env.uTime.mul(1.15).add(o.x)).add(sin(env.uTime.mul(2.6).add(p.z.mul(.7)).add(o.z)).mul(.5)), cos(env.uTime.mul(.95).add(o.z)).mul(.8).add(sin(env.uTime.mul(2.2).add(p.x.mul(.8))).mul(.5))); return vec3(d.x, 0, d.y).mul(k).mul(g).mul(u.uTall).mul(.0042); };
  const L = select(env.uSun.y.greaterThan(-.03), env.uSun, MOON), Lo = normalize(toL(L)), d = distance(env.uEye, org), fade = vec2(smoothstep(u.uFade.z, u.uFade.w, d).oneMinus(), smoothstep(u.uFade.x, u.uFade.y, d).oneMinus());
  const vary = (o) => { const q0 = fract(o.xz.mul(vec2(.7123, .3719))), q = fract(q0.add(dot(q0, q0.yx.add(19.19)))); return mix(vec3(1.07, 1, .86), vec3(.94, 1, 1.07), q.y).mul(q.x.mul(.2).add(.9)); };
  return { im, c0, c1, c2, org, size, toW, toL, sway, L, Lo, d, fade, vary };
}
/** Colour of light that has gone through a leaf or petal: greens turn yellow-green, violets turn pinker. */
const through = (c) => { const g_ = smoothstep(0, .06, c.g.sub(c.b)); return mix(c.mul(vec3(1.12, .98, 1.12)).add(vec3(.02, .012, .03)), c.mul(vec3(1.32, 1.18, .5)).add(vec3(.01, .012, 0)), g_); };
/** Leaves let the sun through: front and back are lit, and what the sun shines through glows. vLit = sun, sky, gloss. */
function leafLighting(m, { vLit, gThrough, gGloss, gSolid, gLeaf }) {
  m._direct = ({ lightDirection, lightColor, reflectedLight, ...rest }, builder, dir) => {
    const nl = dot(normalView, lightDirection), front = clamp(mix(nl.mul(.72).add(.28), nl, gSolid), 0, 1), back = clamp(nl.mul(-.58).add(.42), 0, 1), thru = pow(clamp(dot(positionViewDirection, lightDirection).negate(), 0, 1), 4), c = lightColor.mul(vLit.x);
    reflectedLight.directDiffuse.addAssign(c.mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })).mul(front)); reflectedLight.directDiffuse.addAssign(c.mul(BRDF_Lambert({ diffuseColor: gLeaf })).mul(gThrough).mul(back.mul(.62).add(thru.mul(1.15))));
    const t = { directDiffuse: vec3(0).toVar(), directSpecular: vec3(0).toVar(), indirectDiffuse: vec3(0).toVar(), indirectSpecular: vec3(0).toVar() }; dir({ lightDirection, lightColor, reflectedLight: t, ...rest }, builder); reflectedLight.directSpecular.addAssign(t.directSpecular.mul(vLit.x).mul(gGloss)); };
  m._after = (c) => { const k_ = vLit.y, r = c.reflectedLight; r.indirectDiffuse.mulAssign(k_); r.indirectDiffuse.addAssign(r.indirectDiffuse.mul(gThrough).mul(.35).mul(gLeaf).div(max(diffuseColor.rgb, .02))); r.indirectSpecular.mulAssign(k_.mul(k_).mul(gGloss).mul(.7)); };
}
const lodOf = (g1, g2) => max(0, log2(max(dot(g1, g1), dot(g2, g2))).mul(.5));
const CAST = (FADE.mid[0] + FADE.mid[1]) * .5; // the detailed stages throw shadows up to here, the cards from here

function leafMaterial(tex, u0) {
  const u = U(u0), m = new THREE.MeshStandardNodeMaterial({ map: tex.leaf, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62, metalness: 0 });
  const T = tree(u), aV = attribute('aV', 'vec4'), aT = attribute('aT', 'vec4'), aN = attribute('aN', 'vec4'), nO = normalize(attribute('normal', 'vec3'));
  const V = Fn(() => { const ph_ = aN.w, vPh = select(aT.a.lessThan(.5), float(-1), fract(ph_.mul(7.31).add(.5))), lit_ = aV.x.add(aV.y.mul(1.5).mul(dot(nO, T.Lo))); return vec4(clamp(lit_.mul(1.35), .02, 1), aV.z, aV.w, vPh); })();
  const vL = varying(V, 'vLitPh'), vLit = vL.xyz, vPh = vL.w, vF = varying(T.fade, 'vF'), vTint = varying(aT.rgb.mul(2).mul(T.vary(T.org)).mul(mix(vec3(1), u.uLeaf, aT.a)), 'vTint');
  const gThrough = property('float', 'gThrough'), gGloss = property('float', 'gGloss'), gSolid = property('float', 'gSolid'), gLeaf = property('vec3', 'gLeaf');
  wire(m, (m) => {
    m.positionNode = Fn(() => { const ph_ = aN.w, off = T.sway(positionGeometry, T.org).add(nO.mul(sin(env.uTime.mul(ph_.add(3.2)).add(ph_.mul(21)).add(T.org.x))).mul(.012).mul(aT.a)); return select(T.d.greaterThan(u.uFade.w).or(T.d.lessThan(u.uFade.x)), T.org, positionLocal.add(T.toW(off))); })();
    m.castShadowPositionNode = select(T.d.greaterThan(CAST), T.org, positionLocal.add(T.toW(T.sway(positionGeometry, T.org))));
    m.receivedShadowPositionNode = Fn(() => { const c_ = modelWorldMatrix.mul(T.im.mul(vec4(u.uCrown.xyz, 1))).xyz, q0 = positionWorld.sub(c_), q_ = vec3(q0.x, q0.y.mul(u.uSlim.oneMinus()), q0.z), R_ = u.uCrown.w.mul(T.size), b_ = dot(q_, T.L), h_ = b_.mul(b_).sub(dot(q_, q_)).add(R_.mul(R_)); return positionWorld.add(T.L.mul(clamp(select(h_.greaterThan(0), sqrt(h_).sub(b_), float(0)), 0, R_.mul(2))).mul(.92)); })(); // the crown's own shade is baked, so ask the shadow map from outside it
    const F = Fn(() => { const in_ = clamp(vF.y.oneMinus().mul(1.6).sub(vPh.mul(.6)), 0, 1), out_ = clamp(vF.x.mul(1.6).sub(vPh.mul(.6)), 0, 1), keep_ = min(in_, out_); keep_.lessThan(.01).discard();
      const t_ = texture(tex.leaf, uv()), px_ = dFdx(positionWorld), py_ = dFdy(positionWorld), gn_ = normalize(cross(px_, py_)), ux_ = dFdx(uv()), uy_ = dFdy(uv()), sz_ = vec2(textureSize(texture(tex.leaf), 0)), lod_ = lodOf(ux_.mul(sz_), uy_.mul(sz_)), eo_ = abs(dot(gn_, normalize(env.uEye.sub(positionWorld))));
      const a = t_.a.mul(lod_.mul(.22).add(1)).mul(smoothstep(.15, .44, eo_)).mul(smoothstep(0, .8, keep_)).toVar(); gSolid.assign(0); If(vPh.lessThan(0), () => { a.assign(1); gSolid.assign(1); }); const c = t_.rgb.mul(vTint); gLeaf.assign(through(c));
      const nt_ = texture(tex.leafN, uv()).xyz, det_ = ux_.x.mul(uy_.y).sub(uy_.x.mul(ux_.y)), T_ = normalize(px_.mul(uy_.y).sub(py_.mul(ux_.y)).mul(sign(det_)).add(1e-9)), B_ = normalize(px_.mul(uy_.x).sub(py_.mul(ux_.x)).mul(sign(det_)).add(1e-9)), dn_ = nt_.xy.mul(2).sub(1); gThrough.assign(nt_.z); gGloss.assign(vLit.z.add(.35));
      gN.assign(normalize(normalViewGeometry.add(cameraViewMatrix.mul(vec4(T_.mul(dn_.x).add(B_.mul(dn_.y)), 0)).xyz.mul(.85)))); return vec4(c, a); }), gN = property('vec3', 'gLeafN');
    m.colorNode = F(); m.normalNode = gN; m.roughnessNode = mix(.62, .42, vLit.z); leafLighting(m, { vLit, gThrough, gGloss, gSolid, gLeaf });
  }, 'rleaf'); return m;
}
function woodMaterial(tex, u0, key) { // bark laid on from the sides, so it needs no texture coordinates
  const u = U(u0), m = new THREE.MeshStandardNodeMaterial({ roughness: .93, metalness: 0 }), T = tree(u), aV = attribute('aV', 'vec4'), aT = attribute('aT', 'vec4'), bark = tex[key];
  const vLit = varying(vec3(1, aV.z, 0), 'vLit'), vTint = varying(aT.rgb.mul(2).mul(u.uBark).mul(mix(vec3(1), T.vary(T.org), .6)), 'vTint'), vOp = varying(positionGeometry.add(T.org.mul(.37)), 'vOp'), vOn = varying(attribute('normal', 'vec3'), 'vOn'), b_ = property('vec3', 'bark_'), q_ = property('vec3', 'barkQ_');
  wire(m, (m) => {
    m.positionNode = select(T.d.greaterThan(u.uFade.w).or(T.d.lessThan(u.uFade.x)), T.org, positionLocal.add(T.toW(T.sway(positionGeometry, T.org))));
    m.castShadowPositionNode = select(T.d.greaterThan(CAST), T.org, positionLocal.add(T.toW(T.sway(positionGeometry, T.org))));
    m.colorNode = Fn(() => { const w0 = pow(abs(normalize(vOn)), vec3(4)), w_ = w0.div(w0.x.add(w0.y).add(w0.z)); q_.assign(vOp.mul(u.uTile)); b_.assign(texture(bark, q_.zy).rgb.mul(w_.x).add(texture(bark, q_.xy).rgb.mul(w_.z)).add(texture(bark, q_.xz.mul(.7)).rgb.mul(w_.y))); return vec4(b_.mul(vTint), 1); })();
    m.normalNode = Fn(() => { const n = normalViewGeometry, h_ = dot(b_, vec3(.33)).mul(u.uBump).div(max(1, pow(max(length(dFdx(q_)), length(dFdy(q_))).mul(400), 1.5))), sx_ = dFdx(positionView), sy_ = dFdy(positionView), r1_ = cross(sy_, n), r2_ = cross(n, sx_), dt_ = dot(sx_, r1_), gr_ = sign(dt_).mul(dFdx(h_).mul(r1_).add(dFdy(h_).mul(r2_))); return normalize(abs(dt_).mul(n).sub(clamp(gr_, abs(dt_).mul(-1.5), abs(dt_).mul(1.5)))); })();
    m._after = (c) => { c.reflectedLight.indirectDiffuse.mulAssign(mix(.42, 1, vLit.y)); c.reflectedLight.indirectSpecular.mulAssign(vLit.y.mul(vLit.y)); };
  }, 'rwood'); return m;
}
/** Far trees: a card that always faces the eye and shows the two nearest of 8 pictures of the tree. */
function farMaterial(tex, u0) {
  const u = U(u0), m = new THREE.MeshStandardNodeMaterial({ map: tex.far, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .8, metalness: 0 }), T = tree(u);
  const farCard = (toEye) => { const d = normalize(vec3(toEye.x, 0, toEye.z).add(1e-5)), r = vec3(d.z, 0, d.x.negate()), view = atan(d.x, d.z).div(6.2831853).mul(FAR_VIEWS).add(FAR_VIEWS), p = r.mul(positionGeometry.x).mul(u.uRow.z).add(vec3(0, u.uRow.y.add(positionGeometry.y.mul(u.uRow.z)), 0)); return { p, view }; }; // uRow: first row, height of the picture's middle, half its size, rows in all
  const cell = (v, vQ) => { const q = clamp(vQ, .006, .994); return vec2(mod(v, FAR_VIEWS).add(q.x).div(FAR_VIEWS), u.uRow.x.add(1).sub(q.y).div(u.uRow.w)); };
  const vView = varying(farCard(T.toL(env.uEye.sub(T.org))).view, 'vView').setInterpolation('flat'), vQ = varying(positionGeometry.xy.mul(.5).add(.5), 'vQ'), vTint = varying(T.vary(T.org), 'vTint'), vLo = varying(T.Lo, 'vLo'), vF = varying(T.fade, 'vF');
  const gThrough = property('float', 'gThrough'), gGloss = property('float', 'gGloss'), gSolid = property('float', 'gSolid'), gLeaf = property('vec3', 'gLeaf'), vLit = property('vec3', 'vLitF'), gN = property('vec3', 'gFarN');
  // what the sun sees: the card turned to the light, leaning when the sun is high, without the trunk
  const S = Fn(() => { const l_ = normalize(T.toL(vec3(cameraViewMatrix.element(0).z, cameraViewMatrix.element(1).z, cameraViewMatrix.element(2).z))), { p, view } = farCard(l_), h_ = smoothstep(.45, .8, l_.y), u_ = normalize(vec3(0, 1, 0).sub(l_.mul(l_.y))), a0_ = vec3(0, u.uCrown.y, 0), q = mix(p, vec3(p.x, 0, p.z).add(a0_).add(u_.mul(p.y.sub(u.uCrown.y))), h_), cut = h_.mul(clamp(u.uCrown.y.sub(u.uCrown.w.mul(.8)).sub(u.uRow.y).div(u.uRow.z).mul(.5).add(.5), 0, 1)); return vec4(q, cut); })();
  const sView = varying(farCard(normalize(T.toL(vec3(cameraViewMatrix.element(0).z, cameraViewMatrix.element(1).z, cameraViewMatrix.element(2).z)))).view, 'sView').setInterpolation('flat'), sCut = varying(S.w, 'sCut');
  wire(m, (m) => {
    m.positionNode = select(T.d.lessThan(u.uFade.x), T.org, T.org.add(T.toW(farCard(T.toL(env.uEye.sub(T.org))).p)));
    m.castShadowPositionNode = select(T.d.lessThan(CAST), T.org, T.org.add(T.toW(S.xyz)));
    m.receivedShadowPositionNode = positionWorld.add(T.L.mul(u.uCrown.w).mul(T.size).mul(1.25));
    m.colorNode = Fn(() => {
      If(vF.x.lessThan(.999).or(vF.y.greaterThan(.001)), () => { const n_ = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))))); n_.greaterThanEqual(vF.x).or(n_.lessThan(vF.y)).discard(); });
      const v0_ = floor(vView), k_ = smoothstep(.25, .75, vView.sub(v0_)), c0_ = cell(v0_, vQ), c1_ = cell(v0_.add(1), vQ), gx_ = dFdx(vQ).div(vec2(FAR_VIEWS, u.uRow.w.negate())), gy_ = dFdy(vQ).div(vec2(FAR_VIEWS, u.uRow.w.negate())), a0_ = texture(tex.far, c0_).grad(gx_.mul(.6), gy_.mul(.6)), a1_ = texture(tex.far, c1_).grad(gx_.mul(.6), gy_.mul(.6)), ta = mix(a0_.a, a1_.a, k_), trgb = mix(a0_.rgb.mul(a0_.a), a1_.rgb.mul(a1_.a), k_).div(max(ta, .01));
      const ts_ = vec2(textureSize(texture(tex.far), 0)), lod_ = lodOf(gx_.mul(ts_), gy_.mul(ts_)), c = trgb.mul(vTint).toVar(), a = ta.mul(lod_.mul(.2).add(1));
      const n0_ = texture(tex.farN, c0_).grad(gx_.mul(.6), gy_.mul(.6)), n1_ = texture(tex.farN, c1_).grad(gx_.mul(.6), gy_.mul(.6)); c.mulAssign(mix(1, smoothstep(0, .6, mix(n0_.z, n1_.z, k_)).mul(.9).add(.55), .45)); /* sharper than the mip level asks for, with deeper gaps between the leaf masses */
      const ne_ = mix(n0_.xy, n1_.xy, k_).mul(2).sub(1), va_ = vView.div(FAR_VIEWS).mul(6.2831853), no_ = normalize(vec3(cos(va_), 0, sin(va_).negate()).mul(ne_.x).add(vec3(0, ne_.y, 0)).add(vec3(sin(va_), 0, cos(va_)).mul(sqrt(max(.02, dot(ne_, ne_).oneMinus()))))), open_ = mix(n0_.z, n1_.z, k_), lf_ = mix(n0_.w, n1_.w, k_);
      gN.assign(normalize(cameraViewMatrix.mul(vec4(T.toW(no_).div(T.size), 0)).xyz)); c.mulAssign(mix(vec3(1), u.uLeaf, lf_).mul(.9)); vLit.assign(vec3(clamp(open_.add(min(open_.mul(1.1), .55).mul(dot(no_, vLo))).mul(1.35), .02, 1), min(open_.mul(1.25).add(.06), 1), 0)); gThrough.assign(lf_.mul(.7)); gGloss.assign(u.uShine); gSolid.assign(0); gLeaf.assign(through(c));
      return vec4(c, a); })();
    m.normalNode = gN; leafLighting(m, { vLit, gThrough, gGloss, gSolid, gLeaf });
  }, 'rfar'); return m;
}
/** One material for all props: sheet with alpha, normals and roughness; leaves on it let light through. aV = metal, leaf, shade, sway */
function propMaterial(tex) {
  const m = new THREE.MeshStandardNodeMaterial({ map: tex.prop, normalMap: tex.propN, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }); m.normalScale.set(1, 1);
  const aV = attribute('aV', 'vec4'), aT = attribute('aT', 'vec4'), vX = varying(aV, 'vX'), vTint = varying(aT.rgb.mul(2), 'vTint');
  wire(m, (m) => {
    m.positionNode = Fn((builder) => { if (!builder.object.isInstancedMesh) return positionLocal; const o_ = referenceAttribute('instanceMatrix', 'mat4').element(3).xz; return positionLocal.add(vec3(sin(env.uTime.mul(1.7).add(o_.x).add(positionGeometry.y.mul(5))), 0, cos(env.uTime.mul(1.3).add(o_.y).add(positionGeometry.x.mul(6)))).mul(.014).mul(aV.w)); })();
    m.colorNode = Fn(() => { const t_ = texture(tex.prop, uv()), gx_ = dFdx(uv()), gy_ = dFdy(uv()); return vec4(t_.rgb.mul(vTint), t_.a.mul(vX.y.mul(.2).mul(max(0, log2(max(dot(gx_, gx_), dot(gy_, gy_)).mul(4194304)).mul(.5))).add(1))); })();
    m.roughnessNode = clamp(texture(tex.propN, uv()).z, .12, 1); m.metalnessNode = vX.x;
    m._direct = ({ lightDirection, lightColor, reflectedLight, ...rest }, builder, dir) => { dir({ lightDirection, lightColor, reflectedLight, ...rest }, builder); If(vX.y.greaterThan(.01), () => { reflectedLight.directDiffuse.addAssign(lightColor.mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb.mul(vec3(1.35, 1.35, .6)) })).mul(vX.y).mul(clamp(dot(normalView, lightDirection).mul(-.65).add(.35), 0, 1)).mul(.8)); }); };
    m._after = (c) => { c.reflectedLight.indirectDiffuse.mulAssign(vX.z); c.reflectedLight.indirectSpecular.mulAssign(vX.z); c.reflectedLight.directDiffuse.mulAssign(mix(1, vX.z, .3)); };
  }, 'rprop'); return m;
}

const BARK = { jacaranda: ['barkR', '#d8cdc4', .8, 1.7], plane: ['barkP', '#ffffff', .62, .95, [1, 1, 1], .3, .010], nettle: ['barkR', '#dcdad6', .55, 1.9], orange: ['barkR', '#cfc6b6', 1.6, 1.7, [1.75, 1.5, 1.0], 1.1], olive: ['barkR', '#d2cabb', .9, 1.9],
  palm: ['barkR', '#ffffff', .8, 1.9, [.70, .65, .86], .5], pine: ['barkR', '#dcb898', .42, 2.0, [.86, .88, .92], .25, .09], cypress: ['barkR', '#d2c4b2', .8, 1.6, [1.3, 1.2, 1.15], .2] };
let once = null;
/** Loads everything (about 4 MB) and returns the table described at the top. Later calls give the same promise. */
export function loadRealProps(renderer, base = 'props/', half = false) { return once ??= load(renderer, base, half).catch((e) => { once = null; throw e; }); }
async function load(renderer, base, half) { // half: the half-size pictures, for phones
  const B = half ? 256 : 512;
  const bin = fetchPacked(base + 'props.json').then((b) => openFile(b)), P = (n, o) => pic(base + (half ? 'half/' : '') + n, o, renderer), S = { srgb: true }, far = Promise.all([P('far.webp', { ...S, aniso: 2 }), P('farn.webp', { aniso: 2 })]).catch(() => [null, null]);
  const [d, leaf, leafN, prop, propN, barkP, barkR, [f, fn]] = await Promise.all([bin, P('leaves.webp', { ...S, aniso: 4 }), P('leavesn.webp', { aniso: 2 }), P('props.webp', S), P('propsn.webp'), P('bark.webp', { ...S, crop: [0, 0, B, B], repeat: true }), P('bark.webp', { ...S, crop: [0, B, B, B], repeat: true }), far]), tex = { leaf, leafN, prop, propN, barkP, barkR, far: f, farN: fn };
  const R = { trees: {}, tex }, M = propMaterial(tex), kinds = Object.keys(d.trees), quad = new THREE.PlaneGeometry(2, 2); quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  for (const k of kinds) { const o = d.trees[k], [bk, tint, tile, lift, leafTint = [1, 1, 1], shine = .3, bump = .05] = BARK[k], T = R.trees[k] = { near: [{}, {}], mid: [{}, {}], far: [], size: o.size, sizes: [o.size, (o.other ?? o).size] }; let made = null;
    for (const v of [0, 1]) { // the two trees of a kind share their materials, unless they differ in size as the two palms do
      if (!v || o.other) { const { crown, size } = v ? o.other : o, c = { uCrown: { value: new THREE.Vector4(...crown) }, uTall: { value: size[1] }, uSlim: { value: o.slim ?? 0 }, uBark: { value: new THREE.Color(tint).multiplyScalar(lift) }, uTile: { value: tile }, uLeaf: { value: new THREE.Vector3(...leafTint) }, uShine: { value: shine }, uBump: { value: bump } }, stage = (a, b, z, w) => ({ ...c, uFade: { value: new THREE.Vector4(a, b, z, w) } }), un = stage(-2, -1, ...FADE.near), um = stage(...FADE.near, ...FADE.mid), uf = stage(...FADE.mid, NEVER, NEVER + 1);
        made = { uf, size, mats: { near: { wood: woodMaterial(tex, un, bk), leaf: leafMaterial(tex, un) }, mid: { wood: woodMaterial(tex, um, bk), leaf: leafMaterial(tex, um) } } }; }
      const { mats, uf, size } = made; for (const e of d.list) if (e.name === k && e.v === v) { const g = geometryOf(d, e); if (e.part === 'leaf') g.setAttribute('aN', g.attributes.normal); g.setAttribute('normal', new THREE.BufferAttribute(three(g.attributes.normal), 3, true)); T[e.lod][v][e.part] = { geometry: g, material: mats[e.lod][e.part], depth: null }; }
      if (f) { const h = Math.max(size[0] * .53, size[1] * .515), u = { ...uf, uRow: { value: new THREE.Vector4(kinds.indexOf(k) * 2 + v, size[1] * .5, h, kinds.length * 2) } }; T.far.push({ geometry: quad, material: farMaterial(tex, u), depth: null }); } } }
  for (const e of d.list) if (e.part === 'prop') { const o = R[e.name] ??= { size: e.size }, g = geometryOf(d, e); g.setAttribute('normal', new THREE.BufferAttribute(three(g.attributes.normal), 3, true)); o[e.lod] = { geometry: g, material: M }; } R.material = M; return R;
}
const three = (a) => { const n = a.count, o = new Int8Array(n * 3); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) o[i * 3 + q] = a.array[i * 4 + q]; return o; };
/** The fade uniforms of a tree material (street_light.js hides the stand-ins with them). */
export const fadeOf = (m) => m.userData?.uFade;
