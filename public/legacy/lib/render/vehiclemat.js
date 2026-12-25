// One material for everything on wheels and for the rider: the surface kind sits in the vertices (attribute aMat, see src/models/shape.js).
// aMat = [kind + flags, a, b]. Kinds: 0 paint, 1 glass, 2 metal, 3 rubber, 4 plastic, 5 light, 6 fabric, 7 skin, 8 wood, 9 picture from the atlas.
//   a: glass = how dark (0–1) · light = strength (above 1 also by day) · fabric = 0 cloth, 1 leather, 2 mesh · metal, rubber, plastic = extra roughness · paint = 1 on a taxi's roof
//   b: 0–1 = how much of the sky is hidden here (cabins, wheel arches); above 1 = a room that is lit after dark
//   pictures with a colour above 1: 1.5 = lit from behind after dark, 2 = light display
//   turning wheels: a, b = z and y of the axle · pictures: a, b = place in the atlas
import * as THREE from 'three'; import { wire, env } from './env.js';
import { atlas } from '../models/shape.js';

const VERT_PARS = /* glsl */`attribute vec3 aMat; attribute float aSpin; varying vec3 vMt; varying vec3 vOp; varying float vTaxi;
float flag_(inout float f, float b) { float y = step(b - .25, f); f -= b * y; return y; }`;
const VERT_NORMAL = /* glsl */`
float f_ = aMat.x; vMt = aMat; float plate_ = flag_(f_, 256.), drive_ = flag_(f_, 128.), taxi_ = flag_(f_, 64.), bias_ = flag_(f_, 32.), spin_ = flag_(f_, 16.); vMt.x = f_; vTaxi = 0.;
float roll_ = mod(aSpin, 100.), seed_ = floor(aSpin / 100.);
#ifdef USE_INSTANCING
  if (aSpin == 0.) seed_ = floor(fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 437.5) * 16.);
#endif
#ifdef USE_INSTANCING_COLOR
  vTaxi = step(instanceColor.r, -.5);
#endif
if (spin_ > .5) { vMt.yz = vec2(0., .35); float c_ = cos(roll_), s_ = sin(roll_); objectNormal.yz = vec2(c_ * objectNormal.y + s_ * objectNormal.z, c_ * objectNormal.z - s_ * objectNormal.y); }
if (drive_ > .5 && aSpin == 0.) vMt.y = 0.;
if (plate_ > .5) vMt.yz += vec2(mod(seed_, 2.) * .5, floor(mod(seed_, 16.) * .5) * ${(108 / 1024).toFixed(6)});`;
const VERT_POS = /* glsl */`
if (spin_ > .5) { float c_ = cos(roll_), s_ = sin(roll_); vec2 q_ = transformed.yz - aMat.zy; transformed.yz = aMat.zy + vec2(c_ * q_.x + s_ * q_.y, c_ * q_.y - s_ * q_.x); }
if (taxi_ > .5 && vTaxi < .5) transformed = vec3(0., .3, 0.); vOp = position;`;
const VERT_COLOR = /* glsl */`vColor = vec4(color, 1.);
#ifdef USE_INSTANCING_COLOR
  if (vMt.x < .5) vColor.rgb *= vTaxi > .5 ? (aMat.y > .5 ? vec3(.045, .30, .24) : vec3(.010, .011, .012)) : max(instanceColor.rgb, 0.);
#endif`;

const FRAG_PARS = /* glsl */`varying vec3 vMt; varying vec3 vOp; uniform sampler2D tAtlas;
float h31_(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float n3_(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.);
  return mix(mix(mix(h31_(i), h31_(i + o.yxx), f.x), mix(h31_(i + o.xyx), h31_(i + o.yyx), f.x), f.y), mix(mix(h31_(i + o.xxy), h31_(i + o.yxy), f.x), mix(h31_(i + o.xyy), h31_(i + 1.), f.x), f.y), f.z); }
vec3 bump_(vec3 p, vec3 n, float h) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
// what shiny things see at eye level is not open sky but the fronts across the street
vec3 street_(vec3 L, vec3 r, vec3 p, float rough) { float a = atan(r.z, r.x) * 3.2 + dot(p.xz, vec2(.021, .017)), b = floor(a), e = .34 + .22 * h31_(vec3(b, 3., 7.)), s = .02 + rough * .5, k = smoothstep(e - s, e + s, r.y);
  vec2 w = vec2(fract(a * 2.5), fract(r.y * 4.4 / e)); float win = smoothstep(.28, .33, w.x) * (1. - smoothstep(.67, .72, w.x)) * smoothstep(.2, .25, w.y) * (1. - smoothstep(.73, .78, w.y)) * (1. - smoothstep(.05, .5, rough)) * step(0., r.y);
  vec3 wall = L * mix(vec3(.50, .44, .36), vec3(.42, .35, .25), h31_(vec3(b, 9., 1.))) * (1. - .34 * win); vec3 gr = L * mix(.75, .4, (1. - smoothstep(-.7, 0., r.y))); float hz = .05 + rough * .3; return mix(mix(gr, wall, smoothstep(-hz, hz, r.y)), L, k * step(0., r.y)); }`;
