// What the page is busy with from its first line to its menu's button, function by function: `node scripts/flight/start-profile.mjs [dist-fly]`
// (an unminified build: `vite build --outDir dist-fly --minify false`). scripts/flight.mjs says how long the start takes; this says why.
import fs from 'node:fs';
import { openChrome, serve } from './chrome.mjs';
const dir = process.argv[2] ?? 'dist-fly', srv = await serve(dir, {}), chrome = await openChrome({ w: 1920, h: 1080, port: 9378 }), stop = setTimeout(() => { console.log('given up'); chrome.close?.(); process.exit(1); }, 170000);
try {
  await chrome.ask('Profiler.enable'); await chrome.ask('Profiler.setSamplingInterval', { interval: 1000 }); await chrome.ask('Page.enable');
  for (const round of ['cold', 'warm']) {
    await chrome.ask('Page.navigate', { url: 'about:blank' }); await chrome.ask('Profiler.start'); const t0 = Date.now();
    await chrome.ask('Page.navigate', { url: `http://127.0.0.1:${srv.port}/zona?server=http://127.0.0.1:9` });
    while (!(await chrome.run(`(() => { const b = document.querySelector('.start-btn')?.getBoundingClientRect(); return !!b?.width; })()`).catch(() => false))) await new Promise((r) => setTimeout(r, 100));
    const took = (Date.now() - t0) / 1e3, { profile: P } = await chrome.ask('Profiler.stop'); fs.mkdirSync('progress/flight', { recursive: true }); fs.writeFileSync(`progress/flight/start-${round}.cpuprofile`, JSON.stringify(P));
    const by = new Map(P.nodes.map((n) => [n.id, { ...n, self: 0, all: 0 }])); P.samples.forEach((id, i) => (by.get(id).self += (P.timeDeltas[i] ?? 0) / 1e3));
    const sum = (n) => (n.all = n.self + (n.children ?? []).reduce((t, c) => t + sum(by.get(c)), 0)); sum(by.get(P.nodes[0].id));
    const name = (n) => `${n.callFrame.functionName || '(no name)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`, self = new Map(), all = new Map();
    const walk = (n, over) => { const k = name(n); self.set(k, (self.get(k) ?? 0) + n.self); if (!over.has(k)) all.set(k, (all.get(k) ?? 0) + n.all); const o = new Set(over).add(k); for (const c of n.children ?? []) walk(by.get(c), o); }; walk(by.get(P.nodes[0].id), new Set());
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
    console.log(`\n${round}: the button after ${took.toFixed(1)} s, the page busy ${([...self].filter(([k]) => !/^\((idle|program|root)\)/.test(k)).reduce((t, [, v]) => t + v, 0) / 1e3).toFixed(1)} s of it\nITS OWN WORK\n${top(self, 34)}\nWITH ALL IT CALLS\n${top(all, 60)}`);
  }
} finally { clearTimeout(stop); await chrome.close?.(); srv.close(); }
process.exit(0);
