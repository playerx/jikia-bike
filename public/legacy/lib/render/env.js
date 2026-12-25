// Values that every shader shares: time of day, lamps near the rider, wind.
import * as THREE from 'three';
export const NL = 10; // lamps that light their surroundings at once
export const env = {
  uTime: { value: 0 }, uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uEye: { value: new THREE.Vector3() }, uWet: { value: 0 }, uRain: { value: 0 }, uMist: { value: 0 }, uCover: { value: 0 }, // weather.js
  uLamps: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -999, 0, 0)) }, uLampCol: { value: new THREE.Color('#ffb765') }, uFogCol2: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() }, uHead: { value: new THREE.Vector4(0, -999, 0, 0) },
  // the live picture of the street (street_light.js): two cubes and how far they are blended, where each was taken, light by direction, street height, and 1 while the picture itself is being taken
  tSt0: { value: null }, tSt1: { value: null }, tIrr: { value: null }, uSt0: { value: new THREE.Vector4(0, -999, 0, 0) }, uSt1: { value: new THREE.Vector4(0, -999, 0, 0) }, uStMix: { value: 1 }, uStOn: { value: 0 }, uStG: { value: 0 }, uProbe: { value: 0 },
};
/** false on phones: no live street picture there, only a fixed estimate of what the houses hide and throw back. Set before the first material is compiled. */
export const look = { street: true };
{ const n = 256, d = new Uint16Array(n * n); let h = 7; for (let i = 0; i < d.length; i++) { h = (Math.imul(h ^ (h >>> 15), 2246822519) + i * 40503) >>> 0; d[i] = THREE.DataUtils.toHalfFloat(((h ^ (h >>> 13)) & 65535) / 65535); } const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; env.tNoise = { value: t }; } // white noise, read smoothly by the surface shaders
/* Sun shadows that are crisp where something touches the ground and widen with the distance to whatever throws them.
   Four taps close by ask for any blocker; six taps further out only count blockers far enough away to be that blurred (a cone towards the sun). Deep shade is done after the first four.
   The sharp map is used wherever it reaches, not only up to a fixed depth, so the street picture can use it too. */
{ const C = THREE.ShaderChunk, g = C.shadowmap_pars_fragment.indexOf('float getSunShadow('), i = C.shadowmap_pars_fragment.lastIndexOf('#if NUM_SUN_LIGHT_SHADOWS > 0', g), j = C.shadowmap_pars_fragment.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0', i); if (g > 0 && i > 0 && j > i) C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, i) + /* glsl */`#if NUM_SUN_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
    float sunCone(sampler2DShadow m, mat4 M, vec3 q, vec2 px, float ph, float wide) { float a = 0.; for (int i = 0; i < 4; i++) a += texture(m, vec3(q.xy + vogelDiskSample(i, 4, ph) * px * 1.25, q.z)); if (a < .01) return 0.; a *= .25; if (wide < .01) return a;
      vec3 k = vec3(length(vec3(M[0].x, M[1].x, M[2].x)), length(vec3(M[0].y, M[1].y, M[2].y)), length(vec3(M[0].z, M[1].z, M[2].z))); float b = 0.; for (int i = 0; i < 6; i++) { float R = .07 + .085 * float(i), t = float(i) * 2.399963 + ph; b += texture(m, vec3(q.xy + vec2(cos(t), sin(t)) * R * k.xy, q.z - R * 52. * k.z)); } return a * b / 6.; }
    float inside(vec3 q, float x0, vec2 px) { vec2 a = min(q.xy - vec2(x0, 0.), vec2(x0 + .5, 1.) - q.xy) - px * 5.; return min(min(a.x * 2., a.y), (1. - q.z) * 4.); }
    float getSunShadow(sampler2DShadow m, SunLightShadow s, int idx) {
      vec4 P = vec4(vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * s.shadowNormalBias, 1.); vec2 px = vec2(.5, 1.) / s.shadowMapSize; float ph = interleavedGradientNoise(gl_FragCoord.xy) * PI2, k = 0., near = 1.;
      vec3 q = (sunShadowMatrix[0] * P).xyz; float e = inside(q, 0., px); if (e > 0.) { q.z += s.shadowBias; near = sunCone(m, sunShadowMatrix[0], q, px, ph, 1.); k = smoothstep(0., .035, e); if (k >= 1.) return mix(1., near, s.shadowIntensity); }
      vec4 P1 = vec4(vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * s.shadowNormalBias * 2.5, 1.); vec3 r = (sunShadowMatrix[1] * P1).xyz; float f = inside(r, .5, px), wide = 1.; if (f > 0.) { r.z += s.shadowBias; wide = mix(1., sunCone(m, sunShadowMatrix[1], r, px, ph, 0.), smoothstep(0., .03, f)); }
      return mix(1., mix(wide, near, k), s.shadowIntensity); }
  #endif
  ` + C.shadowmap_pars_fragment.slice(j); else console.warn('sun shadows: three.js changed, using its own'); }
/** Light of the street lamps, added to whatever a built-in material has worked out. Needs vWp (world position) and gives all materials the same haze. */
export const LAMP_PARS = /* glsl */`
uniform float uNight, uTime, uMist; uniform vec4 uLamps[${NL}]; uniform vec3 uLampCol, uEye, uSun, uFogCol2, uFogSun; uniform vec4 uHead; // front light: place and heading
vec3 lampLight(vec3 p, vec3 n) { vec3 s = vec3(0.); for (int i = 0; i < ${NL}; i++) { vec3 d = uLamps[i].xyz - p; float r2 = dot(d, d); if (r2 > 700.) continue; float k = max(dot(n, d) * inversesqrt(r2 + .01), 0.) * .85 + .15; s += k * uLamps[i].w / (1.2 + r2 * .55) * (1. - smoothstep(150., 700., r2)); } vec3 h = p - uHead.xyz; float hd = length(h), hf = dot(h.xz, vec2(sin(uHead.w), -cos(uHead.w))) / max(hd, .01); vec3 c = s * uLampCol; if (hf > .5 && hd < 42.) c += vec3(1., .96, .88) * smoothstep(.72, .985, hf) * (1. - smoothstep(.1, 1.6, h.y)) * 13. / (5. + hd * hd * .42) * (.35 + .65 * max(dot(n, -h) / max(hd, .01), 0.)); return c; }
vec3 haze(vec3 c, vec3 p) { vec3 v = p - uEye; float d = length(v); v /= max(d, .001); float h = exp(-max(p.y, 0.) * .006), f = 1. - exp(-pow(d * .00040 * (.45 + .65 * h), 1.08)); if (uMist > .003) f = 1. - (1. - f) * exp(-d * uMist * .0085 * (.16 + .84 * exp(-max((p.y + uEye.y) * .5 - 5., 0.) * .034))); /* mist lies low */ float s = pow(max(dot(v, uSun), 0.), 6.); return mix(c, mix(uFogCol2, uFogSun, s * .75), clamp(f, 0., .97)); }`;
/** What shiny things mirror (stMirror) and how much light comes from each side in the shade (tIrr). */
export const STREET_PARS = /* glsl */`
uniform samplerCube tSt0, tSt1, tIrr; uniform vec4 uSt0, uSt1; uniform float uStMix, uStOn, uStG, uProbe;
float stNear(vec3 p) { return uStOn * (1. - smoothstep(34., 56., distance(p, uSt1.xyz))); }
float stLod(float r) { return clamp(7.6 + 2. * log2(max(r, .04)), 0., 8.); }
vec3 stOne(samplerCube t, vec3 o, vec3 R, float lod) { float b = dot(o, R), q = b * b - dot(o, o), r = 1. / max(textureLod(t, R, 3.).a, .003); vec3 d = o + R * (sqrt(max(q + r * r, 0.)) - b); r = 1. / max(textureLod(t, d, 1.).a, .003); d = o + R * (sqrt(max(q + r * r, 0.)) - b); return textureLod(t, d, max(lod, 3.2 - 3.2 * smoothstep(-.42, .0, d.y / length(d)))).rgb; } // the ground is only a soft tone in a mirror
vec3 stMirror(vec3 p, vec3 R, float lod) { vec3 c = stOne(tSt1, p - uSt1.xyz, R, lod); if (uStMix < .995) c = mix(stOne(tSt0, p - uSt0.xyz, R, lod), c, uStMix); return c; }
vec3 stSoft(vec3 p, vec3 R, float lod) { vec3 o = p - uSt1.xyz; o *= min(1., 9. / max(length(o), .1)); float b = dot(o, R); vec3 d = o + R * (sqrt(max(b * b - dot(o, o) + 170., 0.)) - b), c = textureLod(tSt1, d, lod).rgb; if (uStMix < .995) c = mix(textureLod(tSt0, d, lod).rgb, c, uStMix); return c; }`;
/** Light in the shade: what the houses leave of the sky, and what they throw back. open = share of the sky that is seen from here. */
const SHADE_PARS = /* glsl */`
#ifdef STREET
vec3 shadeLight(vec3 sky, vec3 n, vec3 p, out float open) { vec4 e = texture(tIrr, n); float h = smoothstep(5., 26., p.y - uStG) * .75; open = mix(.6, mix(e.a, 1., h), uStOn); return mix(sky * .7, max(mix(e.rgb, max(sky, e.rgb), h), sky * .52), uStOn); } // never less than some open sky: the picture is taken at the rider, and a tree over him does not darken the whole street
#else
vec3 shadeLight(vec3 sky, vec3 n, vec3 p, out float open) { float h = smoothstep(3., 24., p.y - uStG); open = mix(.6, 1., h); return sky * mix(1., 1.12, h); }
#endif`;
const SHADE = /* glsl */`
#ifndef OWN_SHADE
{ float o_; vec3 wn_ = inverseTransformDirection(normal, viewMatrix); irradiance = shadeLight(irradiance, wn_, vWp, o_); radiance *= o_;
  #if defined(STREET) && defined(GLOSS)
    { float r_ = material.roughness; radiance = mix(radiance, stSoft(vWp, normalize(mix(reflect(normalize(vWp - uEye), wn_), wn_, r_ * r_ * r_ * r_)), stLod(r_)), uStOn); } // stone underfoot picks up the bright end of the street
  #endif
}
#endif
`;
/** Hook world position, street-lamp light and haze into a built-in material. extra(shader) may add more. */
export function wire(mat, extra, key = '') {
  const own = mat.onBeforeCompile, ownKey = mat.customProgramCacheKey; mat.fog = false;
  mat.onBeforeCompile = (s, r) => {
    own?.call(mat, s, r);
    for (const k of ['uTime', 'uNight', 'uLamps', 'uLampCol', 'uEye', 'uSun', 'uFogCol2', 'uFogSun', 'uMist', 'uHead', 'tNoise', 'uStG', ...(look.street ? ['tSt0', 'tSt1', 'tIrr', 'uSt0', 'uSt1', 'uStMix', 'uStOn', 'uProbe'] : [])]) s.uniforms[k] = env[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q_ = vec4(transformed, 1.); 
      #ifdef USE_INSTANCING
        q_ = instanceMatrix * q_;
      #endif
      vWp = (modelMatrix * q_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', (look.street ? '#define STREET\n' : '') + '#include <common>\nvarying vec3 vWp;' + LAMP_PARS + (look.street ? STREET_PARS : 'uniform float uStG;') + SHADE_PARS)
      .replace('#include <lights_fragment_end>', SHADE + '#include <lights_fragment_end>')
      .replace('#include <opaque_fragment>', `if (uNight > .02) { vec3 wn_ = inverseTransformDirection(normal, viewMatrix); outgoingLight += diffuseColor.rgb * lampLight(vWp, wn_) * uNight; }\n#include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = haze(gl_FragColor.rgb, vWp);
      #ifdef STREET
        if (uProbe > .5) gl_FragColor.a = 1. / max(length(vWp - uEye), .3);
      #endif
      #include <tonemapping_fragment>`);
    extra?.(s);
  };
  mat.customProgramCacheKey = () => 'w' + key; return mat;
}
/** Standard vertex-coloured material for props and models. */
export const propMat = (o = {}, extra, key = 'p') => wire(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .05, ...o }), extra, key);
