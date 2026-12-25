// What one sees through the windows of trams and tuk-tuks: seats, poles and the places where people sit or stand. All in Parts (shape.js); b = LIT makes rooms dim by day and lit after dark.
import { M, PI, turn, block } from './shape.js';
export const LIT = 1.5;
const K = (c, kind, a = 0, b = LIT) => [c, [kind, a, b]];

/** Bench across the vehicle. x, z = middle, y = floor, w = half width, dir = 1 looks to -z. */
export function seat(P, x, y, z, w, dir, cushion, frame = K('#2a2c2e', M.metal, 0.2)) {
  block(P, [x, y + 0.42, z], [w, 0.045, 0.21], cushion); block(P, [x, y + 0.72, z + dir * 0.235], [w, 0.28, 0.035], cushion, { pitch: dir * 0.14 }); block(P, [x, y + 1.005, z + dir * 0.275], [w * 1.02, 0.016, 0.022], frame, { pitch: dir * 0.14 });
  for (const s of [1, -1]) block(P, [x + s * (w - 0.03), y + 0.19, z + dir * 0.05], [0.015, 0.19, 0.16], frame);
}
export const pole = (P, x, y0, y1, z, k, r = 0.016) => turn(P, [x, y0, z], [0, 1, 0], [[0, r], [y1 - y0, r]], k, 6, [false, false]);
/** Somebody belongs here: written down for the game, which puts a real person on it (life.js). y = top of the seat, or the floor for { stand }; move: see crowd.js. → [x, y of the floor a 0.45 m seat would stand on, z, yaw, move, role] */
export const place = (P, x, y, z, dir, { stand = false, move, role = '' } = {}) => (P.seats ??= []).push([x, stand ? y : y - (move === 'tuk' ? 0.52 : 0.48), z + (stand || move ? 0 : dir * 0.07), dir > 0 ? 0 : PI, move ?? (stand ? 'idle' : 'lap'), role]); // cushions give a little
/** The geometry g with the places of its Part; turned = the model was turned round. */
export const withSeats = (g, P, turned = false) => { g.userData.seats = (P.seats ?? []).map(([x, y, z, a, ...r]) => (turned ? [-x, y, -z, a + PI, ...r] : [x, y, z, a, ...r])); return g; };
