// The hidden Chrome, the server and the watch on the rest of the PC for scripts/flight.mjs.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXE = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const ps = (cmd) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', cmd], { windowsHide: true, maxBuffer: 1 << 26 }).toString().trim(); } catch { return ''; } };

// ---------------------------------------------------------------- the built game given out

const ZIP = new Set(['.js', '.css', '.html', '.json', '.glb', '.bin', '.wasm', '.svg', '.hdr']);
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };

/**
 * A build as the site gives it out: zipped, with the site's own rules on what a browser may keep (vercel.json).
 * `mbit` and `latency` are held to here, by one line that every file shares: Chrome's own limit is on the page alone,
 * and the files sent for by its workers went round it and round its count of megabytes.
 * `open`: the game handed to the page as __flight. A player's build keeps it out of reach on purpose (src/net/bait.ts);
 * the line is added to what this server gives out, never to a file.
 */
export function serve(dir, { mbit = 0, latency = 0, open = false } = {}) {
  const kept = new Map(), sent = [], files = [];
  let line = 0;
  const give = async (r, body) => {
    if (!mbit) { sent.push([Date.now(), body.length]); return void r.end(body); }
    await sleep(latency);
    for (let i = 0; i < body.length && !r.destroyed; i += 16384) {
      const part = body.subarray(i, i + 16384), now = performance.now();
      // (a clock's turn is fifteen milliseconds here: up to fifty the line stood still are made good, or it would be slower than it says)
      line = Math.max(line, now - 50) + (part.length * 8) / (mbit * 1000);
      if (line - now > 1) await sleep(line - now);
      sent.push([Date.now(), part.length]);
      r.write(part);
    }
    r.end();
  };
  const server = http.createServer((q, r) => {
    const rel = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    let f = path.join(dir, rel);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(f + '.html') ? f + '.html' : /\.\w+$|^\/api/.test(rel) ? '' : path.join(dir, 'index.html');
    if (!f) return void r.writeHead(404).end();
    const ext = path.extname(f), key = f + fs.statSync(f).mtimeMs, etag = `"${fs.statSync(f).mtimeMs.toString(36)}-${fs.statSync(f).size}"`;
    const h = { 'content-type': MIME[ext] ?? 'application/octet-stream', etag, 'cache-control': rel.startsWith('/assets/') && ext !== '.json' ? 'public, max-age=31536000, immutable' : rel.startsWith('/assets/') ? 'no-cache' : 'public, max-age=0, must-revalidate' };
    if (q.headers['if-none-match'] === etag) return void r.writeHead(304, h).end();
    let body = kept.get(key);
    if (!body) {
      body = fs.readFileSync(f);
      if (open && ext === '.js' && /game\.wild\.rocks = /.test(body)) {
        const t = body.toString().split('game.wild.rocks = ');
        if (t.length !== 2) throw new Error('the line the game is handed over at is not there once: scripts/flight/chrome.mjs, serve');
        body = Buffer.from(t.join('globalThis.__flight = game;\tgame.wild.rocks = '));
      }
      if (ZIP.has(ext)) body = zlib.gzipSync(body, { level: 6 });
      kept.set(key, body);
    }
    if (ZIP.has(ext)) h['content-encoding'] = 'gzip';
    h['content-length'] = body.length;
    r.writeHead(200, h);
    files.push({ at: Date.now(), url: rel, bytes: body.length });
    void give(r, body);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ port: server.address().port, sent, files, close: () => (server.closeAllConnections(), server.close()) })));
}

// ---------------------------------------------------------------- Chrome

const HIDDEN = `@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | ? { $_.CommandLine -match '--headless' -and $_.CommandLine -notmatch '--type=' }).Count`;
const hidden = () => +ps(HIDDEN) || 0;

