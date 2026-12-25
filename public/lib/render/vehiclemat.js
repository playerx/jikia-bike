// One material for everything on wheels and for the rider: the surface kind sits in the vertices (attribute aMat, see src/models/shape.js). WebGPU edition (TSL).
// aMat = [kind + flags, a, b]. Kinds: 0 paint, 1 glass, 2 metal, 3 rubber, 4 plastic, 5 light, 6 fabric, 7 skin, 8 wood, 9 picture from the atlas.
//   a: glass = how dark (0–1) · light = strength (above 1 also by day) · fabric = 0 cloth, 1 leather, 2 mesh · metal, rubber, plastic = extra roughness · paint = 1 on a taxi's roof
//   b: 0–1 = how much of the sky is hidden here (cabins, wheel arches); above 1 = a room that is lit after dark
//   pictures with a colour above 1: 1.5 = lit from behind after dark, 2 = light display
//   pictures: a, b = place in the atlas
import * as THREE from 'three'; import { wire, env, look, shadeLight, stNear, stMirror, stLod, finish } from './env.js';
import { atlas } from '../models/shape.js';
import { Fn, If, property, varying, attribute, vertexColor, instanceColor, instanceIndex, texture, float, vec2, vec3, vec4, mix, max, min, dot, length, pow, sqrt, normalize, cross, reflect, abs, fract, floor, sin, cos, clamp, smoothstep, select, step, sign, mod, atan, dFdx, dFdy, positionGeometry, positionLocal, positionWorld, positionView, positionViewDirection, normalView, normalViewGeometry, normalWorld, roughness, clearcoatRoughness, getGeometryRoughness, diffuseColor, output } from 'three/tsl';

const h31_ = (p0) => { const p = fract(p0.mul(.1031)).toVar(); p.addAssign(dot(p, p.yzx.add(33.33))); return fract(p.x.add(p.y).mul(p.z)); };
const n3_ = Fn(([p]) => { const i = floor(p), f0 = p.sub(i), f = f0.mul(f0).mul(f0.mul(-2).add(3)), o = vec2(0, 1);
  return mix(mix(mix(h31_(i), h31_(i.add(o.yxx)), f.x), mix(h31_(i.add(o.xyx)), h31_(i.add(o.yyx)), f.x), f.y), mix(mix(h31_(i.add(o.xxy)), h31_(i.add(o.yxy)), f.x), mix(h31_(i.add(o.xyy)), h31_(i.add(1)), f.x), f.y), f.z); });
const bump_ = (p, n, h) => { const sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx), d = dot(sx, r1); return normalize(abs(d).mul(n).sub(sign(d).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2))))); };
// what shiny things see at eye level is not open sky but the fronts across the street
const street_ = Fn(([L, r, p, rough]) => { const a = atan(r.z, r.x).mul(3.2).add(dot(p.xz, vec2(.021, .017))), b = floor(a), e = h31_(vec3(b, 3, 7)).mul(.22).add(.34), s = rough.mul(.5).add(.02), k = smoothstep(e.sub(s), e.add(s), r.y);
  const w = vec2(fract(a.mul(2.5)), fract(r.y.mul(4.4).div(e))), win = smoothstep(.28, .33, w.x).mul(smoothstep(.67, .72, w.x).oneMinus()).mul(smoothstep(.2, .25, w.y)).mul(smoothstep(.73, .78, w.y).oneMinus()).mul(smoothstep(.05, .5, rough).oneMinus()).mul(step(0, r.y));
  const wall = L.mul(mix(vec3(.50, .44, .36), vec3(.42, .35, .25), h31_(vec3(b, 9, 1)))).mul(win.mul(.34).oneMinus()), gr = L.mul(mix(.75, .4, smoothstep(-.7, 0, r.y).oneMinus())), hz = rough.mul(.3).add(.05); return mix(mix(gr, wall, smoothstep(hz.negate(), hz, r.y)), L, k.mul(step(0, r.y))); });

