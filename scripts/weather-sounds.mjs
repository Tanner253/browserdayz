// The rain and the thunder (src/core/weather-sound.ts), from the recordings in assets-src/sounds/weather/ (made with
// Seed Audio 1.5 to Astra's brief, 2026-12-28) to the files the game fetches: public/assets/sounds/weather/*.mp3.
//
//   node scripts/weather-sounds.mjs          all of them
//   node scripts/weather-sounds.mjs rain_shelter  only those named
//   node scripts/weather-sounds.mjs --check  measures what is there, and changes nothing
//
// A loop's ends are laid over each other, so that it goes round without a seam, and a quarter of a second more of it than
// goes round is written: an MP3 has some silence of its own at both ends, and the game loops inside that.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(process.env.ASSETS_SRC ?? path.join(ROOT, 'assets-src'), 'sounds', 'weather'), OUT = path.join(ROOT, 'public', 'assets', 'sounds', 'weather');
const RATE = 48000, EDGES = [20, 100, 500, 2000, 6000, 20000], CROSS = 1.6, OVER = 0.25;
/** share of the energy wanted in each band (EDGES), and how far one drop may stand over the two seconds round it, dB */
const LOOPS = {
  rain_distance: { want: [3, 22, 42, 26, 7], drop: 5, ch: 2, rate: 80 },
  rain_ground: { want: [2, 13, 32, 40, 13], drop: 7, ch: 2, rate: 80 },
  rain_canopy: { want: [3, 21, 36, 31, 9], drop: 7, ch: 2, rate: 80 },
  rain_shelter: { want: [5, 44, 43, 7, 1], drop: 4, ch: 2, rate: 64 },
  rain_opening: { want: [3, 26, 42, 23, 6], drop: 5, ch: 1, rate: 48 },
};
const CLAPS = {
  thunder_near: [36, 40, 17, 6, 1], thunder_near_2: [36, 40, 17, 6, 1], thunder_far: [48, 42, 9, 1, 0.1], thunder_far_2: [48, 42, 9, 1, 0.1],
};

const ff = (args, input) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', ...args], { input, maxBuffer: 1 << 28 });
  if (r.status) throw new Error(r.stderr.toString().slice(-400));
  return r;
};
const read = (file, ch) => {
  const raw = ff(['-v', 'error', '-i', file, '-ac', String(ch), '-ar', String(RATE), '-f', 'f32le', '-']).stdout, all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), n = all.length / ch;
  return Array.from({ length: ch }, (_, c) => Float32Array.from({ length: n }, (_, i) => all[i * ch + c]));
};
const bytes = (chs) => {
  const n = chs[0].length, out = new Float32Array(n * chs.length);
  chs.forEach((c, k) => c.forEach((v, i) => (out[i * chs.length + k] = v)));
  return Buffer.from(out.buffer);
};
const raw = (chs) => ['-f', 'f32le', '-ar', String(RATE), '-ac', String(chs.length), '-i', '-'];
const loudness = (chs) => {
  const said = ff([...raw(chs), '-af', 'ebur128=peak=true', '-f', 'null', '-'], bytes(chs)).stderr.toString().split('Summary:')[1];
  return { lufs: +/I:\s+(-?[\d.]+)/.exec(said)[1], peak: +/Peak:\s+(-?[\d.]+)/.exec(said)[1] };
};

