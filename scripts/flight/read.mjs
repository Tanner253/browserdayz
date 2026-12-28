// What a flight says (scripts/flight.mjs): the table by place, why each long frame was long, the ten causes that cost
// most, and the map with the hitches on it. Reads a run's folder alone, so an old run can be read again.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/** a frame over this many milliseconds is looked into, and over this many is a bad one */
const LONG = 25, BAD = 50;
/** the kinds a cause can be of, and the dot each has on the map */
export const KINDS = { shaders: ['Shaders made', '#ff4fd8'], textures: ['Textures sent', '#ffd23f'], shapes: ['Shapes sent', '#ff9130'], map: ['Map built', '#6ee04a'], models: ['Models and loot', '#35d0c0'], bodies: ['Bodies', '#ff6b5e'], physics: ['Physics', '#4aa3ff'], garbage: ['Garbage', '#c08bff'], card: ['Card drawing', '#ffffff'], page: ["The game's other work", '#c9b8a0'], waiting: ['Nothing of ours', '#8a8a8a'] };
export const KEY = Object.values(KINDS);

const q = (a, p) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------------------------------------------------------------- the profile, by cause

const GL = [
  ['shaders', /^(linkProgram|compileShader|shaderSource|attachShader|getProgramParameter|getShaderParameter|getUniformLocation|getActiveUniform|getActiveAttrib|getAttribLocation|getProgramInfoLog|getShaderInfoLog|WebGLProgram|WebGLShader|WebGLUniforms|acquireProgram|getProgramCacheKey|getProgram|getParameters)$/],
  ['textures', /^(tex(Sub)?Image[23]D|texStorage[23]D|compressedTex\w+|generateMipmap|uploadTexture|copyTextureToTexture|createImageBitmap)$/],
  ['shapes', /^(bufferData|bufferSubData|createBuffer|updateBuffer)$/],
];
const FILES = [
  [/core\/physics|sim\/kcc|game\/(player|vehicle|heli|garage)\b/, 'physics'],
  [/^world\/|worldgen/, 'map'],
  [/game\/(loot|models|weapons|guns|stash|airdrop)|sim\/(economy|items|loot)|core\/assets/, 'models'],
  [/avatar|survivor|infected|animal|dumm|horde|game\/look|wild/, 'bodies'],
];
/** which file each line of a built script came from, by the marks the build leaves in it */
export function regions(file) {
  const out = [];
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => { const m = /^\s*\/\/#region (.*)$/.exec(l); if (m) out.push([i, m[1].replace(/^src\//, '')]); });
  return out;
}
function profileOf(dir, name, marks, places) {
  const f = path.join(dir, `${name}.cpuprofile`);
  if (!fs.existsSync(f)) return null;
  const P = JSON.parse(fs.readFileSync(f, 'utf8')), by = new Map(P.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of P.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const where = (cf) => {
    const list = places[path.basename((cf.url || '').replace(/\?.*$/, ''))];
    if (!list) return '';
    let a = 0, b = list.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (list[m][0] <= cf.lineNumber) a = m; else b = m - 1; }
    return list[a]?.[0] <= cf.lineNumber ? list[a][1] : '';
  };
  const own = (file) => file && !/node_modules|^\\0|^vite/.test(file);
  const cause = new Map();
  /** kind and name of what a sample was at: by the first thing up its stack that says so, and the game's own function nearest above */
  const of = (id) => {
    if (cause.has(id)) return cause.get(id);
    const leaf = by.get(id).callFrame.functionName, stack = [];
    for (let k = id; k; k = up.get(k)) { const cf = by.get(k).callFrame; stack.push([cf.functionName || '(anonymous)', where(cf), cf.url]); }
    let c;
    if (leaf === '(idle)' || leaf === '(root)') c = null;
    else if (leaf === '(garbage collector)') c = 'garbage|garbage collected';
    else {
      const mine = stack.find(([, file]) => own(file)), said = mine ? `${mine[0]} (${mine[1]})` : leaf === '(program)' ? "the browser's own work on the page" : `${stack[0][0]} (a library)`;
      const gl = GL.find(([, re]) => stack.some(([fn]) => re.test(fn)));
      if (gl) c = `${gl[0]}|${said}`;
      else if (/wasm/.test(stack[0][0] + stack[0][2])) c = stack.some(([, file]) => FILES[0][0].test(file)) ? `physics|${said}` : `models|${said}`;
      else if (mine && /^core\/(renderer|tiny|perf|ao|post|early)/.test(mine[1])) c = stack.some(([fn]) => fn === 'WebGLShadowMap.render') ? "page|the sun's shadows told to the card" : stack.some(([fn]) => fn === 'WebGLRenderer.render') ? 'page|the picture told to the card' : `page|${said}`;
      else c = `${(mine && FILES.find(([re]) => re.test(mine[1]))?.[1]) ?? 'page'}|${said}`;
    }
    cause.set(id, c);
    return c;
  };
  const first = P.samples.findIndex((id) => { for (let k = id; k; k = up.get(k)) if (by.get(k).callFrame.functionName === 'flightMark') return true; return false; });
  if (first < 0) throw new Error(`${name}.cpuprofile has no mark in it: its time cannot be laid to the frames`);
  const at = new Float64Array(P.samples.length);
  let t = 0;
  for (let i = 0; i < at.length; i++) { t += (P.timeDeltas[i] ?? 0) / 1000; at[i] = t; }
  const off = marks[name] - at[first];
  return {
    /** milliseconds by cause between two moments of the page's clock */
    between(a, b) {
      let lo = 0, hi = at.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] + off < a) lo = m + 1; else hi = m; }
      const out = new Map();
      for (let i = lo; i < at.length && at[i] + off < b; i++) { const c = of(P.samples[i]); if (c) out.set(c, (out.get(c) ?? 0) + Math.min(b, (at[i + 1] ?? at[i]) + off) - (at[i] + off)); }
      return out;
    },
  };
}