const FRAG_SURF = /* glsl */`
int kind_ = int(vMt.x + .5); float pa_ = vMt.y, sky_ = kind_ == 9 ? 1. : vMt.z > 1. ? .5 : 1. - vMt.z, lit_ = kind_ == 9 ? 0. : max(vMt.z - 1., 0.), cc_ = 0., ccr_ = .06, h_ = 0., F0_ = .04, alpha_ = 1., fz_ = 0.;
float px_ = max(length(dFdx(vOp)), length(dFdy(vOp))), big_ = n3_(vOp * 5.3 + 11.);
if (kind_ == 0) { roughnessFactor = .46; metalnessFactor = .12; cc_ = 1.; ccr_ = .035 + .05 * big_; }
else if (kind_ == 1) { roughnessFactor = .03; metalnessFactor = 0.; F0_ = .075; alpha_ = pa_; }
else if (kind_ == 2) { roughnessFactor = .2 + pa_ + .1 * big_; metalnessFactor = .95; }
else if (kind_ == 3) { roughnessFactor = .86 - pa_ * .5; metalnessFactor = 0.; float k = (1. - smoothstep(.0004, .0016, px_)); if (k > .01) h_ = n3_(vOp * 900.) * .00012 * k; }
else if (kind_ == 4) { roughnessFactor = .5 + pa_; metalnessFactor = 0.; float k = (1. - smoothstep(.0004, .0014, px_)); if (k > .01) h_ = n3_(vOp * 1100.) * .00004 * k; }
else if (kind_ == 5) { roughnessFactor = .22; metalnessFactor = 0.; cc_ = 1.; totalEmissiveRadiance += vColor.rgb * (pa_ * uNight * 5. + max(pa_ - 1., 0.) * 1.6); }
else if (kind_ == 6) { roughnessFactor = pa_ > .5 && pa_ < 1.5 ? .62 : .94; metalnessFactor = 0.; fz_ = .5; float k = pa_ < .5 ? (1. - smoothstep(.00025, .00075, px_)) : (1. - smoothstep(.0003, .0014, px_));
  diffuseColor.rgb *= .8 + .4 * n3_(vOp * vec3(60., 45., 60.));
  if (k > .01) { if (pa_ < .5) { vec3 q = vOp * 2900.; float w = sin(q.x + q.z) * sin(q.y - q.z * .6 + q.x * .4); h_ = w * .00008 * k; diffuseColor.rgb *= 1. + .16 * w * k; }
    else if (pa_ < 1.5) { float g = n3_(vOp * 620.) + .5 * n3_(vOp * 1500.); h_ = g * .00022 * k; diffuseColor.rgb *= .82 + .24 * g; }
    else { vec2 q = vOp.xz * 330.; q.x += .5 * floor(mod(q.y, 2.)); q = fract(q) - .5; float o = (1. - smoothstep(.22, .34, length(q))); h_ = -o * .0006 * k; diffuseColor.rgb *= 1. - .62 * o * k; } } }
else if (kind_ == 7) { roughnessFactor = .5 + .12 * big_; metalnessFactor = 0.; F0_ = .032; float k = (1. - smoothstep(.0003, .0012, px_)), g = n3_(vOp * vec3(700., 420., 520.)), b = n3_(vOp * 85.); h_ = (g * .00009 + b * .00012) * k; diffuseColor.rgb *= vec3(1.03, .97, .94) * (.86 + .2 * b + .08 * g); }
else if (kind_ == 8) { float a = n3_(vec3(vOp.x * 95., vOp.y * 7., vOp.z * 95.)), b = n3_(vec3(vOp.x * 21., vOp.y * 2.4, vOp.z * 21.)), s = .55 * a + .45 * b; diffuseColor.rgb *= mix(vec3(.62, .56, .5), vec3(1.25, 1.2, 1.1), s); roughnessFactor = .55; metalnessFactor = 0.; cc_ = .35; ccr_ = .25; h_ = a * .0002 * (1. - smoothstep(.001, .004, px_)); }
else { float g = max(vColor.r - 1., 0.); vec3 t = texture2D(tAtlas, vMt.yz).rgb; diffuseColor.rgb = min(diffuseColor.rgb, vec3(1.)) * t; if (g > 0.) totalEmissiveRadiance += t * (g > .7 ? 1.1 : uNight * 1.3); roughnessFactor = .5; metalnessFactor = 0.; cc_ = .2; ccr_ = .25; }
#ifdef DIRT
{ float g = n3_(vOp * vec3(9., 14., 9.)) * .6 + n3_(vOp * vec3(38., 22., 38.)) * .4, lo = (1. - smoothstep(.12, .95, vOp.y)), d = clamp(lo * lo * .75 + g * .5 - .35, 0., .7) * (kind_ == 1 ? .25 : kind_ == 6 || kind_ == 5 ? .3 : 1.) + (kind_ == 1 ? .03 * g : .015);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .145, .115), d * .62); roughnessFactor = mix(roughnessFactor, .92, d * .8); metalnessFactor *= 1. - d; cc_ *= 1. - .85 * d; ccr_ += .25 * d; if (kind_ == 1) alpha_ = min(1., alpha_ + d * .5); }
#endif`;
const FRAG_LIGHT = /* glsl */`
material.clearcoat = cc_; material.clearcoatF0 = vec3(.055); material.clearcoatRoughness = min(max(ccr_, .045) + geometryRoughness, 1.); material.specularColor = vec3(F0_); material.specularColorBlended = mix(vec3(F0_), diffuseColor.rgb, metalnessFactor); material.specularF90 = kind_ == 6 ? .4 : 1.;`;
const FRAG_ENV = /* glsl */`
{ vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = inverseTransformDirection(geometryViewDir, viewMatrix), wc = inverseTransformDirection(clearcoatNormal, viewMatrix), R_ = reflect(-wv, wn), Rc_ = reflect(-wv, wc); float o_, k_ = 0.;
#ifdef STREET
  k_ = stNear(vWp); if (k_ > 0.) { vec3 a_ = stMirror(vWp, normalize(mix(R_, wn, pow(material.roughness, 4.))), stLod(material.roughness)), b_ = cc_ > .01 ? stMirror(vWp, Rc_, stLod(material.clearcoatRoughness)) : vec3(0.); if (k_ < 1.) { a_ = mix(street_(radiance, R_, vWp, material.roughness), a_, k_); b_ = mix(street_(clearcoatRadiance, Rc_, vWp, material.clearcoatRoughness), b_, k_); } radiance = a_ * sky_; clearcoatRadiance = b_ * sky_; }
#endif
  if (k_ <= 0.) { radiance = street_(radiance, R_, vWp, material.roughness) * sky_; if (cc_ > .01) clearcoatRadiance = street_(clearcoatRadiance, Rc_, vWp, material.clearcoatRoughness) * sky_; }
  irradiance = shadeLight(irradiance, wn, vWp, o_) * sky_;
#ifndef STREET
  irradiance *= mix(vec3(.62, .56, .5), vec3(1.), smoothstep(-.6, .7, wn.y));
#endif
  float rim_ = pow(1. - max(dot(normal, geometryViewDir), 0.), 3.);
  if (kind_ == 7) irradiance *= vec3(1.09, 1.0, .96); if (fz_ > 0.) irradiance *= 1. + rim_ * fz_ * 1.4; }`;
