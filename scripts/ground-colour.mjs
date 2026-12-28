// node scripts/ground-colour.mjs     the computer's ground colours baked for a phone: public/assets/ground/colour.webp (dev page up on 5173).
// A phone's ground is four pictures laid over and over, and was neon grass in the green country and grey stones in the desert.
// It takes its colour from this now, and from its own four pictures only the grain (src/world/terrain-paint.ts). Again after
// the ground's kinds, their tints or the map change.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import sharp from 'sharp';
const r = spawnSync(process.execPath, ['assets-src/_wf/me/play.mjs', 'scripts/ground-colour.js', 'progress/up/ground-colour', '640', '360', 'http://localhost:5173/zona?quick&server=http://127.0.0.1:9'], { env: { ...process.env, PLAY_PRE: 'assets-src/_wf/me/still.js', PLAY_LOCK: '0', PLAY_PORT: '9411', PLAY_LIMIT: '200' }, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 260_000 });
const line = r.stdout.split('\n').find((l) => l.startsWith('{"kinds"'));
if (!line) throw new Error(r.stdout.slice(-900));
const { kinds, png } = JSON.parse(line);
console.log(kinds.join('\n'));
fs.mkdirSync('public/assets/ground', { recursive: true });
const out = await sharp(Buffer.from(png.split(',')[1], 'base64')).removeAlpha().webp({ quality: 88 }).toFile('public/assets/ground/colour.webp');
console.log(`colour.webp ${out.width}x${out.height}, ${(out.size / 1024).toFixed(0)} KB`);
