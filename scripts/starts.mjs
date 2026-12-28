// node scripts/starts.mjs <address>     whether the game at an address comes to its menu, in a hidden Chrome of its own (110 s at most: a card busy with the game itself is slow): 0 if it does
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find((p) => p && fs.existsSync(p));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zona-starts-')), port = 9371, url = process.argv[2], t = Date.now(), bad = [];
const chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--no-first-run', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const end = async (code, said) => {
  console.log(said + (bad.length ? `\n  ${[...new Set(bad)].slice(0, 6).join('\n  ')}` : ''));
  try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* gone already */ }
  await wait(400);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still let go of */ }
  process.exit(code);
};
let page, at = '';
setTimeout(() => void end(1, `not at its menu after 110 s: ${at}`), 110000);
for (let i = 0; i < 60 && !page; i++) { await wait(250); page = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null); }
const ws = new WebSocket(page.webSocketDebuggerUrl), asked = new Map(); let n = 0;
await new Promise((r) => (ws.onopen = r));
const ask = (method, params = {}) => new Promise((r) => { asked.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) return void (asked.get(m.id)?.(m.result), asked.delete(m.id));
  if (m.method === 'Runtime.exceptionThrown') bad.push(`ERROR ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300)}`);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(`${m.params.response.status} ${m.params.response.url}`);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') bad.push(`console: ${m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)}`);
};
await ask('Runtime.enable'); await ask('Network.enable'); await ask('Page.enable');
for (let i = 0; i < 20; i++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await wait(300); }
await ask('Page.navigate', { url });
for (;;) {
  await wait(300);
  const r = await ask('Runtime.evaluate', { expression: "(() => { const s = document.querySelector('.start-btn'); const on = document.querySelector('#loading:not(.done)'); return s && s.offsetParent && !on ? 'MENU' : (on?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 120); })()" });
  if (r?.result?.value && r.result.value !== at) { at = r.result.value; if (process.env.SAY) console.log(((Date.now() - t) / 1000).toFixed(1), at); }
  if (at === 'MENU') await end(bad.some((b) => b.startsWith('ERROR') || b.startsWith('404')) ? 1 : 0, `at its menu in ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
