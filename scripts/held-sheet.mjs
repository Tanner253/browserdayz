// One picture for each thing in the hands, first person above and everybody else's view below, the same moments every
// time (src/dev/held-sheet.ts): node scripts/held-sheet.mjs ak,m9,shovel,bandage:bandage,flask:drink [out dir]
// `ak:moves` draws a gun's movements in one's own hands instead, a row to each (W=240 H=150 is enough).
// It needs the dev page up (AT, its port, 5173) and draws on the processor (GL=card: on the card, waiting its turn).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';

const [things, out = 'progress/sheets'] = process.argv.slice(2);
if (!things) throw new Error('which things?');
const MAIN = process.env.ZONA_MAIN ?? '.', W = +(process.env.W ?? 400), H = +(process.env.H ?? 250), dir = resolve(out);
const play = resolve(MAIN, 'assets-src/_wf/me/play.mjs');
if (!existsSync(play)) throw new Error('assets-src is not here: set ZONA_MAIN to the copy that has it');
mkdirSync(dir, { recursive: true });
const page = join(tmpdir(), `held-sheet-${process.pid}.js`);
writeFileSync(page, `
for (let i = 0; i < 900 && !window.B; i++) await new Promise((r) => setTimeout(r, 100));
if (!window.B) return 'the bench did not come up';
const { sheet } = await import('/src/dev/held-sheet.ts'), out = [];
for (const what of ${JSON.stringify(things.split(','))}) {
  const t = performance.now(), id = what.split(':')[0] + (what.endsWith(':moves') ? '-moves' : '');
  try { await window.__save(JSON.stringify({ name: id + '.jpg', b64: await sheet(what, ${W}, ${H}) })); out.push(id + ' ' + ((performance.now() - t) / 1000).toFixed(0) + 's'); }
  catch (e) { out.push(id + ' FAILED ' + e.message); }
}
return out.join(', ');
`);
const card = process.env.GL === 'card';
const r = spawnSync('node', [play, page, dir, String(W * 2), String(H * 2), `http://127.0.0.1:${process.env.AT ?? 5173}/tools/gunbench.html`], {
  cwd: resolve(MAIN), encoding: 'utf8', timeout: +(process.env.LIMIT ?? 110) * 1000,
  env: { ...process.env, PLAY_NOWAIT: '1', PLAY_PORT: process.env.PORT ?? '9364', PLAY_PRE: resolve(MAIN, 'assets-src/_wf/me/still.js'), ...(card ? { PLAY_SLOTS: '2' } : { PLAY_GL: 'swiftshader' }), PLAY_LIMIT: String(+(process.env.LIMIT ?? 110) - 5) },
});
const lines = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => l && !/warning X|Program Info/.test(l));
console.log(lines.filter((l) => /\d+s|FAILED|rror|given up|did not/.test(l)).slice(-8).join('\n').slice(0, 1500));
