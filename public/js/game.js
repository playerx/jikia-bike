import * as THREE from 'three';
import { H, SEA } from './terrain.js';
import { makeLayout, inPoly, lineDist } from './layout.js';
import { World, Bike, STEP } from './sim.js';
import { env, look as lookCfg } from '../lib/render/env.js';
import { Post } from '../lib/render/post.js';
import { Sky } from '../lib/render/sky.js';
import { StreetLight } from '../lib/render/street_light.js';
import { Weather } from '../lib/render/weather.js';
import { Rider, RIDERS } from '../lib/render/rider.js';
import { loadSheets } from './mats.js';
import { buildWorld } from './world.js';
import { makeLife } from './life.js';
import { Sound } from './sound.js';
import { BIZ, COURTS, START, PLACES, LAP, BOUNDS, AREAS, PATHS, ROADS } from './data.js';

const $ = (i) => document.getElementById(i), store = { get(k, d) { try { return JSON.parse(localStorage.getItem('jikia:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('jikia:' + k, JSON.stringify(v)); } catch { } } };
const touch = matchMedia('(pointer:coarse)').matches, detail = store.get('detail', 'auto'), low = new URLSearchParams(location.search).has('high') ? false : detail === 'full' ? false : true /* Light unless the player picks Full (menu) or opens ?high */, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), HOURS = { morning: 9.3, noon: 13.4, gold: 16.9, dusk: 18.75, night: 22 };
let done = 0; const tick = async (s, p) => { done = Math.max(done, p); $('load').textContent = s; $('bar').style.width = done * 100 + '%'; await new Promise(r => setTimeout(r, 20)); };

const KIND = { grocery: 'Supermarket', greens: 'Fruit and vegetables', pharmacy: 'Pharmacy', clinic: 'Clinic', dentist: 'Dentist', cafe: 'Café', bakery: 'Bakery', pastry: 'Pastry shop', burger: 'Fast food', alcohol: 'Drinks', toys: 'Toys', florist: 'Flowers', books: 'Books', beauty: 'Beauty salon', jeweller: 'Jewellery', fitness: 'Movement studio', scooters: 'Electric scooters', pets: 'Pet shop', moto: 'Motorcycles', office: 'Office', hotel: 'Hotel', house: 'Apartment building', school: 'School' };
async function boot() {
  const canvas = $('view'); let renderer; lookCfg.street = !low;
  try { renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); await renderer.init(); } catch (e) { console.error(e); $('load').textContent = 'This page needs WebGPU or WebGL 2. Please try an up-to-date browser.'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false; console.log('renderer:', renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'); // the finishing pass does its own tone curve and sRGB
  const q = new URLSearchParams(location.search), maxRatio = +q.get('dpr') || Math.min(devicePixelRatio || 1, touch ? 2 : low ? 1.25 : 1.6), minRatio = touch ? .8 : .6, slowMs = touch ? 36 : 22, fastMs = touch ? 26 : 13.5, stats = q.has('stats'); let ratio = maxRatio; renderer.setPixelRatio(ratio);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .1, 9000); cam.rotation.order = 'YXZ';
  const post = new Post(renderer, { samples: low ? 2 : 4, ao: !touch }), sky = new Sky(renderer, scene, { shadow: touch ? 1024 : low ? 1536 : 2048, far: 260 }), street = lookCfg.street ? new StreetLight(renderer, scene) : null, eyes = new THREE.Vector3();
  await tick('Loading surfaces', .04); try { await Promise.race([document.fonts.load('700 62px "Noto Sans Georgian"', 'პური'), new Promise(r => setTimeout(r, 2500))]); } catch { }
  const sheets = await loadSheets(low, (p) => { done = Math.max(done, .04 + p * .36); $('bar').style.width = done * 100 + '%'; });
  await tick('Laying bricks on 34 buildings', .42); const L = makeLayout(), world = new World(L); let st = .42;
  const parts = await buildWorld(scene, L, sheets, renderer, { low }, () => tick(st < .6 ? 'Laying bricks on 34 buildings' : 'Planting trees', st += .08));
  await tick('Calling the neighbours out', .86); const rider = new Rider(scene, store.get('rider', 'beanie')); await rider.ready; const life = makeLife(scene, world, parts, low, L), weather = new Weather(scene, { n: touch ? 800 : low ? 1500 : 4200 }), snd = new Sound(), eyeWorld = { height: H, surface: (x, z) => world.inside(x, z) ? 255 : 0 };
  life.ev.bark = (d) => snd.bark(d); life.ev.flap = () => snd.flap(); rider.mode = 1; rider.calm = calm;
  const bike = new Bike(START.x, START.z, START.yaw), keys = new Set(), stick = { on: false, x: 0, y: 0 };
  const skipFly = !new URLSearchParams(location.search).has('fly'); // no flight over the yard before the ride, the camera waits behind the bike (?fly brings it back)
  let mode = 'fly', hour = clamp(+store.get('hour', 16.9) || 16.9, 0, 24);
  const setHour = (h) => { hour = h; store.set('hour', h); $('hour').value = h; const m = Math.round((h % 1) * 60 / 5) * 5 % 60; $('clock').textContent = `${Math.floor(h)}:${String(m).padStart(2, '0')}`; document.querySelectorAll('[data-time]').forEach(b => b.setAttribute('aria-pressed', Math.abs(HOURS[b.dataset.time] - h) < .06)); }, setTime = (n) => setHour(HOURS[n]); setHour(hour);
  const setRain = (v) => { weather.kind = v; $('rain').setAttribute('aria-pressed', v === 1); $('dry').setAttribute('aria-pressed', v !== 1); }; $('rain').onclick = () => setRain(1); $('dry').onclick = () => setRain(0); $('hour').oninput = (e) => setHour(+e.target.value);

  $('riders').replaceChildren(...RIDERS.map((r) => { const b = document.createElement('button'); b.dataset.rider = r.id; b.textContent = r.name; return b; }));
  const riderButtons = () => document.querySelectorAll('[data-rider]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rider === rider.who)); riderButtons(); for (const b of document.querySelectorAll('[data-rider]')) b.onclick = async () => { if (b.dataset.rider === rider.who) return; await rider.setRider(b.dataset.rider); store.set('rider', rider.who); riderButtons(); };
  for (const b of document.querySelectorAll('[data-detail]')) { b.setAttribute('aria-pressed', (b.dataset.detail === 'light') === low); b.onclick = () => { if ((b.dataset.detail === 'light') === low) return; store.set('detail', b.dataset.detail); location.reload(); }; }

  // ---- places to find
  const found = new Set(store.get('found', [])), ring = new THREE.Mesh(new THREE.TorusGeometry(.42, .07, 8, 28), new THREE.MeshStandardMaterial({ color: '#e39a1f', emissive: '#e38a10', emissiveIntensity: 1.1, roughness: .35, metalness: .4 })), marks = PLACES.map(p => { const m = ring.clone(); m.position.set(p.at[0], H(...p.at) + 2.1, p.at[1]); scene.add(m); m.visible = !found.has(p.id); return m; });
  const list = () => { $('n').textContent = `${found.size} / ${PLACES.length}`; $('places').replaceChildren(...PLACES.map(p => { const li = document.createElement('li'), a = document.createElement('b'), b = document.createElement('span'); a.textContent = p.ka; b.textContent = p.en; li.append(a, b); if (found.has(p.id)) li.className = 'done'; return li; })); }; list();
  let toastT = 0; const toast = (a, b) => { $('toast').replaceChildren(Object.assign(document.createElement('b'), { textContent: a }), Object.assign(document.createElement('span'), { textContent: b })); $('toast').classList.add('on'); toastT = 3.6; };

  // ---- timed lap
  const gate = new THREE.Mesh(new THREE.TorusGeometry(2.1, .09, 10, 48), new THREE.MeshStandardMaterial({ color: '#efe6d3', emissive: '#ffb347', emissiveIntensity: 2 })); gate.visible = false; scene.add(gate);
  let lap = null, best = store.get('lap', 0); const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  const showBest = () => { $('lapb').textContent = best ? `Timed lap · best ${fmt(best)}` : 'Timed lap'; }; showBest();
  const place = () => { const p = LAP[lap.i % LAP.length], q = LAP[(lap.i + LAP.length - 1) % LAP.length]; gate.position.set(p[0], H(...p) + 1.6, p[1]); gate.rotation.y = Math.atan2(p[0] - q[0], p[1] - q[1]); };
  const startLap = () => { if (mode !== 'ride') ride(); bike.reset(START.x, START.z + 6, START.yaw); rider.cam.init = false; lap = { i: 0, t: 0, go: false }; gate.visible = true; place(); toast('წრე', 'Follow the ten rings around the yard'); $('panel').hidden = true; };

  // ---- camera
  let blend = 0, look = 0; const ct = new THREE.Vector3(), fp = new THREE.Vector3(), ft = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const flyAt = (t) => { const a = calm ? -.5 : t * .02 - .55; fp.set(10 + Math.sin(a) * 105, 47 + Math.sin(t * .05) * 4, -30 + Math.cos(a) * 150); ft.set(4, 6, -50); };
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crank: 0, wheel: 0, turn: 0, stand: 0, sway: 0, bob: 0, jc: 0, jt: 0 };
  const setPose = () => { pose.x = bike.x; pose.z = bike.z; pose.y = H(bike.x, bike.z); pose.pitch += (Math.atan(bike.grade) - pose.pitch) * .15; pose.yaw = -bike.yaw; pose.lean = -bike.lean; pose.steer = -bike.steer; pose.crank = bike.crank; pose.wheel = bike.wheel; pose.turn = -bike.v * Math.tan(bike.steer) / 1.05; const v = Math.abs(bike.v), j = Math.min(1, v / 7); pose.jc = calm ? 0 : Math.sin(T * 47) * .0016 * j; pose.jt = calm ? 0 : Math.sin(T * 39) * .0009 * j; pose.sway = Math.sin(bike.crank) * (keys.has('up') || stick.on ? .5 : 0) * Math.max(0, 1 - v / 7); };

  function ride() { if (mode === 'ride') return; mode = 'ride'; blend = calm || skipFly ? 1 : 0; rider.cam.init = false; document.body.classList.add('riding'); $('panel').hidden = true; snd.start(); if (!store.get('seen', 0)) { toast(touch ? 'Left thumb: ride and steer' : 'W or ↑ to pedal', touch ? 'Right button rings the bell' : 'A D steer, S brakes, space rings the bell'); toastT = 6; store.set('seen', 1); } }
  const menu = () => { $('panel').hidden = !$('panel').hidden; if (!$('panel').hidden) $('lapb').focus({ preventScroll: true }); };
  $('go').onclick = ride; $('menu').onclick = menu; $('close').onclick = menu; $('lapb').onclick = startLap; $('home').onclick = () => { bike.reset(START.x, START.z, START.yaw); rider.cam.init = false; lap = null; gate.visible = false; $('panel').hidden = true; };
  const nextCam = () => { rider.mode = [2, 0, 1][[1, 2, 0].indexOf(rider.mode)] ?? 1; rider.cam.init = false; }; $('camb').onclick = nextCam; $('snd').onclick = (e) => { snd.off = !snd.off; snd.mute(snd.off); e.currentTarget.setAttribute('aria-pressed', !snd.off); e.currentTarget.textContent = snd.off ? 'Sound off' : 'Sound on'; };
  document.querySelectorAll('[data-time]').forEach(b => b.onclick = () => setTime(b.dataset.time));
  const map = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'sp', ShiftRight: 'sp' };
  addEventListener('keydown', (e) => { if (mode !== 'ride') { if ((e.code === 'Enter' || map[e.code] === 'up') && !e.target.closest?.('button')) ride(); else return; } if (map[e.code]) { keys.add(map[e.code]); e.preventDefault(); } else if (e.code === 'Space' && !e.repeat) { if (e.target.tagName === 'BUTTON') e.target.blur(); snd.bell(); ringBell(); e.preventDefault(); } else if (e.code === 'KeyC') nextCam(); else if (e.code === 'KeyT') { const n = Object.values(HOURS); setHour(n.find(h => h > hour + .05) ?? n[0]); } else if (e.code === 'KeyQ') setRain(weather.kind === 1 ? 0 : 1); else if (e.code === 'KeyR') $('home').click(); else if (e.code === 'Escape' || e.code === 'KeyM') menu(); });
  addEventListener('keyup', (e) => keys.delete(map[e.code])); addEventListener('blur', () => keys.clear());
  const ringBell = () => { for (const p of life.P) if (Math.hypot(p.x - bike.x, p.z - bike.z) < 14) p.off = Math.sign(p.off || 1) * 1.1; };
  $('bell').onpointerdown = (e) => { e.preventDefault(); snd.bell(); ringBell(); };
  const pad = $('pad'), nub = $('nub'); const mv = (e) => { const r = pad.getBoundingClientRect(), q = r.width / 2; let x = (e.clientX - r.left - q) / q, y = (e.clientY - r.top - q) / q; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; nub.style.transform = `translate(${x * 42}px,${y * 42}px)`; }; pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); stick.on = true; mv(e); }; pad.onpointermove = (e) => stick.on && mv(e); pad.onpointerup = pad.onpointercancel = () => { stick.on = false; stick.x = stick.y = 0; nub.style.transform = ''; };
  let drag = null; canvas.onpointerdown = (e) => { drag = [e.clientX, rider.look.x, e.clientY, rider.look.y]; }; addEventListener('pointermove', (e) => { if (drag) { rider.look.x = drag[1] + (e.clientX - drag[0]) * .006; rider.look.y = clamp(drag[3] - (e.clientY - drag[2]) * .004, -.7, .7); rider.look.idle = 0; } }); addEventListener('pointerup', () => { drag = null; });

  // ---- small map, cut from the painted ground
  const mm = $('mm'), mg = mm.getContext('2d'), small = document.createElement('canvas'); small.width = small.height = 1024; { const g = small.getContext('2d'); g.drawImage(parts.mapCanvas, 0, 0, 1024, 1024); const s = 1024 / (BOUNDS.x1 - BOUNDS.x0); for (const [b, c] of [...L.polys.map((b, i) => [b.p, i < 34 ? '#a8492f' : '#8c867b'])]) { g.fillStyle = c; g.beginPath(); b.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] - BOUNDS.x0) * s, (q[1] - BOUNDS.z0) * s)); g.fill(); } }
  const drawMap = () => { const w = mm.width, s = 1024 / (BOUNDS.x1 - BOUNDS.x0), z = 1.05; mg.save(); mg.clearRect(0, 0, w, w); mg.beginPath(); mg.arc(w / 2, w / 2, w / 2, 0, 6.3); mg.clip(); mg.fillStyle = '#8f8a7e'; mg.fillRect(0, 0, w, w); mg.translate(w / 2, w / 2); mg.rotate(rider.cam.init ? -rider.cam.yaw : bike.yaw); mg.scale(z, z); mg.translate(-(bike.x - BOUNDS.x0) * s, -(bike.z - BOUNDS.z0) * s); mg.drawImage(small, 0, 0); const dot = (x, y, c, r) => { mg.fillStyle = c; mg.strokeStyle = '#1d1f22'; mg.lineWidth = 1.2; mg.beginPath(); mg.arc((x - BOUNDS.x0) * s, (y - BOUNDS.z0) * s, r, 0, 6.3); mg.fill(); mg.stroke(); }; for (const p of PLACES) if (!found.has(p.id)) dot(p.at[0], p.at[1], '#f0a52a', 4.6); if (lap) { const p = LAP[lap.i % LAP.length]; dot(p[0], p[1], '#fff', 6); } mg.restore(); mg.save(); mg.translate(w / 2, w / 2); mg.rotate(rider.cam.init ? -rider.cam.yaw - bike.yaw : 0); mg.fillStyle = '#fff'; mg.strokeStyle = '#1d1f22'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(0, -10); mg.lineTo(7, 8); mg.lineTo(0, 4); mg.lineTo(-7, 8); mg.closePath(); mg.fill(); mg.stroke(); mg.restore(); };

  const grassy = (x, z) => { if (COURTS.some(q => inPoly(q.p, x, z))) return false; for (const a of AREAS) if ((a.s === 'grass' || a.s === 'soil') && inPoly(a.p, x, z)) { for (const p of PATHS) if (lineDist(x, z, p) < 1.3) return false; for (const r of ROADS) if (lineDist(x, z, r.p) < r.w / 2) return false; return true; } return false; };
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 70 : 58; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
  let last = 0, acc = 0, T = 0, soft = false, hitT = 0, mapT = 0, fr = 0, ms = 14, fast = 0; 
  const refresh = (x, y, z) => { // what is close gets the detailed model
    const far = (i, d) => { const o = seenAt[i]; if (o && Math.hypot(o[0] - x, o[1] - y, o[2] - z) < d) return false; seenAt[i] = [x, y, z]; return true; };
    if (far(0, 7)) parts.trees(x, z); if (y - H(x, z) < 25 && far(1, 2.5)) parts.grass(x, z); if (far(2, 5)) parts.near(x, y, z); if (far(3, 5)) for (const f of parts.small) f(x, y, z); if (far(4, 1.5)) parts.lamps(x, z); }; const seenAt = [];
  // ---- gamepad (standard mapping; PS5: ✕ 0, ○ 1, □ 2, △ 3, L1 4, R1 5, L2 6, R2 7, Options 9, d-pad 12-15, left stick axes 0/1, right stick 2/3)
  let padPrev = []; const dz = (v) => Math.abs(v || 0) < .15 ? 0 : v;
  const readPad = () => { const g = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(g => g && g.connected) : null; if (!g) { padPrev = []; return null; } const b = g.buttons.map(x => x.value), hit = (i) => b[i] > .5 && !(padPrev[i] > .5), ax = g.axes;
    const r = { go: Math.max(b[7] || 0, b[12] > .5 ? 1 : 0, -dz(ax[1])), brake: Math.max(b[6] || 0, b[13] > .5 ? 1 : 0, dz(ax[1])), turn: dz(ax[0]) ? -Math.sign(ax[0]) * Math.min(1, Math.abs(ax[0]) ** 1.5 * 1.1) : (b[14] > .5 ? 1 : 0) - (b[15] > .5 ? 1 : 0), lx: dz(ax[2]), ly: dz(ax[3]), cross: hit(0), circle: hit(1), square: hit(2), tri: hit(3), l1: hit(4), opt: hit(9) }; padPrev = b; return r; };
  addEventListener('gamepadconnected', () => { toast('Controller connected', 'Left stick steers, R2 pedals, L2 brakes, ✕ rings the bell'); toastT = 5; });
  const frame = (dt, draw = true) => {
    const gp = readPad();
    if (gp) { if (mode !== 'ride') { if (gp.cross || gp.opt) ride(); } else { if (gp.cross) { snd.bell(); ringBell(); } if (gp.tri) nextCam(); if (gp.square) { const n = Object.values(HOURS); setHour(n.find(h => h > hour + .05) ?? n[0]); } if (gp.circle) setRain(weather.kind === 1 ? 0 : 1); if (gp.opt) menu(); if (gp.l1) $('home').click(); if (gp.lx || gp.ly) { rider.look.x += gp.lx * dt * 2.8; rider.look.y = clamp(rider.look.y - gp.ly * dt * 1.8, -.7, .7); rider.look.idle = 0; } } }
    T += dt; env.uTime.value += dt;
    if (mode === 'ride') {
      const inp = { go: keys.has('up') ? 1 : 0, brake: keys.has('dn') ? 1 : 0, turn: (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0) }; if (stick.on) { inp.go = clamp(-stick.y * 1.5 + .25, 0, 1); inp.brake = Math.max(0, stick.y * 1.4 - .35); if (inp.brake) inp.go = 0; inp.turn = -Math.sign(stick.x) * Math.min(1, Math.abs(stick.x) ** 1.5 * 1.1); } if (gp && (gp.go || gp.brake || gp.turn)) { inp.go = Math.max(inp.go, gp.go); inp.brake = Math.max(inp.brake, gp.brake); if (inp.brake) inp.go = 0; if (gp.turn) inp.turn = gp.turn; }
      acc = Math.min(acc + dt, .1); let hit = 0; while (acc >= STEP) { bike.step(inp, world, soft); hit = Math.max(hit, bike.bump); acc -= STEP; } hitT -= dt; if (hit > 1.4 && hitT < 0) { snd.bump(hit); hitT = .35; }
      PLACES.forEach((p, i) => { if (!found.has(p.id) && Math.hypot(p.at[0] - bike.x, p.at[1] - bike.z) < 5.5) { found.add(p.id); store.set('found', [...found]); marks[i].visible = false; list(); snd.chime(); toast(p.ka, found.size === PLACES.length ? 'That was the last one. You know the whole yard.' : `${p.en}, ${found.size} of ${PLACES.length}`); } });
      if (lap) { if (lap.go) lap.t += dt; $('lapt').textContent = fmt(lap.t); if (Math.hypot(gate.position.x - bike.x, gate.position.z - bike.z) < 2.9) { if (lap.i === LAP.length) { const r = !best || lap.t < best; if (r) { best = lap.t; store.set('lap', best); showBest(); } toast(fmt(lap.t), r ? 'New best lap' : `Best is ${fmt(best)}`); lap = null; gate.visible = false; } else { lap.go = true; lap.i++; place(); } snd.chime(); } }
      $('lapt').hidden = !lap; $('kmh').textContent = Math.round(Math.abs(bike.v) * 3.6);
    }
    if (fr % 15 === 0 && mode === 'ride') { let b = null, d = 100; for (const z of BIZ) if (z.front) { const q = (z.front[0] - bike.x) ** 2 + (z.front[1] - bike.z) ** 2; if (q < d) { d = q; b = z; } } $('near').hidden = !b; if (b) { $('near').firstElementChild.textContent = b.n; $('near').lastElementChild.textContent = KIND[b.t] || ''; } $('alt').textContent = Math.round(SEA + pose.y) + ' m'; const g = Math.round(bike.grade * 100); $('grade').textContent = Math.abs(g) < 2 ? '' : (g > 0 ? 'აღმართი ' : 'დაღმართი ') + Math.abs(g) + '%'; }
    if (fr % 6 === 0) soft = grassy(bike.x, bike.z);
    weather.update(dt, hour, sky); sky.set(hour); const night = env.uNight.value; renderer.toneMappingExposure = .74 * (1 + .30 * env.uCover.value * (1 - night)) * (1 + .42 * clamp((15 - sky.el) / 13, 0, 1) * (1 - .55 * night)) * (1 + .3 * clamp((2 - sky.el) / 4, 0, 1) * clamp((sky.el + 9) / 5, 0, 1)); for (const f of parts.update) f();
    setPose(); rider.pose(pose, bike, dt); life.update(dt, T, bike); snd.frame(mode === 'ride' ? bike.v : 0, bike.crank, soft, night > .5); marks.forEach((m, i) => { m.rotation.y = T * 1.6 + i; m.position.y = H(...PLACES[i].at) + 2.1 + Math.sin(T * 2 + i) * .12; });
    if (mode === 'fly') { if (skipFly) rider.camera(cam, pose, bike, dt, eyeWorld); else { flyAt(T); cam.position.copy(fp); cam.up.set(0, 1, 0); cam.lookAt(ft); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } } }
    else { rider.camera(cam, pose, bike, dt, eyeWorld); if (blend < 1) { blend = Math.min(1, blend + dt / 2.8); const k = blend * blend * (3 - 2 * blend); q0.copy(cam.quaternion); ct.copy(cam.position); flyAt(T); cam.position.lerpVectors(fp, ct, k); cam.position.y += Math.sin(k * Math.PI) * 9 * (1 - k); m0.lookAt(fp, ft, UP); cam.quaternion.setFromRotationMatrix(m0).slerp(q0, k); } }
    env.uHead.value.set(pose.x + Math.sin(pose.yaw) * 1.05, pose.y + .85, pose.z - Math.cos(pose.yaw) * 1.05, pose.yaw); env.uEye.value.copy(cam.position); cam.updateMatrixWorld(); refresh(cam.position.x, cam.position.y, cam.position.z); parts.cars(cam.position.x, cam.position.z, life.cars);
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on'); if ((mapT -= dt) < 0 && mode === 'ride') { mapT = .06; drawMap(); }
        if (draw) { if (street) { if (mode === 'fly' || blend < .5) eyes.copy(cam.position); else eyes.set(pose.x, pose.y + 1.5, pose.z); const gy = H(eyes.x, eyes.z); if (!street.ready) street.all(eyes, gy, hour); else street.step(eyes, gy, hour, dt, {}); } sky.shadows(!low || fr % (touch ? 3 : 2) === 0); renderer.info.reset(); post.render(scene, cam, { sun: env.uSun.value, sunK: clamp((sky.el - 1) / 6, 0, 1) * (1 - env.uCover.value), night, time: env.uTime.value }); } fr++;
  };
  // trade a little resolution for speed when frames run long, and give it back when there is room
  let sum = 0, n = 0, hinted = false; const loop = (now) => { if (!window.__hold && !document.hidden) { const raw = (now - last) / 1000; if (last && raw < .5) { ms = ms * .95 + raw * 50; sum += raw; if (++n && sum > 1) { if (!q.get('dpr') && T > 4) { if (ms > slowMs && ratio > minRatio) { ratio = Math.max(minRatio, ratio * .87); renderer.setPixelRatio(ratio); size(); } else if (ms > 34 && !low && !hinted && mode === 'ride') { hinted = true; toast('Running slowly?', 'Menu, Detail, Light is much faster'); toastT = 6; } else if (ms < fastMs && ratio < maxRatio && ++fast > 4) { fast = 0; ratio = Math.min(maxRatio, ratio * 1.08); renderer.setPixelRatio(ratio); size(); } } if (stats) { $('load').hidden = false; $('load').textContent = `${Math.round(1000 / ms)} fps · ${ratio.toFixed(2)}× · ${low ? 'light' : 'full'} · ${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'}`; } sum = n = 0; } } frame(Math.min(.05, last ? raw : .016)); } last = now; requestAnimationFrame(loop); };
  window.game = { bike, world, frame, setTime, setHour, setRain, ride, L, cam, renderer, scene, post, rider, life, parts, weather, env, sky, street, setBlend: (v) => { blend = v; }, view: (v) => { rider.mode = v; rider.cam.init = false; }, jump: (x, z, yaw) => { bike.reset(x, z, yaw); rider.cam.init = false; } };
  await tick('Opening the shops', .95); frame(.016, false); try { await post.warm(scene, cam); } catch (e) { console.warn(e); } frame(.016); $('load').hidden = true; $('prog').hidden = true; document.body.classList.add('ready'); $('go').disabled = false; requestAnimationFrame(loop);
}
boot().catch((e) => { console.error(e); $('load').hidden = false; $('load').textContent = 'Something went wrong while building the scene: ' + e.message; });
