// Renders the OG card and favicons from inline SVG. Run: node scripts/og.mjs
import sharp from 'sharp';
import { writeFileSync } from 'fs';

const brick = '#b04a2c', cream = '#f3eada', coal = '#1f2124', amber = '#f0a52a';

// Simple bicycle, drawn in a 200x130 box, stroke in `c`.
const bike = (c, w = 9) => `
  <g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="40" cy="90" r="36"/><circle cx="160" cy="90" r="36"/>
    <path d="M40 90 L70 28 L130 28 L160 90 M40 90 L100 90 L70 28 M130 28 L100 90 M70 28 L70 16 M56 16 L84 16 M130 28 L138 10 M128 10 L148 10"/>
    <circle cx="100" cy="90" r="6" fill="${c}"/>
  </g>`;

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect width="1200" height="630" fill="${brick}"/>
  <rect y="470" width="1200" height="160" fill="${cream}"/>
  <rect y="458" width="1200" height="12" fill="${coal}"/>
  <g transform="translate(900 70) scale(1.3)">${bike(cream)}</g>
  <text x="80" y="235" font-family="DejaVu Sans" font-weight="bold" font-size="112" fill="${cream}">Bike Jikiaze</text>
  <text x="84" y="305" font-family="DejaVu Sans" font-size="40" fill="${cream}" opacity=".92">Ride a bicycle around Jikia House, Tbilisi</text>
  <text x="84" y="365" font-family="DejaVu Sans" font-size="30" fill="${cream}" opacity=".8">A 3D cycling game in your browser · 9 places to find · timed lap</text>
  <text x="84" y="565" font-family="DejaVu Sans" font-weight="bold" font-size="40" fill="${coal}">Free to play. No download.</text>
  <circle cx="1090" cy="550" r="26" fill="${amber}" stroke="${coal}" stroke-width="6"/>
</svg>`;

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="52" fill="${brick}"/>
  <g transform="translate(30 70)">${bike(cream, 14)}</g>
</svg>`;

// OG card: the first-person start view (captured by scripts/shot.mjs) with a small title badge.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect x="36" y="36" width="470" height="96" rx="14" fill="${brick}" stroke="${cream}" stroke-width="4"/>
  <g transform="translate(58 52) scale(.32)">${bike(cream, 14)}</g>
  <text x="140" y="92" font-family="DejaVu Sans" font-weight="bold" font-size="48" fill="${cream}">Bike Jikiaze</text>
  <rect x="36" y="548" width="420" height="46" rx="10" fill="${coal}" opacity=".8"/>
  <text x="54" y="580" font-family="DejaVu Sans" font-size="24" fill="${cream}">Ride around Jikia House, Tbilisi · free in your browser</text>
</svg>`;
await sharp('scripts/og-shot.jpg').resize(1200, 630).composite([{ input: Buffer.from(badge) }]).jpeg({ quality: 90 }).toFile('public/og-image.jpg');
await sharp('scripts/og-shot.jpg').resize(2400, 1260).jpeg({ quality: 84 }).toFile('public/splash.jpg'); // loading screen backdrop
writeFileSync('public/favicon.svg', icon);
await sharp(Buffer.from(icon)).resize(180).png().toFile('public/apple-touch-icon.png');
await sharp(Buffer.from(icon)).resize(32).png().toFile('public/favicon-32.png');
await sharp(Buffer.from(icon)).resize(192).png().toFile('public/icon-192.png');
await sharp(Buffer.from(icon)).resize(512).png().toFile('public/icon-512.png');
console.log('done');
