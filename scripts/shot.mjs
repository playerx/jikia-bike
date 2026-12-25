// Renders the game in headless Chromium (software GL) and saves the canvas. Run: node scripts/shot.mjs
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 2400, height: 1260 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/?dpr=1');
await p.waitForSelector('body.ready', { timeout: 500000 });
console.log('ready');
await p.evaluate(() => { window.__hold = true; game.setHour(16.9); game.setRain(0); });
await p.waitForTimeout(500);
const d = await p.evaluate(() => { for (let i = 0; i < 12; i++) game.frame(.016); return document.getElementById('view').toDataURL('image/png'); });
writeFileSync('/tmp/og-raw.png', Buffer.from(d.split(',')[1], 'base64'));
console.log('saved');
await b.close();
