// Weather: fine, rain, mist. Rain falls, wets the streets and dries off again; mist lies on the river and the low streets, and comes by itself in the early morning.
import * as THREE from 'three'; import { env } from './env.js'; import { clamp, damp, smooth } from '../util.js';
const BOX = [26, 15, 26], NAMES = [['Fine weather', ''], ['Rain', 'Wet cobbles: brake early and cross the rails straight'], ['Morning mist', 'It lies on the river and climbs into the Baixa']];
export class Weather {
  /** n = most drops at once. */
  constructor(scene, { n = 4200, kind = 0 } = {}) {
    this.kind = kind; this.rain = this.cover = kind === 1 ? 1 : 0; this.wet = this.rain; this.mist = kind === 2 ? 1 : 0; this.n = n; const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); let h = 91; const r = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < s.length; i++) s[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: env.uTime, uEye: env.uEye, uFogCol2: env.uFogCol2, uLampCol: env.uLampCol, uNight: env.uNight, uLamps: env.uLamps, uWind: { value: new THREE.Vector2(1.3, .5) }, uPx: { value: .0012 } },
      vertexShader: `attribute vec4 aS; uniform float uTime, uPx; uniform vec3 uEye; uniform vec2 uWind; varying float vA, vU; varying vec3 vP;
        void main() { vec3 B = vec3(${BOX.map((v) => v.toFixed(1)).join()}), v = vec3(uWind.x, -8.6 - 1.6 * aS.w, uWind.y), p = mod(aS.xyz * B + v * uTime - uEye, B) - B * .5; p.y += 2.; vec3 d = normalize(v), e = normalize(p), s = normalize(cross(d, e)); float r = length(p);
          p += -d * position.y * (.34 + .22 * aS.w) + s * position.x * max(.0020, r * uPx * .62); vP = p + uEye; vU = position.y; vA = smoothstep(.5, 1.6, r) * (1. - smoothstep(8., 13., r)) * min(1., .0032 / max(r * uPx, .0016)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `uniform vec3 uFogCol2, uLampCol; uniform float uNight; uniform vec4 uLamps[${env.uLamps.value.length}]; varying float vA, vU; varying vec3 vP;
        void main() { vec3 c = uFogCol2 * 1.25 + .03; if (uNight > .02) for (int i = 0; i < 4; i++) { vec3 d = uLamps[i].xyz - vP; c += uLampCol * uLamps[i].w * uNight * .5 / (1.5 + dot(d, d)); } gl_FragColor = vec4(c, vA * .52 * sin(vU * 3.1416));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.drops = new THREE.Mesh(g, m); this.drops.frustumCulled = false; this.drops.renderOrder = 6; this.drops.matrixAutoUpdate = false; g.instanceCount = 0; scene.add(this.drops);
  }
  next() { this.kind = (this.kind + 1) % 3; return NAMES[this.kind]; }
  /** hour: mist comes by itself between six and nine. */
  update(dt, hour, sky) {
    const k = this.kind, own = 0; this.cover = damp(this.cover, k === 1 ? 1 : 0, .7, dt); this.rain = damp(this.rain, k === 1 && this.cover > .55 ? 1 : 0, .8, dt); if (k !== 1 && this.rain < .01) this.rain = 0;
    this.wet = k === 1 ? Math.min(1, this.wet + dt * this.rain / 9) : Math.max(0, this.wet - dt / 70); this.mist = damp(this.mist, k === 2 ? 1 : own, .5, dt);
    env.uWet.value = this.wet; env.uRain.value = this.rain; env.uCover.value = clamp(this.cover, 0, 1); env.uMist.value = Math.max(this.mist, this.rain * .16); this.drops.geometry.instanceCount = Math.round(this.n * this.rain); this.drops.visible = this.rain > .01; if (sky && Math.abs(this.cover - (this.lit ?? 0)) + Math.abs(env.uMist.value - (this.litM ?? 0)) > .05) { this.lit = this.cover; this.litM = env.uMist.value; sky.last = -9; }
  }
}
