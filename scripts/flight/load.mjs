// The start of the built game (scripts/flight.mjs load): a stranger's first visit and the next one, from the address to
// standing in the world, by stage. The second is in a Chrome opened again on the first one's files, as a day later.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openChrome, serve, sleep, watch } from './chrome.mjs';

const LINE = { mbit: 50, latency: 30 };
/** the stages as a player has them, each till its mark */
const STAGES = [['the page and its code', /^stage: renderer/], ['the land', /^stage: buildings/], ['houses, woods and grass', /^stage: game/], ['the game, till its menu', /^menu$/], ['Deploy pressed, till let in', /^the way in is open/], ['let in, till in the world', /^standing$/]];

const page = `(() => {
  const F = window.__starts = { long: [] }; let last = performance.now();
  const f = () => { const t = performance.now(); if (t - last > 50) F.long.push([last, t - last]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) (F.tasks ??= []).push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  // (what the way in said, and when: let in, somebody who has looked away is asked for one more click, with the world already round them)
  let was = ''; F.said = [];
  setInterval(() => { const s = document.querySelector('.hud-start'), b = s?.querySelector('.start-btn'); if (!b) return; const now = !b.offsetParent ? 'in the world' : (s.classList.contains('paused') && !s.classList.contains('busy') ? 'in, one more click: ' : '') + b.textContent.trim().slice(0, 60); if (now !== was) F.said.push([performance.now(), (was = now)]); }, 50);
})();`;

async function visit(profile, srv, w, h, name, out) {
  const chrome = await openChrome({ w, h, profile, port: 9378 });
  srv.sent.length = srv.files.length = 0;
  try {
    await chrome.before(page);
    const stop = watch(path.join(out, `${name}-card.csv`), chrome);
    await chrome.ask('Page.navigate', { url: `http://127.0.0.1:${srv.port}/zona?server=http://127.0.0.1:9` });
    const till = async (test, secs) => { for (let i = 0; i < secs * 20; i++) { if (await chrome.run(test).catch(() => false)) return true; await sleep(50); } return false; };
    // (pressed as a person could: when the loading screen has gone from over the button)
    if (!(await till(`!!document.querySelector('#loading.done') && !!document.querySelector('.start-btn')?.offsetParent`, 180))) throw new Error('it did not come to its menu');
    await chrome.run(`performance.mark('menu')`);
    // (where the button is by now: let in, the menu is another and its button elsewhere)
    const press = async () => { const at = await chrome.run(`(() => { const b = document.querySelector('.start-btn')?.getBoundingClientRect(); return b?.width ? [b.x + b.width / 2, b.y + b.height / 2] : null; })()`); if (at) for (const type of ['mousePressed', 'mouseReleased']) await chrome.ask('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); };
    await press();
    if (!(await till(`performance.getEntriesByType('mark').some((m) => m.name === 'the way in is open')`, 120))) throw new Error('it was not let in');
    const up = await till(`__starts.said.some(([, s]) => /^in/.test(s))`, 90);
    await press();
    if (up) await sleep(15000);
    const r = await chrome.run(`({ origin: performance.timeOrigin, heap: Math.round(performance.memory.usedJSHeapSize / 1e6), marks: performance.getEntriesByType('mark').map((m) => [m.startTime, m.name.slice(0, 90)]), long: __starts.long, tasks: __starts.tasks ?? [], said: __starts.said })`);
    const shot = await chrome.ask('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(shot.data, 'base64'));
    if (!up) throw new Error(`let in, but never in the world: see ${name}.png`);
    r.marks.push([r.said.find(([, s]) => /^in/.test(s))[0], 'standing']);
    return { ...r, pc: stop(), sent: srv.sent.slice(), files: srv.files.slice(), errors: chrome.errors };
  } finally { await chrome.close(); }
}

export async function starts(dir, out, w, h) {
  fs.mkdirSync(out, { recursive: true });
  // (one server for both: at another port it is another site to a browser, which has nothing of it kept)
  const srv = await serve(dir, LINE), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zona-flight-kept-')), said = [`THE START, built game, ${w}x${h}, a line of ${LINE.mbit} Mbit and ${LINE.latency} ms, the settings a new computer gets`];
  try {
    for (const name of ['first visit', 'second visit']) {
      const v = await visit(profile, srv, w, h, name.replace(' ', '-'), out), when = (re) => v.marks.find(([, n]) => re.test(n))?.[0];
      fs.writeFileSync(path.join(out, `${name.replace(' ', '-')}.json`), JSON.stringify(v));
      const end = when(/^standing$/), rel = (t) => t - v.origin, mb = (a, b) => v.sent.filter(([t]) => rel(t) >= a && rel(t) < b).reduce((s, [, n]) => s + n, 0) / 1e6;
      said.push('', `${name}: let in after ${(when(/^the way in is open/) / 1000).toFixed(1)} s, in the world after ${(end / 1000).toFixed(1)} s; ${mb(0, end).toFixed(1)} MB in ${v.files.filter((f) => rel(f.at) < end).length} files (${mb(0, 1e9).toFixed(1)} MB fifteen seconds later). Memory ${v.heap} MB. Other programs had ${v.pc.others}% of the processor.`);
      said.push(`${''.padEnd(36)}   from     took      MB  files  page held over 50 ms   longest`);
      let from = 0;
      for (const [what, re] of [...STAGES, ['the fifteen seconds after', null]]) {
        const to = re ? when(re) : end + 15000;
        if (to === undefined || to < from) { said.push(`${what.padEnd(36)}   (not marked)`); continue; }
        const held = v.tasks.map(([a, d]) => [a, Math.min(a + d, to) - Math.max(a, from)]).filter(([, d]) => d > 0), gap = v.long.filter(([a, d]) => a >= from && a < to);
        said.push(`${what.padEnd(36)} ${(from / 1000).toFixed(1).padStart(6)} ${((to - from) / 1000).toFixed(1).padStart(7)} s ${mb(from, to).toFixed(1).padStart(7)} ${String(v.files.filter((f) => rel(f.at) >= from && rel(f.at) < to).length).padStart(6)} ${(held.reduce((s, [, d]) => s + d, 0) / 1000).toFixed(1).padStart(12)} s ${Math.max(0, ...held.map(([, d]) => d), ...gap.map(([, d]) => d)).toFixed(0).padStart(14)} ms`);
        from = to;
      }
      said.push('the button: ' + v.said.map(([t, s]) => `${(t / 1000).toFixed(1)} ${s}`).join(' | '));
      if (v.errors.length) said.push('errors: ' + v.errors.slice(0, 4).join(' | '));
    }
  } finally { srv.close(); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still let go of */ } }
  said.push('', "Played alone: 'let in, till in the world' has the page ask for a server that is not there and set out the whole map's loot itself; a player on the server waits for neither.");
  fs.writeFileSync(path.join(out, 'start.txt'), said.join('\n') + '\n');
  return said.join('\n');
}