/** The instance colour is folded in by hand: only the paint takes it. */
class VehicleMaterial extends THREE.MeshPhysicalNodeMaterial {
  setupDiffuseColor(builder) { const ic = builder.object.instanceColor; builder.object.instanceColor = null; super.setupDiffuseColor(builder); builder.object.instanceColor = ic; }
}
const made = new Map(); let tex = null;
/** dirt: road dust towards the ground (vehicles standing on y = 0). One material per setting, shared by everybody. */
export function vehicleMaterial({ dirt = true } = {}) {
  const key = dirt ? 'd' : 'c'; if (made.has(key)) return made.get(key); tex ??= atlas();
  const m = new VehicleMaterial({ vertexColors: false, roughness: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .05 });
  // opaque parts have alpha 1; glass comes last in every model, so it lies over the cabin behind it
  m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
  m.defines = { OWN_SHADE: '' }; if (dirt) m.defines.DIRT = '';
  // ---- vertex: kind and flags
  const aMat = attribute('aMat', 'vec3');
  const V = Fn((builder) => { const f = aMat.x.toVar(), flag = (b) => { const y = step(b - .25, f); f.subAssign(y.mul(b)); return y; }, plate_ = flag(256), drive_ = flag(128), taxi_ = flag(64), bias_ = flag(32), spin_ = flag(16), inst = builder.object.isInstancedMesh;
    const seed_ = inst ? floor(fract(sin(float(instanceIndex).mul(12.99)).mul(437.5)).mul(16)) : float(0), mt = vec3(f, aMat.y, aMat.z).toVar(); // the plate's letters per car
    If(spin_.greaterThan(.5), () => { mt.yz.assign(vec2(0, .35)); }); If(drive_.greaterThan(.5), () => { mt.y.assign(0); }); If(plate_.greaterThan(.5), () => { mt.yz.addAssign(vec2(mod(seed_, 2).mul(.5), floor(mod(seed_, 16).mul(.5)).mul(108 / 1024))); });
    return vec4(mt, taxi_); });
  const vM = varying(V(), 'vMt'), vMt = vM.xyz, vOp = varying(positionGeometry, 'vOp');
  // taxi parts stay hidden: no taxis in this yard (discarded in the fragment, see below)
  // ---- fragment: the surface by kind
  const kind_ = property('float', 'kind_'), cc_ = property('float', 'cc_'), ccr_ = property('float', 'ccr_'), h_ = property('float', 'h_'), F0_ = property('float', 'F0_'), alpha_ = property('float', 'alpha_'), fz_ = property('float', 'fz_'), sky_ = property('float', 'sky_'), lit_ = property('float', 'lit_'), rough_ = property('float', 'rough_'), metal_ = property('float', 'metal_'), glow_ = property('vec3', 'glow_');
  wire(m, (m) => {
    m.colorNode = Fn((builder) => {
      vM.w.greaterThan(.5).discard(); const col = vertexColor().rgb.toVar(); if (builder.object.isInstancedMesh) If(vMt.x.lessThan(.5), () => { col.mulAssign(max(instanceColor, 0)); });
      kind_.assign(floor(vMt.x.add(.5))); const pa_ = vMt.y; sky_.assign(select(kind_.equal(9), float(1), select(vMt.z.greaterThan(1), float(.5), vMt.z.oneMinus()))); lit_.assign(select(kind_.equal(9), float(0), max(vMt.z.sub(1), 0))); cc_.assign(0); ccr_.assign(.06); h_.assign(0); F0_.assign(.04); alpha_.assign(1); fz_.assign(0); glow_.assign(vec3(0)); rough_.assign(.5); metal_.assign(0);
      const px_ = max(length(dFdx(vOp)), length(dFdy(vOp))), big_ = n3_(vOp.mul(5.3).add(11)), c = col;
      If(kind_.equal(0), () => { rough_.assign(.46); metal_.assign(.12); cc_.assign(1); ccr_.assign(big_.mul(.05).add(.035)); })
      .ElseIf(kind_.equal(1), () => { rough_.assign(.03); F0_.assign(.075); alpha_.assign(pa_); })
      .ElseIf(kind_.equal(2), () => { rough_.assign(pa_.add(.2).add(big_.mul(.1))); metal_.assign(.95); })
      .ElseIf(kind_.equal(3), () => { rough_.assign(pa_.mul(-.5).add(.86)); const k = smoothstep(.0004, .0016, px_).oneMinus(); If(k.greaterThan(.01), () => { h_.assign(n3_(vOp.mul(900)).mul(.00012).mul(k)); }); })
      .ElseIf(kind_.equal(4), () => { rough_.assign(pa_.add(.5)); const k = smoothstep(.0004, .0014, px_).oneMinus(); If(k.greaterThan(.01), () => { h_.assign(n3_(vOp.mul(1100)).mul(.00004).mul(k)); }); })
      .ElseIf(kind_.equal(5), () => { rough_.assign(.22); cc_.assign(1); glow_.assign(c.mul(pa_.mul(env.uNight).mul(5).add(max(pa_.sub(1), 0).mul(1.6)))); })
      .ElseIf(kind_.equal(6), () => { rough_.assign(select(pa_.greaterThan(.5).and(pa_.lessThan(1.5)), .62, .94)); fz_.assign(.5); const k = select(pa_.lessThan(.5), smoothstep(.00025, .00075, px_).oneMinus(), smoothstep(.0003, .0014, px_).oneMinus());
        c.mulAssign(n3_(vOp.mul(vec3(60, 45, 60))).mul(.4).add(.8));
        If(k.greaterThan(.01), () => { If(pa_.lessThan(.5), () => { const q = vOp.mul(2900), w = sin(q.x.add(q.z)).mul(sin(q.y.sub(q.z.mul(.6)).add(q.x.mul(.4)))); h_.assign(w.mul(.00008).mul(k)); c.mulAssign(w.mul(.16).mul(k).add(1)); })
          .ElseIf(pa_.lessThan(1.5), () => { const g = n3_(vOp.mul(620)).add(n3_(vOp.mul(1500)).mul(.5)); h_.assign(g.mul(.00022).mul(k)); c.mulAssign(g.mul(.24).add(.82)); })
          .Else(() => { const q0 = vOp.xz.mul(330), q = fract(vec2(q0.x.add(floor(mod(q0.y, 2)).mul(.5)), q0.y)).sub(.5), o = smoothstep(.22, .34, length(q)).oneMinus(); h_.assign(o.mul(-.0006).mul(k)); c.mulAssign(o.mul(.62).mul(k).oneMinus()); }); }); })
      .ElseIf(kind_.equal(7), () => { rough_.assign(big_.mul(.12).add(.5)); F0_.assign(.032); const k = smoothstep(.0003, .0012, px_).oneMinus(), g = n3_(vOp.mul(vec3(700, 420, 520))), b = n3_(vOp.mul(85)); h_.assign(g.mul(.00009).add(b.mul(.00012)).mul(k)); c.mulAssign(vec3(1.03, .97, .94).mul(b.mul(.2).add(g.mul(.08)).add(.86))); })
      .ElseIf(kind_.equal(8), () => { const a = n3_(vec3(vOp.x.mul(95), vOp.y.mul(7), vOp.z.mul(95))), b = n3_(vec3(vOp.x.mul(21), vOp.y.mul(2.4), vOp.z.mul(21))), s = a.mul(.55).add(b.mul(.45)); c.mulAssign(mix(vec3(.62, .56, .5), vec3(1.25, 1.2, 1.1), s)); rough_.assign(.55); cc_.assign(.35); ccr_.assign(.25); h_.assign(a.mul(.0002).mul(smoothstep(.001, .004, px_).oneMinus())); })
      .Else(() => { const g = max(c.r.sub(1), 0), t = texture(tex, vMt.yz).rgb; c.assign(min(c, vec3(1)).mul(t)); If(g.greaterThan(0), () => { glow_.addAssign(t.mul(select(g.greaterThan(.7), float(1.1), env.uNight.mul(1.3)))); }); rough_.assign(.5); cc_.assign(.2); ccr_.assign(.25); });
      if (dirt) { const g = n3_(vOp.mul(vec3(9, 14, 9))).mul(.6).add(n3_(vOp.mul(vec3(38, 22, 38))).mul(.4)), lo = smoothstep(.12, .95, vOp.y).oneMinus(), d = clamp(lo.mul(lo).mul(.75).add(g.mul(.5)).sub(.35), 0, .7).mul(select(kind_.equal(1), .25, select(kind_.equal(6).or(kind_.equal(5)), .3, 1))).add(select(kind_.equal(1), g.mul(.03), float(.015)));
        c.assign(mix(c, vec3(.17, .145, .115), d.mul(.62))); rough_.assign(mix(rough_, .92, d.mul(.8))); metal_.mulAssign(d.oneMinus()); cc_.mulAssign(d.mul(.85).oneMinus()); ccr_.addAssign(d.mul(.25)); If(kind_.equal(1), () => { alpha_.assign(min(1, alpha_.add(d.mul(.5)))); }); }
      return vec4(c, 1);
    })();
    m.roughnessNode = rough_; m.metalnessNode = metal_; m.emissiveNode = glow_; m.clearcoatNode = cc_; m.clearcoatRoughnessNode = min(max(ccr_, .045).add(getGeometryRoughness()), 1); m.specularColorNode = vec3(F0_); m.specularIntensityNode = float(1);
    m.normalNode = Fn(() => { const n = normalViewGeometry; return select(h_.notEqual(0), bump_(positionView, n, h_), n); })();
    // what the paint mirrors and the light in the shade
    m._before = (c, b, lm) => { const wn = normalWorld, wv = normalize(env.uEye.sub(positionWorld)), R_ = reflect(wv.negate(), wn), rr = roughness, ccr = clearcoatRoughness, cR = lm.clearcoatRadiance;
      if (look.street) { const k_ = stNear(positionWorld); If(k_.greaterThan(0), () => { const a_ = stMirror(positionWorld, normalize(mix(R_, wn, pow(rr, 4))), stLod(rr)).toVar(), b_ = select(cc_.greaterThan(.01), stMirror(positionWorld, R_, stLod(ccr)), vec3(0)).toVar(); If(k_.lessThan(1), () => { a_.assign(mix(street_(c.radiance, R_, positionWorld, rr), a_, k_)); b_.assign(mix(street_(cR, R_, positionWorld, ccr), b_, k_)); }); c.radiance.assign(a_.mul(sky_)); cR.assign(b_.mul(sky_)); }).Else(() => { c.radiance.assign(street_(c.radiance, R_, positionWorld, rr).mul(sky_)); cR.assign(street_(cR, R_, positionWorld, ccr).mul(sky_)); }); }
      else { c.radiance.assign(street_(c.radiance, R_, positionWorld, rr).mul(sky_)); If(cc_.greaterThan(.01), () => { cR.assign(street_(cR, R_, positionWorld, ccr).mul(sky_)); }); }
      c.irradiance.assign(shadeLight(c.irradiance, wn, positionWorld).rgb.mul(sky_)); if (!look.street) c.irradiance.mulAssign(mix(vec3(.62, .56, .5), vec3(1), smoothstep(-.6, .7, wn.y)));
      const rim_ = pow(max(dot(normalView, positionViewDirection), 0).oneMinus(), 3); If(kind_.equal(7), () => { c.irradiance.mulAssign(vec3(1.09, 1.0, .96)); }); If(fz_.greaterThan(0), () => { c.irradiance.mulAssign(rim_.mul(fz_).mul(1.4).add(1)); }); };
    m._after = (c) => { m._rl = c.reflectedLight; };
    m.outputNode = Fn(() => { const rl = m._rl, c = output.rgb.add(diffuseColor.rgb.mul(vec3(1, .78, .5)).mul(lit_).mul(env.uNight).mul(1.7)).toVar(), a = float(1).toVar();
      If(kind_.equal(1), () => { const k = max(dot(normalView, positionViewDirection), 0), F = F0_.add(F0_.oneMinus().mul(pow(k.oneMinus(), 5))); c.assign(rl.directDiffuse.add(rl.indirectDiffuse).mul(alpha_).add(rl.directSpecular).add(rl.indirectSpecular)); a.assign(clamp(alpha_.add(alpha_.oneMinus().mul(F)), 0, 1)); });
      return finish(c, a); })();
  }, 'vehicle' + key);
  made.set(key, m); return m;
}
let sh = null;
/** Draws nothing itself: for the simple stand-ins that throw the shadows of detailed models. */
export const shadowOnly = () => (sh ??= new THREE.MeshBasicNodeMaterial({ colorWrite: false, depthWrite: false }));
