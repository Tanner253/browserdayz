// Two takes of one cut laid one over the other behind a line that slides (film 32, src/trailer/shots32.ts):
//   node scripts/film-slide.mjs                 film both trees (the live version's copy served on 5174) and join them
//   node scripts/film-slide.mjs --join          join the takes there are
//   node scripts/film-slide.mjs --draft         half size, 30 fps
// The copy of the live version: `node scripts/lane.mjs add main-before` at main, its own page on 5174, this cut's files in it.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const has = (k) => process.argv.includes(`--${k}`), draft = has('draft'), OUT = 'tools/trailer/out', name = (k) => `${draft ? 'draft-' : ''}32-${k}`;
const BAR = 1.6, LEN = 2 * BAR, W = draft ? 960 : 1920, H = draft ? 540 : 1080, fps = draft ? 30 : 60;
if (!has('join')) for (const [k, url] of [['was', 'http://127.0.0.1:5174/tools/trailer.html?cut=32&was'], ['now', 'http://localhost:5173/tools/trailer.html?cut=32']]) {
  const r = spawnSync('node', ['scripts/film.mjs', '--cut', '32', '--still', '--port', '9421', '--out', name(k), '--url', url, ...(draft ? ['--draft'] : [])], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  fs.writeFileSync(`${OUT}/${name(k)}.log`, r.stdout); if (r.status) throw new Error(`the ${k} take failed: ${r.stdout.slice(-600)}`);
}
const log = fs.readFileSync(`${OUT}/${name('now')}.log`, 'utf8'), { end } = JSON.parse(log.match(/JOIN (\{.*?\]\})/)[1]);
// the line: a thin bone-white one with a grip, and a soft dark edge so that it reads on snow
const lw = Math.round(W * 0.06), c = lw / 2, r = W * 0.0165, line = path.join(OUT, 'slide-line.png');
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lw}" height="${H}"><defs><linearGradient id="g"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs><rect x="${c - W * 0.012}" width="${W * 0.024}" height="${H}" fill="url(#g)"/><rect x="${c - W * 0.0008}" width="${W * 0.0016}" height="${H}" fill="#f2ede2"/><circle cx="${c}" cy="${H / 2}" r="${r}" fill="#0c0d0b" fill-opacity=".72" stroke="#f2ede2" stroke-width="${W * 0.0016}"/><path d="M${c - r * 0.25} ${H / 2 - r * 0.38}l${-r * 0.36} ${r * 0.38}l${r * 0.36} ${r * 0.38}M${c + r * 0.25} ${H / 2 - r * 0.38}l${r * 0.36} ${r * 0.38}l${-r * 0.36} ${r * 0.38}" fill="none" stroke="#f2ede2" stroke-width="${W * 0.0016}" stroke-linecap="round" stroke-linejoin="round"/></svg>`)).png().toFile(line);
// where it stands: off to the right (all as it was), a stop past the middle to compare by, then off to the left
const s = (a, b) => `(st(1,clip((mod(t,${LEN})-${a})/${b - a},0,1));ld(1)*ld(1)*(3-2*ld(1)))`;
const u = `(1.04-0.50*${s(0.45, 1.15)}-0.10*${s(1.05, 2.1)}-0.50*${s(1.95, 2.55)})`, pos = `if(lt(t,${end}),${u},-0.06)*${W}`;
const g = [`color=black:s=${W}x${H}:r=${fps},format=gray[k]`, `color=white:s=${W * 2}x${H}:r=${fps},format=gray[w]`, `[k][w]overlay=x='${pos}':y=0:eval=frame:shortest=0,format=gbrp[m]`, `[0:v]format=gbrp[a]`, `[1:v]format=gbrp[b]`, `[a][b][m]maskedmerge[j]`, `[j][2:v]overlay=x='${pos}-${c}':y=0:eval=frame:shortest=0,format=yuv420p[v]`].join(';');
const out = has('draft') ? `${OUT}/draft-32.mp4` : 'marketing/zona-the-same-place.mp4';
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', `${OUT}/${name('was')}.mp4`, '-i', `${OUT}/${name('now')}.mp4`, '-loop', '1', '-r', String(fps), '-i', line, '-filter_complex', g, '-map', '[v]', '-map', '1:a?', '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '21' : '16', '-c:a', 'copy', '-movflags', '+faststart', '-shortest', out], { stdio: 'inherit' });
console.log(out, (fs.statSync(out).size / 1048576).toFixed(1), 'MB');
