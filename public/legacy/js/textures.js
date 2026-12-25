// Every texture is drawn in code on a canvas; nothing is loaded.
import * as THREE from 'three';
import { rng, inPoly } from './layout.js';
import { AREAS, ROADS, COURTS, PATHS, BOUNDS, BLOCKS, OTHERS } from './data.js';
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export function bars() { const [c, g] = cv(256, 256); g.fillStyle = '#23262a'; for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 5, 0, 5, 256); g.fillRect(0, 0, 256, 16); g.fillRect(0, 236, 256, 12); const t = tex(c); return t; }
export function net() { const [c, g] = cv(128); g.strokeStyle = '#2d5a4c'; g.lineWidth = 5; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 128); g.moveTo(0, i * 16); g.lineTo(128, i * 16); g.stroke(); } return tex(c); }
const STYLE = { grocery: ['#1f6b3a', '#ffffff'], greens: ['#3c6a24', '#f4f7e8'], pharmacy: ['#0f6e5c', '#ffffff'], clinic: ['#dfe9ec', '#1f5c78'], dentist: ['#e4ecee', '#23627c'], cafe: ['#2a211c', '#f1dfc3'], bakery: ['#6b3f1d', '#ffe9c4'], pastry: ['#efe0d8', '#7a2f45'], burger: ['#2b1d18', '#f3a43a'], alcohol: ['#201a20', '#e2b56a'], toys: ['#274b8f', '#ffe066'], florist: ['#24352a', '#f0b9c6'], books: ['#33261d', '#f0e4cc'], beauty: ['#2a2528', '#efc9d2'], jeweller: ['#1d1f24', '#e3cf9d'], fitness: ['#1c2b2e', '#9fe0cf'], scooters: ['#1b2f3a', '#8fe06a'], pets: ['#c9521c', '#ffffff'], moto: ['#23262a', '#ff9b3a'], office: ['#2a2e33', '#dfe3e6'], hotel: ['#26303a', '#f0dca8'], house: ['#2d2a27', '#e8dfcf'], school: ['#e9e4d8', '#2f4257'] };
/** One sheet with every name from the map, 4 across and 16 down. Plain lettering, never a logo. */
export function signs(list) { const [c, g] = cv(2048), [e, n] = cv(2048); n.fillStyle = '#000'; n.fillRect(0, 0, 2048, 2048); list.forEach((b, i) => { const x = (i % 4) * 512, y = Math.floor(i / 4) * 128, [bg, fg] = STYLE[b.t] || STYLE.office, light = /^#[def]/.test(bg); g.fillStyle = bg; g.fillRect(x, y, 512, 128); n.fillStyle = light ? '#3a3a38' : '#050505'; n.fillRect(x, y, 512, 128); const words = b.n.split(' '), F = (s) => `700 ${s}px "Noto Sans Georgian", "Sylfaen", sans-serif`; let lines = [b.n], s = 66; g.font = F(s); if (g.measureText(b.n).width > 620 && words.length > 1) { const h = b.n.length / 2; let k = 1, best = 1e9; for (let q = 1; q < words.length; q++) { const d = Math.abs(words.slice(0, q).join(' ').length - h); if (d < best) { best = d; k = q; } } lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')]; s = 44; } g.font = F(s); while (s > 18 && Math.max(...lines.map(l => g.measureText(l).width)) > 466) g.font = F(--s); for (const q of [g, n]) { q.font = F(s); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = q === n && light ? '#0a0a0a' : fg; lines.forEach((l, k) => q.fillText(l, x + 256, y + 66 + (k - (lines.length - 1) / 2) * s * 1.12)); } }); return [tex(c, true, false), tex(e, true, false)]; }
export function plates() { const [c, g] = cv(1024); BLOCKS.forEach((b, i) => { const x = (i % 6) * 170, y = Math.floor(i / 6) * 170; g.fillStyle = '#1f4f86'; g.fillRect(x, y, 168, 168); g.fillStyle = '#fff'; g.font = '700 74px "Noto Sans Georgian", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.id, x + 84, y + 88, 150); }); return tex(c, true, false); }

// The whole ground, painted from the map. Returns colour and a material mask (r grass, g asphalt, b paver)
function painted(size) {
  const [c, g] = cv(size), [d, k] = cv(size / 2), W = BOUNDS.x1 - BOUNDS.x0, R = rng(21), sc = size / W;
  g.setTransform(sc, 0, 0, sc, -BOUNDS.x0 * sc, -BOUNDS.z0 * sc); k.setTransform(sc / 2, 0, 0, sc / 2, -BOUNDS.x0 * sc / 2, -BOUNDS.z0 * sc / 2);
  const poly = (q, p) => { q.beginPath(); p.forEach((a, i) => i ? q.lineTo(a[0], a[1]) : q.moveTo(a[0], a[1])); q.closePath(); };
  const line = (q, p, w, s, cap = 'round') => { q.lineCap = cap; q.lineJoin = 'round'; q.lineWidth = w; q.strokeStyle = s; q.beginPath(); p.forEach((a, i) => i ? q.lineTo(a[0], a[1]) : q.moveTo(a[0], a[1])); q.stroke(); };
  g.fillStyle = '#a49e93'; g.fillRect(BOUNDS.x0, BOUNDS.z0, W, W); k.fillStyle = '#00f'; k.fillRect(BOUNDS.x0, BOUNDS.z0, W, W);
  const col = { grass: '#66803f', lot: '#6b6c6c', yellow: '#b5a88c', dirt: '#a08c70', sand: '#b7a27c', soil: '#75583f' }, mask = { grass: '#f00', lot: '#0f0', yellow: '#0f0', dirt: '#0f0', sand: '#0f0', soil: '#0f0' };
  for (const a of AREAS) { poly(g, a.p); g.fillStyle = col[a.s]; g.fill(); if (a.s === 'grass') { g.strokeStyle = '#cfc8bb'; g.lineWidth = .28; g.stroke(); } poly(k, a.p); k.fillStyle = mask[a.s]; k.fill(); }
  // patchy grass and stains
  for (let i = 0; i < 900; i++) { const x = BOUNDS.x0 + R() * W, z = BOUNDS.z0 + R() * W, gr = AREAS.some(a => a.s === 'grass' && inPoly(a.p, x, z)); const r = .4 + R() * 2.4; g.fillStyle = gr ? `hsla(${66 + R() * 34},38%,${24 + R() * 20}%,.22)` : `rgba(60,55,48,${.02 + R() * .05})`; g.beginPath(); g.ellipse(x, z, r, r * (.5 + R() * .5), R() * 3, 0, 6.3); g.fill(); }
  for (const p of PATHS) { line(g, p, 2.5, '#cdc5b6'); line(g, p, 2.1, '#b6a896'); line(k, p, 2.3, '#00f'); }
    for (const r of ROADS) { line(g, r.p, r.w, r.s === 'asphalt' ? '#5b5c5e' : '#928d85'); line(k, r.p, r.w, r.s === 'asphalt' ? '#0f0' : '#00f'); }
  for (const r of ROADS) { // wheel wear
    g.globalAlpha = .1; for (const o of [-1.15, 1.15]) line(g, r.p.map(q => [q[0] + o, q[1]]), .8, '#2a2a2a'); g.globalAlpha = 1;
    if (r.line) { g.setLineDash([3, 4]); line(g, r.p, .14, '#e9e6dc', 'butt'); g.setLineDash([]); }
  }
  for (const r of ROADS) if (r.park) for (const s of [-1, 1]) if (r.park[s < 0 ? 0 : 1]) { // yellow bay marks, as on the real street
    let base = 0; for (let i = 1; i < r.p.length; i++) { const [x0, z0] = r.p[i - 1], [x1, z1] = r.p[i], L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L; for (let q = (5.7 - base % 5.7) + 2.15; q < L; q += 5.7) { const X = x0 + dx * q, Z = z0 + dz * q, a = r.w / 2, b = a + 2.1; if (ROADS.some(o => o !== r && o.p.some(e => Math.hypot(e[0] - X, e[1] - Z) < 5))) continue; line(g, [[X - dz * a * s, Z + dx * a * s], [X - dz * b * s, Z + dx * b * s]], .13, '#d9a92e', 'butt'); } base += L; }
  }
  for (const q of COURTS) { poly(g, q.p); g.fillStyle = q.c; g.fill(); g.strokeStyle = '#eee'; g.lineWidth = .1; const o = q.p, ce = [0, 1].map(i => o.reduce((s, a) => s + a[i], 0) / 4), I = o.map(a => [ce[0] + (a[0] - ce[0]) * .9, ce[1] + (a[1] - ce[1]) * .9]); poly(g, I); g.stroke(); const M = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; line(g, [M(I[1], I[2]), M(I[3], I[0])], .1, '#eee'); g.beginPath(); g.arc(ce[0], ce[1], 1.6, 0, 6.3); g.stroke(); poly(k, q.p); k.fillStyle = '#0f0'; k.fill(); }
  // zebra crossings on Politkovskaia
  const zebra = (x, z, ax, az, len, wid) => { for (let i = 0; i < len / 1; i++) { const X = x + ax * (i - len / 2 + .5), Z = z + az * (i - len / 2 + .5); line(g, [[X - az * wid / 2, Z + ax * wid / 2], [X + az * wid / 2, Z - ax * wid / 2]], .5, '#ecebe4', 'butt'); } };
  zebra(-1, 63, -.12, .99, 11, 3.2); zebra(94, 80, -.1, .99, 11, 3.2); zebra(-105, 48, -.13, .99, 11, 3.2);
  // darker ground right beside the walls
  for (const b of [...BLOCKS, ...OTHERS]) { poly(g, b.p); g.strokeStyle = 'rgba(35,30,25,.13)'; g.lineWidth = 2.4; g.stroke(); g.lineWidth = 1; g.stroke(); }
  return c;
}

/** Class pictures for the ground shader (m1: grass, asphalt, inner street · m2: footpath, loose ground, sports court), the painted lines, and the coloured plan used for the little map. */
export function groundSheets(size) {
  const W = BOUNDS.x1 - BOUNDS.x0, make = (n, bg) => { const [c, g] = cv(n), s = n / W; if (bg) { g.fillStyle = bg; g.fillRect(0, 0, n, n); } g.setTransform(s, 0, 0, s, -BOUNDS.x0 * s, -BOUNDS.z0 * s); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
  const [a, A] = make(size, '#000'), [b, B] = make(size, '#000'), [p, P] = make(size), K = { grass: ['#f00', '#000'], asphalt: ['#0f0', '#000'], paver: ['#00f', '#000'], path: ['#000', '#f00'], loose: ['#000', '#0f0'], court: ['#000', '#00f'], slab: ['#000', '#000'] };
  const trace = (g, q, close) => { g.beginPath(); q.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); if (close) g.closePath(); }, area = (q, k) => { trace(A, q, 1); A.fillStyle = K[k][0]; A.fill(); trace(B, q, 1); B.fillStyle = K[k][1]; B.fill(); }, line = (q, w, k) => { for (const [g, i] of [[A, 0], [B, 1]]) { trace(g, q); g.lineWidth = w; g.strokeStyle = K[k][i]; g.stroke(); } };
  const S = { grass: 'grass', lot: 'asphalt', yellow: 'slab', dirt: 'loose', sand: 'loose', soil: 'loose' }; for (const q of AREAS) area(q.p, S[q.s]); for (const q of PATHS) line(q, 2.1, 'path'); for (const r of ROADS) line(r.p, r.w, r.s === 'asphalt' ? 'asphalt' : 'paver'); for (const q of COURTS) area(q.p, 'court');
  const mark = (q, w, s, dash) => { P.lineCap = 'butt'; P.setLineDash(dash || []); trace(P, q); P.lineWidth = w; P.strokeStyle = s; P.stroke(); P.setLineDash([]); }, wh = 'rgba(222,219,208,.92)', ye = 'rgba(204,152,34,.9)';
  for (const r of ROADS) { if (r.line) mark(r.p, .13, wh, [3, 4]); if (r.park) for (const s of [-1, 1]) if (r.park[s < 0 ? 0 : 1]) { let base = 0; for (let i = 1; i < r.p.length; i++) { const [x0, z0] = r.p[i - 1], [x1, z1] = r.p[i], L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L; for (let q = (5.7 - base % 5.7) + 2.15; q < L; q += 5.7) { const X = x0 + dx * q, Z = z0 + dz * q, u = r.w / 2 + .2, v = u + 2.1; if (ROADS.some(o => o !== r && o.p.some(e => Math.hypot(e[0] - X, e[1] - Z) < 5))) continue; mark([[X - dz * u * s, Z + dx * u * s], [X - dz * v * s, Z + dx * v * s]], .11, ye); } base += L; } } }
  for (const q of COURTS) { const o = q.p, ce = [0, 1].map(i => o.reduce((s, a) => s + a[i], 0) / 4), I = o.map(v => [ce[0] + (v[0] - ce[0]) * .9, ce[1] + (v[1] - ce[1]) * .9]), M = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; mark([...I, I[0], I[1]], .09, wh); mark([M(I[1], I[2]), M(I[3], I[0])], .09, wh); P.beginPath(); P.arc(ce[0], ce[1], 1.6, 0, 6.3); P.lineWidth = .09; P.strokeStyle = wh; P.stroke(); }
  for (const [x, z, ax, az] of [[-1, 63, -.12, .99], [94, 80, -.1, .99], [-105, 48, -.13, .99]]) for (let i = 0; i < 11; i++) { const X = x + ax * (i - 5), Z = z + az * (i - 5); mark([[X - az * 1.6, Z + ax * 1.6], [X + az * 1.6, Z - ax * 1.6]], .5, wh); }
  const T = (c, srgb) => { const t = tex(c, srgb, false); t.flipY = false; return t; }, t = T(p, true); t.premultiplyAlpha = true; return [T(a, false), T(b, false), t, painted(1024)];
}