/** a hidden Chrome of its own, spoken to by ask(method, params); `profile` kept by whoever gave it */
export async function openChrome({ w, h, profile, port = 9377 }) {
  // (three at most on this PC, everybody's together: the owner's rule)
  for (let k = 0; hidden() >= 3; k++) { if (k % 10 === 0) console.log('waiting: three hidden browsers are open already'); await sleep(3000); }
  const mine = profile ?? fs.mkdtempSync(path.join(os.tmpdir(), 'zona-flight-'));
  const chrome = spawn(EXE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mine}`, '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--hide-scrollbars', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-precise-memory-info', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let shut = false;
  const stop = () => { if (!shut) { shut = true; try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* gone */ } } };
  process.on('exit', stop);
  let page = null;
  for (let i = 0; i < 80 && !page; i++) { await sleep(250); page = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null); }
  if (!page) { stop(); throw new Error('Chrome did not start'); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), asked = new Map(), errors = [];
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const ask = (method, params = {}) => new Promise((yes, no) => { asked.set(++n, [yes, no]); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const [yes, no] = asked.get(m.id) ?? []; asked.delete(m.id); if (m.error) no?.(new Error(m.error.message)); else yes?.(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0].slice(0, 200));
  };
  ws.onclose = () => { for (const [, no] of asked.values()) no(new Error('Chrome is gone')); asked.clear(); };
  const run = async (expression, gesture = false) => {
    const r = await ask('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: gesture });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await ask('Page.enable'); await ask('Runtime.enable');
  await ask('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  // (the page as one at the front: at the back the menu goes at 30 a second)
  await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
  await ask('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(new URL('./before.js', import.meta.url), 'utf8') });
  return {
    pid: chrome.pid, ask, run, errors, before: (source) => ask('Page.addScriptToEvaluateOnNewDocument', { source }),
    /** seconds of one core its programs have had */
    spent: () => +ps(`$all=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"; $t=0; $all | ? { $_.ProcessId -eq ${chrome.pid} -or $_.ParentProcessId -eq ${chrome.pid} } | % { $t += ($_.KernelModeTime + $_.UserModeTime) / 1e7 }; [Math]::Round($t,1)`) || 0,
    // (asked to go, and killed only if it does not: what it keeps for the next visit is written as it goes)
    close: async () => { ask('Browser.close').catch(() => {}); for (let i = 0; i < 40 && chrome.exitCode === null; i++) await sleep(250); stop(); await sleep(600); if (!profile) try { fs.rmSync(mine, { recursive: true, force: true }); } catch { /* still let go of */ } },
  };
}

// ---------------------------------------------------------------- the rest of the PC

const cores = () => os.cpus().reduce((a, c) => { const t = c.times; return [a[0] + t.user + t.sys + t.irq, a[1] + t.idle]; }, [0, 0]);
const share = (a, b) => (100 * (b[0] - a[0])) / Math.max(1, b[0] - a[0] + b[1] - a[1]);

/** what is wrong with this moment for measuring, in words: nothing if the PC is quiet */
async function busy() {
  const why = [], a = cores();
  const top = ps(`$a=@{}; Get-Process | % { $a[$_.Id]=$_.CPU }; Start-Sleep 4; Get-Process | % { [pscustomobject]@{ n=$_.ProcessName; c=($_.CPU - $a[$_.Id]) / 4 } } | sort c -desc | select -first 4 | % { "$($_.n) $([Math]::Round($_.c * 100 / ${os.cpus().length},1))%" }`).replace(/\s*\r?\n/g, ', ');
  const cpu = share(a, cores());
  if (cpu > 10) why.push(`the processor is ${cpu.toFixed(0)}% busy (${top})`);
  const gpu = +execFileSync('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'], { windowsHide: true }).toString();
  if (gpu > 15) why.push(`the graphics card is ${gpu}% busy`);
  const n = hidden();
  if (n) why.push(`${n} hidden browser${n > 1 ? 's are' : ' is'} open`);
  const players = await fetch('http://localhost:8080/healthz', { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((j) => j.players, () => 0);
  if (players) why.push('somebody is in the game on 8080');
  return why;
}
/** waits until the PC has been quiet three times running, `mins` minutes at most; @returns what is still in the way */
export async function quiet(mins) {
  const end = Date.now() + mins * 60000;
  for (let ok = 0, told = ''; ; ) {
    const why = await busy();
    ok = why.length ? 0 : ok + 1;
    if (ok >= 3) return [];
    if (Date.now() > end && why.length) return why;
    if (why.length && why.join() !== told) console.log('waiting for a quiet PC: ' + (told = why.join('; ')));
  }
}

/** the PC while it is measured: the processor by the second, the card's clocks, heat and reasons twice a second into `csv` */
export function watch(csv, chrome) {
  const out = fs.openSync(csv, 'w'), smi = spawn('nvidia-smi', ['--query-gpu=timestamp,clocks.gr,clocks.mem,power.draw,temperature.gpu,utilization.gpu', '--format=csv,noheader,nounits', '-lms', '500'], { stdio: ['ignore', out, 'ignore'], windowsHide: true });
  process.on('exit', () => smi.kill());
  const from = cores(), t0 = Date.now(), had = chrome.spent(), all = [];
  let last = from;
  const every = setInterval(() => { const now = cores(); all.push(+share(last, now).toFixed(0)); last = now; }, 1000);
  return () => {
    clearInterval(every);
    smi.kill();
    const whole = share(from, cores()), own = (100 * (chrome.spent() - had)) / ((Date.now() - t0) / 1000) / os.cpus().length;
    return { whole: +whole.toFixed(1), own: +own.toFixed(1), others: +Math.max(0, whole - own).toFixed(1), seconds: all };
  };
}
