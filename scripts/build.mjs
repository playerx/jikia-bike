// Makes dist/ from public/ and writes dist/files.json: a fingerprint of every file, by which sw.js knows what changed.
import { rmSync, cpSync, readdirSync, readFileSync, writeFileSync } from 'fs'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url'; import { join } from 'path';
const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'dist'); rmSync(out, { recursive: true, force: true }); cpSync(join(root, 'public'), out, { recursive: true });
const list = {}; for (const e of readdirSync(out, { recursive: true, withFileTypes: true })) if (e.isFile()) { const f = join(e.parentPath, e.name), p = '/' + f.slice(out.length + 1).replaceAll('\\', '/'); if (p !== '/sw.js') list[p] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16); }
writeFileSync(join(out, 'files.json'), JSON.stringify(list)); console.log(`dist: ${Object.keys(list).length} files listed`);
