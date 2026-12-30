// Changing to another character: the camera climbs into the sky in steps, crosses the yard and comes down on the other one, wherever they were left.
import * as THREE from 'three';
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export const LEVELS = [28, 80, 170], UP_END = 1.6, PAN = 1.1, DOWN = 1.7; // metres above the ground; seconds
/** Seconds into the climb → [how far from the rider's camera to the bird's eye 0..1, height]. Quick moves with short rests between them. */
export function climb(t) { const a = ease(t / .55), b = ease((t - .70) / .30), c = ease((t - 1.15) / .35); return [a, LEVELS[0] + (LEVELS[1] - LEVELS[0]) * b + (LEVELS[2] - LEVELS[1]) * c]; }
const EYE = new THREE.Vector3(), AIM = new THREE.Vector3(), UP = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P0 = new THREE.Vector3();
export class Swap {
  /** from: {x, z, yaw} of the one being left (yaw as the picture has it: ahead is sin, -cos). */
  constructor(from, ground) { this.from = { ...from }; this.to = null; this.t = 0; this.ground = ground; this.phase = 'up'; this.done = false; }
  /** Where to come down. Until this is called the camera waits at the top. */
  land(to) { this.to = { ...to }; }
  /** Moves on by dt; at = where the character in play is now. True in the one frame in which the characters are to be exchanged. */
  step(dt, at) {
    this.t += dt; if (this.phase === 'up') { Object.assign(this.from, at); if (this.t < UP_END) return false; if (!this.ready) { this.t = UP_END; return false; } this.phase = 'pan'; this.t = 0; return true; }
    if (this.phase === 'pan') { if (this.t >= PAN) { this.phase = 'down'; this.t = 0; } } else if (this.t >= DOWN) this.done = true; return false;
  }
  /** Sets cam, which holds the rider's own camera of this frame, to the picture of the flight. */
  view(cam) {
    const a = this.from, b = this.to ?? a, p = this.phase, s = p === 'up' ? 0 : p === 'pan' ? ease(this.t / PAN) : 1, [k, h] = climb(p === 'up' ? this.t : p === 'pan' ? UP_END : UP_END * (1 - this.t / DOWN)), x = a.x + (b.x - a.x) * s, z = a.z + (b.z - a.z) * s, yaw = a.yaw + wrap(b.yaw - a.yaw) * s, g = this.ground(a.x, a.z) * (1 - s) + this.ground(b.x, b.z) * s;
    AIM.set(x, g, z); EYE.set(x, g + h, z); UP.set(Math.sin(yaw), 0, -Math.cos(yaw)); M.lookAt(EYE, AIM, UP); Q.setFromRotationMatrix(M); P0.copy(cam.position); cam.position.lerpVectors(P0, EYE, k); cam.quaternion.slerp(Q, k);
  }
}
