// The shaders of crowd.js in TSL: bodies posed on the graphics card from a bone texture, and the paint of skin, hair and clothes.
import * as THREE from 'three'; import { env, wire } from './env.js';
import { Fn, If, struct, property, varying, attribute, uniform, referenceAttribute, texture, textureLoad, float, int, ivec2, vec2, vec3, vec4, mix, max, min, dot, length, pow, normalize, cross, abs, floor, smoothstep, select, step, mod, log2, dFdx, dFdy, uv, positionGeometry, positionViewDirection, transformNormalToView, diffuseColor, bitAnd, shiftLeft } from 'three/tsl';
const un_ = (f) => { const c = floor(mod(abs(f).div(vec3(65536, 256, 1)), 256)).div(255); return c.mul(c); };
/** The material of one kind of person (or of the far pool). defs = { bones, rows, hand }, u = uniforms as { value } objects. */
export function crowdMaterial(kind, defs, u, HATS) {
  const far = kind === 'far', BONES = defs.bones, ROWS = defs.rows, HAND = defs.hand, bones = u.uBones.value, corners = u.uCorners?.value, map = u.map_.value, face = u.uFaceMap?.value;
  const U = { uGain: uniform(u.uGain.value), uYm: uniform(u.uYm?.value ?? new THREE.Vector4()), uHatC: uniform(u.uHatC?.value ?? new THREE.Vector4()), uHatR: uniform(u.uHatR?.value ?? new THREE.Vector3()), uPalm: uniform(u.uPalm?.value ?? new THREE.Vector3()), uRatio: uniform(u.uRatio?.value ?? new THREE.Vector3()) };
  const aA = attribute('aA', 'vec4'), aB = attribute('aB', 'vec4'), aC = attribute('aC', 'vec4'), aD = attribute('aD', 'vec4');
  const fetchB = (c) => textureLoad(bones, c), fetchC = (x, y) => textureLoad(corners, ivec2(x, y));
  // one bone: rotate by the quaternion and move
  const bone_ = (r, b, p, n, w, P, N) => { const c = ivec2(r.div(ROWS).mul(BONES * 2).add(b.mul(2)), mod(r, ROWS)), q = fetchB(c), t = fetchB(c.add(ivec2(1, 0))).xyz; P.addAssign(w.mul(p.add(cross(q.xyz, cross(q.xyz, p).add(q.w.mul(p))).mul(2)).add(t))); N.addAssign(w.mul(n.add(cross(q.xyz, cross(q.xyz, n).add(q.w.mul(n))).mul(2)))); };
  const pose_ = (r, p, n, hang, aJ, aW) => { const P = vec3(0).toVar(), N = vec3(0).toVar(), k = int(r.add(.5));
    If(hang.y.lessThan(0), () => { bone_(k, int(HAND), p, n, float(1), P, N); P.addAssign(hang); N.assign(n); }).Else(() => { for (let i = 0; i < 4; i++) { const w = aW.element(i); If(w.greaterThanEqual(.004), () => { bone_(k, int(aJ.element(i).add(.5)), p, n, w, P, N); }); } }); return { P, N }; };
  // the body: which part this corner belongs to, its colours, the hat and the belly, then the pose
  const Body = struct({ P: 'vec3', N: 'vec3', cloth: 'vec4', part: 'vec4', skin: 'vec3', fuv: 'vec2' }, 'Body'), body = Fn(() => {
    const Ym = U.uYm.toVar(), hC = U.uHatC.toVar(), hR = U.uHatR.toVar(), palm = U.uPalm.toVar(), ratio = U.uRatio.toVar(), aP = vec4(0).toVar(), aN = vec4(0).toVar(), aJ = vec4(0).toVar(), aW = vec4(0).toVar(), fuv = vec2(0).toVar(), raw = float(0).toVar();
    if (far) { const k = int(aB.w.add(.5)).mul(4), i = int(positionGeometry.x.add(.5)); aP.assign(fetchC(i, k)); aN.assign(fetchC(i, k.add(1))); const q = fetchC(i, k.add(2)); fuv.assign(q.xy); aJ.assign(vec4(mod(q.z, 32), floor(q.z.div(32)), 0, 0)); aW.assign(vec4(q.w, q.w.oneMinus(), 0, 0));
      Ym.assign(fetchC(int(0), k.add(3))); hC.assign(fetchC(int(1), k.add(3))); hR.assign(fetchC(int(2), k.add(3)).xyz); palm.assign(fetchC(int(3), k.add(3)).xyz); ratio.assign(fetchC(int(4), k.add(3)).xyz); raw.assign(aP.w); }
    else { aP.assign(attribute('aP', 'vec4')); aN.assign(attribute('aN', 'vec4')); aJ.assign(vec4(attribute('aJ'))); aW.assign(attribute('aW', 'vec4')); fuv.assign(uv()); raw.assign(floor(aP.w.mul(32767).add(.5))); }
    const p = aP.xyz.mul(2).toVar(), n = aN.xyz, hang = vec3(0).toVar(), z = floor(raw.div(64)), belly = raw.sub(z.mul(64)).div(63), flags = int(aB.y.add(.5)), zi = int(z.add(.5)), vPart = vec4(z, aN.w, 1, .2).toVar(), vCloth = vec4(0).toVar(), vSkin = un_(aD.y).mul(2).mul(select(zi.equal(0), vec3(1), ratio)).toVar(), gone = float(0).toVar();
    If(zi.greaterThan(4), () => { const bit = shiftLeft(int(1), select(zi.equal(6), int(0), zi.sub(5))); If(bitAnd(flags, bit).equal(0), () => { gone.assign(1); });
      const g = fuv; vCloth.assign(vec4(mix(un_(select(zi.equal(7).or(zi.equal(8)).or(zi.equal(13)), aD.z, select(zi.equal(12), aD.w, aC.w))).mul(g.x), vec3(g.x.mul(.14)), g.y), 1)); If(zi.equal(12), () => { hang.assign(p.sub(palm)); hang.y.assign(min(hang.y, -1e-5)); p.assign(palm); }); })
    .Else(() => { const c = select(zi.equal(0).or(zi.equal(4)), aD.x, select(zi.equal(1), aC.x, select(zi.equal(2), aC.y, aC.z))); vCloth.assign(vec4(un_(c), select(c.greaterThan(.5), 1, 0))); vPart.zw.assign(select(zi.equal(0).or(zi.equal(4)), vec2(U.uGain.x, Ym.x), select(zi.equal(1), vec2(U.uGain.y, Ym.y), select(zi.equal(2), vec2(U.uGain.z, Ym.z), vec2(U.uGain.w, Ym.w)))));
      If(bitAnd(flags, int(HATS)).notEqual(0).and(zi.equal(0).or(zi.equal(4))), () => { const q = p.sub(hC.xyz), h = q.y.add(q.z.mul(.161)); If(h.greaterThan(-.003), () => { const l = length(vec3(q.x, h, q.z).div(hR)); If(l.greaterThan(.965), () => { p.assign(hC.xyz.add(q.mul(.965).div(l))); }); }); }); // hair stays under the hat
      If(belly.greaterThan(.01), () => { const d = p.xz.sub(vec2(0, hC.w)); p.xz.addAssign(d.div(max(length(d), .01)).mul(belly).mul(aB.z)); }); });
    If(bitAnd(flags, int(1024)).notEqual(0), () => { vPart.y.mulAssign(.3); }); If(bitAnd(flags, int(2048)).notEqual(0), () => { vCloth.w.addAssign(2); });
    const { P, N } = pose_(aA.x, p, n, hang, aJ, aW), P1 = P.toVar(), N1 = N.toVar();
    if (!far) { const q = pose_(aA.y, p, n, hang, aJ, aW); P1.assign(mix(P1, q.P, aA.z)); N1.assign(mix(N1, q.N, aA.z)); If(aA.w.greaterThan(.001), () => { const s = pose_(aB.x, p, n, hang, aJ, aW); P1.assign(mix(P1, s.P, aA.w)); N1.assign(mix(N1, s.N, aA.w)); }); }
    If(bitAnd(flags, int(4096)).notEqual(0).and(P1.y.lessThan(.98)), () => { P1.y.assign(.98); N1.assign(vec3(0, 1, 0)); }); // leaning on a window sill: nothing below it
    If(gone.greaterThan(.5), () => { P1.assign(vec3(0, -9, 0)); N1.assign(vec3(0, 1, 0)); });
    return Body({ P: P1, N: N1, cloth: vCloth, part: vPart, skin: vSkin, fuv });
  });
  const m = new THREE.MeshStandardNodeMaterial({ map, roughness: .85, metalness: 0, side: THREE.DoubleSide, alphaTest: .45, alphaToCoverage: !far, ...(far ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) }); /* soft hair edges, while the picture itself stays opaque */
  // the body is worked out once in the vertex stage and handed on
  const B = body(), pose = varying(vec4(B.get('P'), 1), 'vPose'), vN = varying(B.get('N'), 'vBodyN'), vCloth = varying(B.get('cloth'), 'vCloth'), vPart = varying(B.get('part'), 'vPart'), vSkin = varying(B.get('skin'), 'vSkin'), vUv = far ? varying(B.get('fuv'), 'vFuv') : uv();
  const z_ = property('float', 'z_'), m_ = property('float', 'm_'), lit_ = property('float', 'lit_');
  wire(m, (m) => {
    const im = referenceAttribute('instanceMatrix', 'mat4'), c0 = im.element(0).xyz, c1 = im.element(1).xyz, c2 = im.element(2).xyz, nW = normalize(c0.mul(vN.x).add(c1.mul(vN.y)).add(c2.mul(vN.z))); // the pose is in the person's own space; the instance places them
    m.positionNode = im.mul(vec4(pose.xyz, 1)).xyz;
    m.colorNode = Fn(() => {
      z_.assign(floor(vPart.x.add(.5))); m_.assign(0); const s_ = float(0).toVar(); lit_.assign(step(1.5, vCloth.w)); const own_ = vCloth.w.sub(lit_.mul(2)), a = float(1).toVar(), c = vec3(0).toVar();
      If(z_.lessThan(5), () => { const gx_ = dFdx(vUv), gy_ = dFdy(vUv), tx_ = (face ? select(z_.equal(0).or(z_.equal(4)), texture(face, vUv).grad(gx_, gy_), texture(map, vUv).grad(gx_, gy_)) : texture(map, vUv)).toVar();
        If(z_.equal(4), () => { const g_ = abs(gx_).add(abs(gy_)).mul(1024); a.assign(tx_.a.mul(max(0, log2(max(g_.x, g_.y))).mul(.3).add(1))); m_.assign(1); }).Else(() => { m_.assign(smoothstep(.15, .42, tx_.a).oneMinus()); s_.assign(smoothstep(.62, .88, tx_.a)); });
        const c_ = far ? tx_.rgb : tx_.rgb.div(mix(1, vPart.z, m_)), y_ = max(dot(c_, vec3(.2126, .7152, .0722)), 0), c2 = mix(c_, vCloth.rgb.mul(pow(min(y_.div(vPart.w), 5), .82)), m_.mul(own_)).mul(mix(vec3(1), vSkin, s_)); c.assign(c2.mul(mix(far ? .75 : .45, 1, vPart.y))); })
      .Else(() => { c.assign(select(z_.equal(6), vec3(.02, .025, .03), vCloth.rgb)); });
      return vec4(c, a); })();
    m.roughnessNode = select(z_.greaterThan(4), select(z_.equal(9), float(.1), select(z_.lessThan(7).or(z_.equal(13)), float(.3), float(.82))), select(z_.equal(4), float(.6), select(z_.equal(3), float(.6), select(z_.equal(0), mix(.56, .7, m_), mix(.62, .92, m_)))));
    m.normalNode = Fn(() => { const n = transformNormalToView(nW), e_ = positionViewDirection; return normalize(n.add(e_.mul(max(0, float(.12).sub(dot(n, e_)))))); })();
    m.emissiveNode = Fn(() => { const e = vec3(0).toVar(); e.addAssign(diffuseColor.rgb.mul(vec3(1, .78, .5)).mul(lit_).mul(env.uNight).mul(1.1)); If(z_.equal(6), () => { e.addAssign(vec3(.35, .42, .5).mul(env.uNight.add(.25))); }); return e; })();
  }, 'crowd_' + kind + (face ? '2' : ''));
  return m;
}
/** The soft dark spot where shoes meet the ground. */
export function softMaterial() {
  const m = new THREE.NodeMaterial(); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -8; m.fog = false; m.name = 'softshadow';
  m.fragmentNode = Fn(() => { const q = uv().mul(2).sub(1), d = length(q); return vec4(0, 0, 0, pow(max(d.oneMinus(), 0), 1.4).mul(.62)); })(); return m;
}