const FRAG_OUT = /* glsl */`
outgoingLight += diffuseColor.rgb * vec3(1., .78, .5) * lit_ * uNight * 1.7;
if (kind_ == 1) { float k = max(dot(normal, geometryViewDir), 0.), F = F0_ + (1. - F0_) * pow(1. - k, 5.); outgoingLight = totalDiffuse * alpha_ + totalSpecular; diffuseColor.a = clamp(alpha_ + (1. - alpha_) * F, 0., 1.); } else diffuseColor.a = 1.;
#include <opaque_fragment>`;

const made = new Map(); let tex = null;
/** dirt: road dust towards the ground (vehicles standing on y = 0). One material per setting, shared by everybody. */
export function vehicleMaterial({ dirt = true } = {}) {
  const key = dirt ? 'd' : 'c'; if (made.has(key)) return made.get(key); tex ??= atlas();
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .05 });
  // opaque parts have alpha 1; glass comes last in every model, so it lies over the cabin behind it
  m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
  m.defines.OWN_SHADE = ''; if (dirt) m.defines.DIRT = '';
  wire(m, (s) => {
    s.uniforms.tAtlas = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + VERT_NORMAL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_POS).replace('#include <color_vertex>', '')
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_COLOR + '\nif (bias_ > .5) { vec4 q_ = projectionMatrix * vec4(mvPosition.xyz * .998, 1.); gl_Position.z = q_.z / q_.w * gl_Position.w; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + FRAG_SURF)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (h_ != 0.) normal = bump_(-vViewPosition, normal, h_);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + FRAG_LIGHT)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + FRAG_ENV).replace('#include <opaque_fragment>', FRAG_OUT);
  }, 'vehicle' + key);
  made.set(key, m); return m;
}
let sh = null;
/** Draws nothing itself: for the simple stand-ins that throw the shadows of detailed models. */
export const shadowOnly = () => (sh ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
