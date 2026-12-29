// Ground height in metres, 0 at the start point. A smooth surface fitted to NASA SRTM 30 m elevation data
// (survey of 2000, read through Open Topo Data on a 60 m grid): the site falls about 25 m from west to east.
// The fit follows the survey points within 2.4 m (rms); steps and walls smaller than a street are not in the data.
import { PITS } from './data.js';
const M = [[550.8532, -0.5032, 3.6387, -0.1453], [-12.4998, -0.2558, -1.6644, 0.0861], [2.3713, -0.1565, -0.8965, 0.0], [1.7548, 0.0107, 0.0, 0.0], [-0.246, 0.894, 0.0, 0.0]], X0 = 55, Z0 = -90, R = 270, clamp = (v) => v < -1 ? -1 : v > 1 ? 1 : v;
const raw = (x, z) => { const u = clamp((x - X0) / R), v = clamp((z - Z0) / R), a = [1, u, 2 * u * u - 1, 4 * u * u * u - 3 * u, 8 * u ** 4 - 8 * u * u + 1], b = [1, v, 2 * v * v - 1, 4 * v * v * v - 3 * v]; let s = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) s += M[i][j] * a[i] * b[j]; return s; };
const BASE = raw(14, 39.4);
export const Hraw = (x, z) => raw(x, z) - BASE;
/** The sunken walkways (data.js PITS) with their floor level y and the stairs at both ends: the block's floor is the survey height 1 m out from its shop face, less the depth. */
export const PITS3 = PITS.map(q => { let s = 0; for (let k = 0; k <= 1; k += .25) s += Hraw(q.a[0] + q.t[0] * q.L * k + q.n[0], q.a[1] + q.t[1] * q.L * k + q.n[1]); const y = s / 5 + .08 - q.d, ends = [0, q.L].map((e, i) => { const h = Hraw(q.a[0] + q.t[0] * e + q.n[0] * q.W / 2, q.a[1] + q.t[1] * e + q.n[1] * q.W / 2) - y, k = Math.ceil(h / .17); return { s: e, dir: i ? -1 : 1, h, k, rise: h / k, len: k * .29 }; }); return { ...q, y, ends }; });
/** Ground height for whatever moves: the survey surface, or the floor of a sunken walkway (its stairs, 1.3 m from the shops outwards, count as ramps). */
export const H = (x, z) => { for (const q of PITS3) { const rx = x - q.a[0], rz = z - q.a[1], d = rx * q.n[0] + rz * q.n[1]; if (d <= 0 || d >= q.W) continue; const s = rx * q.t[0] + rz * q.t[1]; if (s < 0 || s > q.L) continue; let y = q.y; if (d > 1.3) for (const e of q.ends) { const u = (s - e.s) * e.dir; if (u >= 0 && u < e.len) y += e.h * (1 - u / e.len); } return y; } return Hraw(x, z); };
export const SEA = BASE; // height of the start point above sea level
/** Slope towards east and south, metres per metre. */
export const slope = (x, z) => [(raw(x + 1, z) - raw(x - 1, z)) / 2, (raw(x, z + 1) - raw(x, z - 1)) / 2];