// ---------------------------------------------------------------- frames

const REGION = (x) => (x < -2560 ? 'the open desert' : x < -2040 ? 'the canyon country' : x < -800 ? 'the open west' : 'the open valley');
export function frames(dir) {
  const D = JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8')), buf = fs.readFileSync(path.join(dir, 'frames.bin')), all = new Float64Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), C = D.cols.length, F = [];
  const inside = (x, z) => { let best = null, most = 1; for (const p of D.places) { const d = Math.hypot(p.x - x, p.z - z) / (p.r + 60); if (d < most) { most = d; best = p.name; } } return best ?? REGION(x); };
  for (let o = 0; o < all.length; o += C) { const r = Object.fromEntries(D.cols.map((c, k) => [c, all[o + k]])); if (r.leg >= 0) F.push(r); }
  // (the card's clocks and heat about each frame, from the log kept beside)
  let smi = [];
  try { smi = fs.readFileSync(path.join(dir, 'card.csv'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(',').map((v) => v.trim())).map(([t, clk, mem, , heat]) => ({ t: +new Date(t.replace(/\//g, '-').replace(' ', 'T')), clk: +clk, mem: +mem, heat: +heat })).filter((s) => s.t); } catch { /* none kept */ }
  const normal = q(smi.map((s) => s.mem), 0.5);
  let k = 0;
  F.forEach((r, i) => {
    const n = F[i + 1];
    r.name = D.legs[r.leg];
    r.dt = n && n.leg === r.leg ? n.stamp - r.stamp : 0;
    r.place = r.name === 'flight' ? inside(r.x, r.z) : r.name;
    const at = D.origin + r.stamp;
    while (k + 1 < smi.length && smi[k + 1].t <= at) k++;
    const s = smi[k];
    if (s) { r.clk = s.clk; r.slowed = s.mem < normal * 0.6; r.heat = s.heat; }
  });
  return { D, F };
}

/** each frame over LONG and what it lost: a sudden one by what it had over its neighbours, one of a slow stretch by which was the slower, card or page */
function why(D, F, dir) {
  const files = JSON.parse(fs.readFileSync(path.join(dir, 'files.json'), 'utf8')), prof = { flight: profileOf(dir, 'flight', D.marks, files), low: profileOf(dir, 'low', D.marks, files) }, out = [];
  F.forEach((r, i) => {
    if (r.dt <= LONG) return;
    const near = [];
    for (let k = Math.max(0, i - 24); k <= Math.min(F.length - 1, i + 24); k++) if (k !== i && F[k].leg === r.leg && F[k].dt) near.push(F[k]);
    const mid = q(near.map((f) => f.dt), 0.5), P = prof[r.name === 'flight' ? 'flight' : 'low'], h = { r, mid, sudden: r.dt > Math.max(1.4 * mid, mid + 6), causes: [] };
    if (h.sudden) {
      h.lost = r.dt - mid;
      const mine = P?.between(r.stamp, r.stamp + r.dt) ?? new Map(), calm = near.filter((f) => f.dt < 1.4 * mid && Math.abs(f.stamp - r.stamp) < 400).slice(0, 16), usual = new Map();
      for (const f of calm) for (const [c, ms] of P?.between(f.stamp, f.stamp + f.dt) ?? []) usual.set(c, (usual.get(c) ?? 0) + ms / calm.length);
      let over = [...mine].map(([c, ms]) => [c, ms - (usual.get(c) ?? 0)]).filter(([, ms]) => ms > 0.7);
      const all = sum(over.map(([, ms]) => ms));
      if (all > h.lost) over = over.map(([c, ms]) => [c, (ms * h.lost) / all]);
      let rest = h.lost - Math.min(all, h.lost);
      // (what the page's own work does not account for: the card, by its own clock for this frame or the one before; or neither)
      if (rest > 2) {
        const card = Math.max(r.card, F[i - 1]?.leg === r.leg ? F[i - 1].card : 0) - q(near.map((f) => f.card), 0.5), links = sum([0, 1, 2].map((b) => F[i - b]?.links ?? 0)), sent = sum([0, 1, 2].map((b) => (F[i - b]?.texB ?? 0) + (F[i - b]?.bufB ?? 0)));
        const part = Math.max(0, Math.min(rest, card));
        if (part > 2) { over.push([r.slowed ? 'card|the card had turned its own memory down (heat)' : 'card|the card took longer over the picture', part]); rest -= part; }
        if (rest > 2) over.push([links ? 'shaders|the browser making shaders, the page waiting' : sent > 2e6 ? 'textures|the browser sending pictures and shapes, the page waiting' : r.slowed ? 'card|the card had turned its own memory down (heat)' : 'waiting|neither the page nor the card at work: the browser or the PC', rest]);
      }
      h.causes = over.sort((a, b) => b[1] - a[1]);
    } else {
      // (its loss is what it is over a sixtieth of a second, shared among what the page was at if the page was the slower of the two)
      h.lost = r.dt - 1000 / 60;
      const mine = r.card < r.ms && P ? [...P.between(r.stamp, r.stamp + r.dt)].sort((a, b) => b[1] - a[1]) : [], all = sum(mine.map(([, ms]) => ms));
      h.causes = all ? mine.map(([c, ms]) => [c, (ms * h.lost) / all]) : [['card|the card slow all through', h.lost]];
    }
    out.push(h);
  });
  return out;
}

// ---------------------------------------------------------------- the words and the picture

const pad = (s, w) => String(s).padStart(w);
function table(title, F, H) {
  const names = [...new Set(F.map((r) => r.place))], lost = new Map(), sudden = new Map();
  for (const h of H) { lost.set(h.r.place, (lost.get(h.r.place) ?? 0) + h.lost); if (h.sudden) sudden.set(h.r.place, (sudden.get(h.r.place) ?? 0) + 1); }
  const line = (name, R) => {
    const dt = R.map((r) => r.dt).filter(Boolean), slow = dt.slice().sort((a, b) => b - a).slice(0, Math.max(1, Math.round(dt.length / 100)));
    const hits = name === 'ALL' ? sum([...sudden.values()]) : sudden.get(name) ?? 0, gone = name === 'ALL' ? sum([...lost.values()]) : lost.get(name) ?? 0;
    return `${name.padEnd(22)}${pad((sum(dt) / 1000).toFixed(0), 5)} s ${pad((1000 / q(dt, 0.5)).toFixed(0), 5)} ${pad((1000 / (sum(slow) / slow.length)).toFixed(0), 6)} ${pad(Math.max(...dt).toFixed(0), 7)} ${pad(dt.filter((x) => x > LONG).length, 7)} ${pad(dt.filter((x) => x > BAD).length, 6)} ${pad(hits, 8)} ${pad(gone.toFixed(0), 8)} ${pad(q(R.map((r) => r.ms), 0.5).toFixed(1), 7)} ${pad(q(R.map((r) => r.card).filter(Boolean), 0.5).toFixed(1), 7)} ${pad(q(R.map((r) => r.draws), 0.5), 7)} ${pad((q(R.map((r) => r.tris), 0.5) / 1e6).toFixed(1), 6)} ${pad(q(R.map((r) => r.clk ?? 0), 0.5), 6)}`;
  };
  const rows = names.map((n) => [n, F.filter((r) => r.place === n)]).filter(([, R]) => R.length > 20).sort((a, b) => (sudden.get(b[0]) ?? 0) - (sudden.get(a[0]) ?? 0));
  return [`${title}`, `${''.padEnd(22)}   time  fps   1%low   worst  >${LONG}ms  >${BAD}ms  hitches  lost ms    page    card   draws  Mtris   MHz`, ...rows.map(([n, R]) => line(n, R)), line('ALL', F)].join('\n');
}
/** a picture as a file, from bare dots */
function png(file, w, h, dots) {
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) dots.copy(rows, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const part = (kind, body) => { const b = Buffer.concat([Buffer.from(kind), body]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(body.length); b.copy(out, 4); out.writeUInt32BE(zlib.crc32(b) >>> 0, b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))]));
}
function picture(dir, H) {
  if (!fs.existsSync(path.join(dir, 'map.json'))) return;
  const { w, h } = JSON.parse(fs.readFileSync(path.join(dir, 'map.json'), 'utf8')), D = fs.readFileSync(path.join(dir, 'map.dots'));
  const dot = (cx, cy, r, [R, G, B], a) => { for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { if (x < 0 || y < 0 || x >= w || y >= h) continue; const k = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(x - cx, y - cy))) * a, o = (y * w + x) * 4; [R, G, B].forEach((v, c) => (D[o + c] = D[o + c] * (1 - k) + v * k)); } };
  for (const s of H.filter((s) => s.sudden).sort((a, b) => b.r.dt - a.r.dt)) {
    const kind = s.causes[0]?.[0].split('|')[0] ?? 'waiting', c = KINDS[kind][1], rgb = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), r = Math.min(16, 3 + s.r.dt / 14), x = (s.r.x + 3840) / 2, y = (s.r.z + 768) / 2;
    dot(x, y, r + 1.5, [0, 0, 0], 0.7);
    dot(x, y, r, rgb, 0.95);
  }
  png(path.join(dir, 'map.png'), w, h, D);
}

export function read(dir) {
  const { D, F } = frames(dir), H = why(D, F, dir), out = [];
  const g = D.gfx;
  out.push(`${D.look}: ${D.size.join('x')}, ${g.scale * 100}% of the dots, smoothing ${g.msaa}, corners ${g.ao}, shadows ${g.shadows}, plants ${g.foliage}. ${D.when}, ${D.commit}`);
  out.push(D.pc ? `The PC: ${D.pc.whole}% busy, ${D.pc.own}% of it this game's, ${D.pc.others}% other programs'${D.pc.others > 8 ? ' (NOT QUIET: not a fair read)' : ''}. ${!D.asked ? '' : D.asked.length ? `Begun though ${D.asked.join('; ')}.` : 'It was quiet when it began.'}` : '');
  const heat = F.map((r) => r.heat).filter(Boolean);
  if (heat.length) out.push(`The card: ${q(heat, 0.5)} C in the middle, ${Math.max(...heat)} at most; clock ${q(F.map((r) => r.clk ?? 0), 0.1)} to ${q(F.map((r) => r.clk ?? 0), 0.9)} MHz; its memory turned down for ${((100 * F.filter((r) => r.slowed).length) / F.length).toFixed(1)}% of the frames.`);
  out.push('', table('OVER THE MAP, by helicopter', F.filter((r) => r.name === 'flight'), H.filter((h) => h.r.name === 'flight')));
  if (F.some((r) => r.name !== 'flight')) out.push('', table('THROUGH THE PLACES, along the road and once round', F.filter((r) => r.name !== 'flight'), H.filter((h) => h.r.name !== 'flight')));
  // the causes
  const cost = new Map();
  for (const h of H) for (const [c, ms] of h.causes) { const e = cost.get(c) ?? { ms: 0, slow: 0, n: 0, at: new Map(), worst: 0 }; e.ms += ms; if (!h.sudden) e.slow += ms; e.n++; e.worst = Math.max(e.worst, ms); e.at.set(h.r.place, (e.at.get(h.r.place) ?? 0) + ms); cost.set(c, e); }
  const total = sum([...cost.values()].map((e) => e.ms));
  out.push('', `WHAT COST MOST, of ${(total / 1000).toFixed(1)} s lost in ${H.length} frames over ${LONG} ms (${H.filter((h) => h.sudden).length} of them sudden: well over the frames about them)`);
  [...cost].sort((a, b) => b[1].ms - a[1].ms).slice(0, 10).forEach(([c, e], i) => { const [kind, name] = c.split('|'); out.push(`${pad(i + 1, 2)}. ${pad(e.ms.toFixed(0), 6)} ms  ${KINDS[kind][0]}: ${name}. ${e.n} frames, ${e.worst.toFixed(0)} ms at worst, ${Math.round((100 * e.slow) / e.ms)}% of it in slow stretches; most in ${[...e.at].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p).join(', ')}`); });
  const kinds = new Map(); for (const [c, e] of cost) kinds.set(c.split('|')[0], (kinds.get(c.split('|')[0]) ?? 0) + e.ms);
  out.push('by kind: ' + [...kinds].sort((a, b) => b[1] - a[1]).map(([k, ms]) => `${KINDS[k][0].toLowerCase()} ${ms.toFixed(0)} ms`).join(', '));
  if (D.made.length) out.push('', `Shaders made on the way: ${D.made.length}`, ...D.made.slice(0, 30).map(([t, n, on]) => { const r = F.find((f) => f.stamp >= t); return `  ${r?.place ?? '?'}: ${n} (${on || 'nothing now drawn'})`; }));
  if (D.errors.length) out.push('', 'Errors on the page: ' + D.errors.slice(0, 6).join(' | '));
  fs.writeFileSync(path.join(dir, 'report.txt'), out.join('\n') + '\n');
  // every long frame, longest first
  const big = (r) => D.big.filter(([t]) => t >= r.at - 1 && t <= r.at + r.ms).slice(0, 3).map(([, n, b, ms]) => `${n} ${(b / 1e6).toFixed(1)} MB ${ms} ms`).join(', ');
  fs.writeFileSync(path.join(dir, 'long-frames.txt'), H.slice().sort((a, b) => b.r.dt - a.r.dt).map((h) => `${pad(h.r.dt.toFixed(0), 4)} ms (about it ${h.mid.toFixed(0)}) ${h.sudden ? 'sudden' : 'slow stretch'}  ${h.r.place} ${h.r.x.toFixed(0)},${h.r.z.toFixed(0)} ${h.r.name === 'flight' ? 'in the air' : 'on the road'}  page ${h.r.ms.toFixed(0)} card ${h.r.card.toFixed(0)}  sent ${((h.r.texB + h.r.bufB) / 1e6).toFixed(1)} MB  shaders ${h.r.links}\n${h.causes.slice(0, 5).map(([c, ms]) => `        ${ms.toFixed(1)} ms ${KINDS[c.split('|')[0]][0]}: ${c.split('|')[1]}`).join('\n')}${big(h.r) ? `\n        sent: ${big(h.r)}` : ''}`).join('\n') + '\n');
  picture(dir, H);
  return out.join('\n');
}

/** two runs of the same flight, place by place */
export function compare(a, b) {
  const of = (dir) => { const { F } = frames(dir), m = new Map(); for (const r of F) { const k = (r.name === 'flight' ? 'over ' : '') + r.place; if (!m.has(k)) m.set(k, []); if (r.dt) m.get(k).push(r.dt); } m.set('ALL', F.map((r) => r.dt).filter(Boolean)); return m; }, A = of(a), B = of(b);
  const say = (d) => { const s = d.slice().sort((x, y) => y - x).slice(0, Math.max(1, Math.round(d.length / 100))); return [1000 / q(d, 0.5), 1000 / (sum(s) / s.length), Math.max(...d), d.filter((x) => x > LONG).length, d.filter((x) => x > BAD).length].map((v) => pad(v.toFixed(0), 5)).join(' '); };
  return [`${''.padEnd(28)}before: fps 1%low worst >${LONG} >${BAD}   after`, ...[...A].filter(([k, d]) => B.has(k) && d.length > 20).map(([k, d]) => `${k.padEnd(28)}${say(d)}   |${say(B.get(k))}`)].join('\n');
}
