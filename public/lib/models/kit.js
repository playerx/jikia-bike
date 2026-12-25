import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));

/** Paint a whole geometry one colour (adds the `color` attribute). */
export function tint(g, color) {
  const c = C(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** Move / turn / scale in place. rot = [x,y,z] radians, scale = number or [x,y,z]. */
export function place(g, x = 0, y = 0, z = 0, rot = [0, 0, 0], scale = 1) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s));
  g.applyMatrix4(m); return g;
}
const done = (g, color) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return tint(o, color); };
/** Box centred on x/z with its base at y. */
export const box = (w, h, d, color, x = 0, y = 0, z = 0, rot = [0, 0, 0]) =>
  place(done(new THREE.BoxGeometry(w, h, d), color), x, y + h / 2, z, rot);
/** Upright cylinder, base at y. rt = top radius, rb = bottom radius. */
export const cyl = (rt, rb, h, color, x = 0, y = 0, z = 0, seg = 10, open = false) =>
  place(done(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), color), x, y + h / 2, z);
export const cone = (r, h, color, x = 0, y = 0, z = 0, seg = 10) => cyl(0, r, h, color, x, y, z, seg);
/** Ellipsoid centred at x,y,z. */
export const sphere = (r, color, x = 0, y = 0, z = 0, scale = [1, 1, 1], ws = 12, hs = 8) =>
  place(done(new THREE.SphereGeometry(r, ws, hs), color), x, y, z, [0, 0, 0], scale);
/** Straight round bar between two points [x,y,z]. */
export function tube(a, b, r, color, seg = 6, r2 = r) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = done(new THREE.CylinderGeometry(r2, r, L, seg, 1), color);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = A.add(B).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return g;
}
/** Turned profile: pts = [[radius, y], ...] from bottom to top. */
export const lathe = (pts, color, seg = 12, x = 0, y = 0, z = 0) =>
  place(done(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), color), x, y, z);
/** 2D outline [[x,y],...] in the x/y plane pushed out by depth along z, centred on z. holes = list of outlines. */
export function extrude(outline, depth, color, holes = [], x = 0, y = 0, z = 0, rot = [0, 0, 0]) {
  const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2); return place(done(g, color), x, y, z, rot);
}
/** Join a (nested) list of kit geometries into one. */
export const merge = (...list) => mergeGeometries(list.flat(Infinity).filter(Boolean), false);
