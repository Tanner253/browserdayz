// node scripts/screens.mjs <out dir> [names|all] [more of every address]      AT=5188 the dev page's port
// The game's screens pictured, all in one browser, on the processor: a few seconds each, no graphics card and no world
// (tools/screens.html, src/dev/sandbox-screens.ts). Run it before and after a change to a screen;
// `node scripts/screens.mjs --pair <before dir> <after dir> <out.jpg> [names]` lays the two beside each other.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/** name: [address, width, height] */
const PC = [2560, 1440], PHONE = [844, 390];
export const SCREENS = {
  play: ['ui=play', ...PC], hurt: ['ui=play&hurt=1&bg=snow', ...PC], chat: ['ui=play&chat=1&map=0&bg=woods', ...PC], ride: ['ui=play&ride=1&party=1&map=0', ...PC], aim: ['ui=play&aim=1&map=0&offline=1', ...PC],
  menu: ['ui=menu&bg=woods', ...PC], pause: ['ui=pause', ...PC], queue: ['ui=queue&bg=snow', ...PC], howto: ['ui=howto', ...PC], menumap: ['ui=menumap&bg=woods', ...PC], updates: ['ui=updates&bg=snow', ...PC],
  controls: ['ui=set&page=controls', ...PC], audio: ['ui=set&page=audio', ...PC], video: ['ui=set&page=video&bg=snow', ...PC], gameset: ['ui=set&page=game', ...PC], account: ['ui=set&page=account', ...PC],
  loading: ['ui=loading', ...PC], dead: ['ui=dead', ...PC], map: ['ui=map', ...PC], fatal: ['ui=fatal', ...PC],
  inventory: ['ui=inventory&kit=heavy', ...PC], craft: ['ui=inventory&kit=heavy&craft=1&tab=craft&bench=2&doll=0', ...PC], rack: ['ui=inventory&kit=heavy&open=rack&bg=snow&doll=0', ...PC],
  wheel: ['ui=wheel&open=1', ...PC], keypad: ['ui=keypad&bg=snow', ...PC], shop: ['ui=shop', ...PC], store: ['ui=store', ...PC], guide: ['ui=guide', ...PC], emotes: ['ui=emotes', ...PC],
  mplay: ['ui=play&touch=1', ...PHONE], mmenu: ['ui=menu&touch=1&bg=woods', ...PHONE], mpause: ['ui=pause&touch=1', ...PHONE], minv: ['ui=inventory&kit=heavy&touch=1&doll=0', ...PHONE], mdead: ['ui=dead&touch=1', ...PHONE], mmap: ['ui=map&touch=1', ...PHONE], mset: ['ui=set&page=video&touch=1', ...PHONE], mload: ['ui=loading&touch=1', ...PHONE],
};
const args = process.argv.slice(2);
if (args[0] === '--pair') {
  const [, a, b, out, only] = args, names = (only ? only.split(',') : fs.readdirSync(b).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4))).filter((n) => fs.existsSync(`${a}/${n}.png`) && fs.existsSync(`${b}/${n}.png`));
  const W = 1280, rows = [];
  let y = 0;
  for (const n of names) {
    const [p, r] = await Promise.all([a, b].map((d) => sharp(`${d}/${n}.png`).resize(W).toBuffer({ resolveWithObject: true })));
    const word = (t) => Buffer.from(`<svg width="260" height="30"><rect width="260" height="30" fill="#000" fill-opacity=".7"/><text x="10" y="21" font-family="sans-serif" font-size="17" fill="#fff">${t}</text></svg>`);
    rows.push({ input: p.data, left: 0, top: y }, { input: r.data, left: W + 6, top: y }, { input: word(`${n}: before`), left: 0, top: y }, { input: word(`${n}: after`), left: W + 6, top: y });
    y += Math.max(p.info.height, r.info.height) + 6;
  }
  await sharp({ create: { width: W * 2 + 6, height: y, channels: 3, background: '#000' } }).composite(rows).jpeg({ quality: 84 }).toFile(out);
  console.log(out, names.join(' '));
  process.exit(0);
}
const [dir, which = 'all', more = ''] = args;
if (!dir) throw new Error('node scripts/screens.mjs <out dir> [names|all] [more of every address]');
const names = which === 'all' ? Object.keys(SCREENS) : which.split(','), at = process.env.AT ?? 5173;
fs.mkdirSync(dir, { recursive: true });
// (each screen in a frame of its own size, one after another in the one page; the picture is cut to the frame after)
const list = names.map((n) => [n, `/tools/screens.html?${SCREENS[n][0]}${more}`, SCREENS[n][1], SCREENS[n][2]]);
const js = `const list = ${JSON.stringify(list)}, out = [];
document.body.innerHTML = '';
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
for (const [n, url, w, h] of list) {
  const f = document.createElement('iframe'), t = performance.now();
  f.style.cssText = 'position:fixed;left:0;top:0;border:0;width:' + w + 'px;height:' + h + 'px';
  f.src = url;
  document.body.appendChild(f);
  while (!(f.contentWindow && f.contentWindow.staged) && performance.now() - t < 100000) await new Promise((r) => setTimeout(r, 60));
  await new Promise((r) => setTimeout(r, 250));
  await shot(n);
  const e = f.contentWindow.stageInfo?.error;
  out.push(n + ' ' + ((performance.now() - t) / 1000).toFixed(1) + ' s' + (f.contentWindow.staged ? '' : ' NOT DRAWN') + (e ? ' ERROR ' + e : ''));
  f.remove();
}
return out.join('\\n');`;
const file = path.join(dir, 'run.js');
fs.writeFileSync(file, js);
const root = process.env.ZONA ?? 'C:/Users/perci/source/repos/Zona', W = Math.max(...list.map((l) => l[2])), H = Math.max(...list.map((l) => l[3]));
const r = spawnSync('node', [`${root}/assets-src/_wf/me/play.mjs`, path.resolve(file), path.resolve(dir), W, H, `http://127.0.0.1:${at}/tools/screens/blank.html`], { cwd: root, encoding: 'utf8', env: { ...process.env, PLAY_NOWAIT: '1', PLAY_GL: 'swiftshader', PLAY_PORT: process.env.PORT ?? '9358', PLAY_LIMIT: process.env.LIMIT ?? '400' } });
console.log((r.stdout + r.stderr).split('\n').filter((l) => !/warning X|Program Info|GPU stall/.test(l)).join('\n'));
for (const [n, , w, h] of list) {
  const p = path.join(dir, `${n}.png`);
  if (!fs.existsSync(p) || (w === W && h === H)) continue;
  fs.writeFileSync(p, await sharp(p).extract({ left: 0, top: 0, width: w, height: h }).png().toBuffer());
}
