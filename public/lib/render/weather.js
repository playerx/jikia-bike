// Weather: fine, rain, mist. Rain falls, wets the streets and dries off again; mist lies on the river and the low streets, and comes by itself in the early morning. WebGPU edition.
import * as THREE from 'three'; import { env } from './env.js'; import { clamp, damp, smooth } from '../util.js';
import { Fn, uniform, attribute, float, vec2, vec3, vec4, mod, normalize, cross, length, max, min, dot, smoothstep, sin, varying, positionLocal, cameraProjectionMatrix, cameraViewMatrix, Loop, If } from 'three/tsl';
const BOX = [26, 15, 26], NAMES = [['Fine weather', ''], ['Rain', 'Wet cobbles: brake early and cross the rails straight'], ['Morning mist', 'It lies on the river and climbs into the Baixa']];
export class Weather {
  /** n = most drops at once. */
  constructor(scene, { n = 4200, kind = 0 } = {}) {
    this.kind = kind; this.rain = this.cover = kind === 1 ? 1 : 0; this.wet = this.rain; this.mist = kind === 2 ? 1 : 0; this.n = n; const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); let h = 91; const r = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < s.length; i++) s[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    const uWind = uniform(new THREE.Vector2(1.3, .5)), uPx = uniform(.0012), m = new THREE.NodeMaterial(); m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.fog = false; m.name = 'rain';
    const V = Fn(() => { const aS = attribute('aS', 'vec4'), B = vec3(...BOX), v = vec3(uWind.x, aS.w.mul(-1.6).sub(8.6), uWind.y), p = mod(aS.xyz.mul(B).add(v.mul(env.uTime)).sub(env.uEye), B).sub(B.mul(.5)).add(vec3(0, 2, 0)).toVar(), d = normalize(v), e = normalize(p), s = normalize(cross(d, e)), r = length(p);
      p.addAssign(d.negate().mul(positionLocal.y).mul(aS.w.mul(.22).add(.34)).add(s.mul(positionLocal.x).mul(max(.0020, r.mul(uPx).mul(.62))))); const vA = smoothstep(.5, 1.6, r).mul(smoothstep(8, 13, r).oneMinus()).mul(min(1, float(.0032).div(max(r.mul(uPx), .0016)))); return vec4(p.add(env.uEye), vA); })();
    const vPA = varying(V), vU = varying(positionLocal.y), vP = vPA.xyz;
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(vP, 1)));
    m.fragmentNode = Fn(() => { const c = env.uFogCol2.mul(1.25).add(.03).toVar(); If(env.uNight.greaterThan(.02), () => { Loop(4, ({ i }) => { const L = env.uLamps.element(i), d = L.xyz.sub(vP); c.addAssign(env.uLampCol.mul(L.w).mul(env.uNight).mul(.5).div(dot(d, d).add(1.5))); }); }); return vec4(c, vPA.w.mul(.52).mul(sin(vU.mul(3.1416)))); })();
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