/** in place, a power of two long */
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((back ? 2 : -2) * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(a * k), wi = Math.sin(a * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi;
        re[i] += xr; im[i] += xi;
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) (re[i] /= n), (im[i] /= n);
}
const SIZE = 4096, HOP = 1024, HANN = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
function shares(chs) {
  const e = [0, 0, 0, 0, 0];
  for (const c of chs)
    for (let at = 0; at + SIZE <= c.length; at += SIZE) {
      const re = Float64Array.from({ length: SIZE }, (_, i) => c[at + i] * HANN[i]), im = new Float64Array(SIZE);
      fft(re, im);
      for (let k = 1; k < SIZE / 2; k++) {
        const f = (k * RATE) / SIZE, b = EDGES.findIndex((x, i) => f >= x && f < EDGES[i + 1]);
        if (b >= 0 && b < 5) e[b] += re[k] ** 2 + im[k] ** 2;
      }
    }
  const all = e.reduce((a, b) => a + b, 0);
  return e.map((x) => (100 * x) / all);
}
/** turns each band towards what is wanted of it, by twelve decibels at the most, smoothly from band to band */
function voiced(chs, want) {
  const mids = EDGES.slice(1).map((x, i) => Math.log(Math.sqrt(x * EDGES[i]))), gain = [0, 0, 0, 0, 0];
  const curve = () => Float64Array.from({ length: SIZE / 2 + 1 }, (_, k) => {
    const f = Math.log(Math.max(20, (k * RATE) / SIZE)), i = Math.max(0, Math.min(3, mids.findIndex((m) => m > f) - 1)), t = mids[4] <= f ? 1 : Math.max(0, Math.min(1, (f - mids[i]) / (mids[i + 1] - mids[i])));
    const db = mids[4] <= f ? gain[4] : gain[i] + (gain[i + 1] - gain[i]) * t;
    // (nothing under 30 a second: it is no sound, only a load on the speaker)
    return 10 ** (db / 20) * Math.min(1, (k * RATE) / SIZE / 30) ** 2;
  });
  const through = (c, g) => {
    const out = new Float32Array(c.length), pad = SIZE;
    for (let at = -pad; at < c.length; at += HOP) {
      const re = Float64Array.from({ length: SIZE }, (_, i) => (c[at + i] ?? 0) * HANN[i]), im = new Float64Array(SIZE);
      fft(re, im);
      for (let k = 0; k <= SIZE / 2; k++) {
        re[k] *= g[k]; im[k] *= g[k];
        if (k && k < SIZE / 2) (re[SIZE - k] *= g[k]), (im[SIZE - k] *= g[k]);
      }
      fft(re, im, true);
      for (let i = 0; i < SIZE; i++) if (at + i >= 0 && at + i < c.length) out[at + i] += re[i] * HANN[i] / 1.5;
    }
    return out;
  };
  let now = chs;
  for (let go = 0; go < 4; go++) {
    const is = shares(now);
    is.forEach((x, i) => (gain[i] = Math.max(-12, Math.min(12, gain[i] + 10 * Math.log10(want[i] / Math.max(x, 0.02))))));
    now = chs.map((c) => through(c, curve()));
  }
  return now;
}
const power = (chs, a, b) => {
  let s = 0;
  for (const c of chs) for (let i = Math.max(0, a); i < Math.min(c.length, b); i++) s += c[i] ** 2;
  return s / chs.length / Math.max(1, Math.min(chs[0].length, b) - Math.max(0, a));
};
/** how loud each 20 ms is against the two seconds round it, dB */
function drops(chs) {
  const w = RATE / 50, n = Math.floor(chs[0].length / w), p = Float64Array.from({ length: n }, (_, k) => power(chs, k * w, (k + 1) * w));
  return p.map((x, k) => {
    let s = 0, m = 0;
    for (let j = Math.max(0, k - 50); j < Math.min(n, k + 50); j++) (s += p[j]), m++;
    return 10 * Math.log10(x / (s / m));
  });
}
/** a drop that stands out is taken down to where it does not, and a slow swell is levelled */
function calm(chs, most) {
  const w = RATE / 50, n = chs[0].length, all = power(chs, 0, n);
  const swell = Array.from({ length: Math.ceil(n / RATE) + 1 }, (_, s) => Math.sqrt(all / power(chs, (s - 1.5) * RATE, (s + 1.5) * RATE)));
  chs = chs.map((c) => c.map((v, i) => { const s = Math.floor(i / RATE), t = i / RATE - s; return v * (swell[s] * (1 - t) + swell[s + 1] * t); }));
  for (let go = 0; go < 4; go++) {
    const over = drops(chs), g = Float64Array.from(over, (x) => (x > most - 0.4 ? 10 ** ((most - 0.6 - x) / 20) : 1));
    if (g.every((x) => x === 1)) break;
    const at = (k) => g[Math.max(0, Math.min(g.length - 1, k))];
    chs = chs.map((c) => c.map((v, i) => { const x = i / w - 0.5, k = Math.floor(x), t = x - k; return v * Math.min(at(k) * (1 - t) + at(k + 1) * t, at(Math.round(x))); }));
  }
  return chs;
}
/** no sample over `top` dB: a tick shorter than the 20 ms above is still a tick, and what is wanted is rain without any */
function dull(chs, top) {
  const most = 10 ** (top / 20), w = 48, n = Math.ceil(chs[0].length / w), need = new Float64Array(n).fill(1);
  for (const c of chs) c.forEach((v, i) => { const k = Math.floor(i / w); need[k] = Math.min(need[k], most / Math.max(Math.abs(v), most)); });
  // (down within three thousandths of a second before it, and back up in as long after)
  const low = need.map((_, k) => Math.min(...need.subarray(Math.max(0, k - 3), k + 4))), g = low.map((_, k) => { const a = low.subarray(Math.max(0, k - 2), k + 3); return a.reduce((x, y) => x + y, 0) / a.length; });
  return chs.map((c) => c.map((v, i) => { const x = i / w - 0.5, k = Math.max(0, Math.floor(x)), t = Math.max(0, x - k); return v * (g[k] * (1 - t) + g[Math.min(n - 1, k + 1)] * t); }));
}
const wave = (chs, db) => chs.map((c) => c.map((v) => v * 10 ** (db / 20)));
const say = (name, chs, extra) => {
  const l = loudness(chs), over = drops(chs), three = Array.from({ length: Math.floor(chs[0].length / RATE) - 2 }, (_, s) => 10 * Math.log10(power(chs, s * RATE, (s + 3) * RATE)));
  console.log(name.padEnd(15), `${(chs[0].length / RATE).toFixed(1)} s, ${l.lufs} LUFS, peak ${l.peak} dB, bands ${shares(chs).map((x) => x.toFixed(x < 1 ? 1 : 0)).join('/')}, loudest 20 ms +${Math.max(...over).toFixed(1)} dB, swells ${(Math.max(...three) - Math.min(...three)).toFixed(1)} dB${extra}`);
};
const file = (name) => path.join(OUT, `${name}.mp3`), kb = (name) => `, ${Math.round(fs.statSync(file(name)).size / 1024)} KB`;
const write = (name, chs, rate) => ff(['-v', 'error', '-y', ...raw(chs), '-c:a', 'libmp3lame', '-b:a', `${rate}k`, '-map_metadata', '-1', file(name)], bytes(chs));

