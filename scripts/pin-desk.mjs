// Where pinned notes are kept (page/pins.js makes them): <dir>/7.json, what is wrong and exactly where, and <dir>/7.jpg, the picture.
//   pinDesk(dir, also)      for a dev server: (request, response) => true when it was a pin. Never in a server that players reach.
//                           `also`: your own live site's address, where its admins may pin too (it asks the browser's leave to reach this computer)
//   pinCommand(dir, words)  the command: the open ones listed, `done 7 what was done`. Answers false for a word it does not know.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = (origin) => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin ?? ''), MOST = 12e6;
const commit = () => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).toString().trim(); } catch { return 'not in git'; } };

export const pinDesk = (dir, also = []) => (q, s) => {
  const ours = (origin) => here(origin) || also.includes(origin);
  const u = new URL(q.url, 'http://x'); if (u.pathname !== '/pin') return false;
  const say = (code, what) => { s.writeHead(code, { 'content-type': 'application/json', ...(ours(q.headers.origin) ? { 'access-control-allow-origin': q.headers.origin, 'access-control-allow-methods': 'POST' } : {}) }); s.end(JSON.stringify(what)); };
  // (only a page of this computer's own, or a site named above: any other site open in the browser could post here too)
  if (!ours(q.headers.origin)) { say(403, { no: 'not from this computer' }); return true; }
  if (q.method !== 'POST') { say(q.method === 'OPTIONS' ? 200 : 405, {}); return true; }
  const got = []; let size = 0; q.on('data', (d) => { size += d.length; if (size > MOST) q.destroy(); else got.push(d); });
  q.on('end', () => {
    const body = Buffer.concat(got), n = u.searchParams.get('n');
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (n !== null) { if (!/^\d{1,6}$/.test(n) || !fs.existsSync(path.join(dir, `${n}.json`)) || body[0] !== 0xff || body[1] !== 0xd8) return say(400, { no: 'no such pin, or not a picture' }); fs.writeFileSync(path.join(dir, `${n}.jpg`), body, { flag: 'wx' }); return say(200, { n: +n }); }
      const pin = JSON.parse(body.toString('utf8')), code = commit(); let i = Math.max(0, ...fs.readdirSync(dir).map((f) => parseInt(f, 10) || 0));
      // (two at the same moment never take one number)
      for (;;) { i++; try { fs.writeFileSync(path.join(dir, `${i}.json`), JSON.stringify({ n: i, ...pin, commit: code }, null, 1), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
      say(200, { n: i, commit: code });
    } catch (e) { say(400, { no: String(e.message ?? e) }); }
  });
  return true;
};

export const readPins = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).sort((a, b) => a.n - b.n);
export const pinOf = (dir, n) => { const p = readPins(dir).find((x) => x.n === +n); if (!p) { console.log(`no pin ${n}`); process.exit(1); } return p; };

export function pinCommand(dir, [word, n, ...how]) {
  if (word === 'done') { const p = pinOf(dir, n); p.done = { when: new Date().toISOString(), how: how.join(' ') }; fs.writeFileSync(path.join(dir, `${p.n}.json`), JSON.stringify(p, null, 1)); console.log(`pin ${p.n} is done`); return true; }
  if (word && word !== 'all') return false;
  const all = readPins(dir), show = word ? all : all.filter((p) => !p.done), rel = path.relative(process.cwd(), dir).replaceAll('\\', '/') || '.';
  for (const p of show) {
    const v = p.view; console.log(`${p.n}  ${p.note || '(no words: see the picture)'}${p.done ? `\n   DONE ${p.done.how}` : ''}`);
    console.log(`   at ${[v.x, v.y, v.z].map((k) => k.toFixed(1)).join(', ')}   ${Object.entries(p.about ?? {}).map(([k, t]) => `${k}: ${t}`).join('   ')}\n   ${fs.existsSync(path.join(dir, `${p.n}.jpg`)) ? `${rel}/${p.n}.jpg` : 'no picture'}   code ${p.commit}\n   ${p.url}`);
  }
  console.log(show.length ? `\n${show.length} ${word ? 'in all' : 'open'}. Mend one, then: look <number> (the same view as it is now), done <number> <what was done>` : 'No open pins.'); return true;
}