fs.mkdirSync(OUT, { recursive: true });
const check = process.argv.includes('--check'), only = process.argv.slice(2).filter((a) => a[0] !== '-'), wanted = ([name]) => !only.length || only.includes(name);
for (const [name, { want, drop, ch, rate }] of Object.entries(LOOPS).filter(wanted)) {
  if (!check) {
    const cut = Math.floor(0.4 * RATE), x = Math.floor(CROSS * RATE);
    const a = calm(voiced(read(path.join(SRC, `${name}.wav`), ch).map((c) => c.slice(cut, c.length - cut)), want), drop), n = Math.floor((a[0].length - x) / 480) * 480; // (a round number of hundredths: LOOPS in weather-sound.ts)
    let round = a.map((c) => Float32Array.from({ length: n }, (_, i) => (i < x ? c[i] * Math.sin((Math.PI / 2) * (i / x)) + c[n + i] * Math.cos((Math.PI / 2) * (i / x)) : c[i])));
    // (three times round, and the middle one kept: the ends are dulled as if there were none)
    for (let go = 0; go < 2; go++) {
      round = wave(round, -24 - loudness(round).lufs);
      round = dull(round.map((c) => Float32Array.from({ length: 3 * n }, (_, i) => c[i % n])), -10).map((c) => c.slice(n, 2 * n));
    }
    write(name, round.map((c) => Float32Array.from({ length: n + OVER * RATE }, (_, i) => c[i % n])), rate);
  }
  const got = read(file(name), ch), long = Math.round((got[0].length / RATE - OVER) * 100) / 100;
  // (the seam as the game goes over it: from OVER / 2 after the start to as long after that as it goes round)
  const from = Math.floor((OVER / 2) * RATE), n = Math.floor(long * RATE), jump = Math.max(...got.map((c) => Math.abs(c[from] - c[from + n])));
  const side = 10 * Math.log10(power(got, from, from + 4800) / power(got, from + n - 4800, from + n));
  say(name, got, `, round in ${long.toFixed(2)} s, seam ${jump.toFixed(4)} and ${side.toFixed(1)} dB${kb(name)}`);
}
for (const [name, want] of Object.entries(CLAPS).filter(wanted)) {
  if (!check) {
    let a = voiced(read(path.join(SRC, `${name}.wav`), 1), want);
    // begins on the sound itself, and dies away
    const top = Math.max(...Array.from({ length: Math.floor(a[0].length / 480) }, (_, k) => power(a, k * 480, k * 480 + 480)));
    let k = 0;
    while (power(a, k * 480, k * 480 + 480) < top * (name.includes('near') ? 0.004 : 0.001)) k++;
    a = a.map((c) => c.slice(Math.max(0, k * 480 - 480))).map((c) => c.map((v, i) => v * Math.min(1, i / 240) * Math.min(1, (c.length - i) / RATE / 2) ** 2));
    for (let go = 0; go < 3; go++) a = dull(wave(a, -19 - loudness(a).lufs), -4);
    const l = loudness(a);
    write(name, wave(a, Math.min(-19 - l.lufs, -2.5 - l.peak)), 64);
  }
  say(name, read(file(name), 1), kb(name));
}
