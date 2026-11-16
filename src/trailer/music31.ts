// The thirty-first film's score ("Come play", shots31.ts): its own, written here, 150 beats a minute in D minor, bars of
// 1.6 s. Three parts as the film has: under the figures a held chord, a clock of hats and a blow for each figure, a
// rush of air up into the drop; a hard four-on-the-floor drive under the cuts; and one blow and a held chord for the
// end card. Everything that carries it sits over 200 Hz, where a phone's speaker is (film 30's first score did not).
export const BAR31 = 1.6;
const BEAT = BAR31 / 4;
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export interface Plan31 { hook: number; end: number; total: number; slams: number[]; cuts: number[] }

export function scoreMusic31(ctx: BaseAudioContext, out: AudioNode, p: Plan31) {
  const press = ctx.createDynamicsCompressor(), level = ctx.createGain();
  press.threshold.value = -16;
  press.ratio.value = 4;
  press.attack.value = 0.003;
  press.release.value = 0.12;
  level.gain.value = 0.62;
  // (and a wall over it: a blow on top of the band went half as high again as a file holds)
  const wall = ctx.createDynamicsCompressor();
  wall.threshold.value = -7;
  wall.knee.value = 2;
  wall.ratio.value = 20;
  wall.attack.value = 0.001;
  wall.release.value = 0.06;
  press.connect(level).connect(wall).connect(out);

  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  {
    const d = noiseBuf.getChannelData(0);
    let s = 31;
    for (let i = 0; i < d.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      d[i] = s / 2147483648 - 1;
    }
  }
  const noise = (t: number, len: number, gain: number, type: BiquadFilterType, f0: number, f1 = f0, q = 0.8, a = 0.002) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    src.connect(f).connect(g).connect(press);
    src.start(t);
    src.stop(t + len + 0.02);
  };
  const tone = (t: number, len: number, m: number, gain: number, type: OscillatorType, cut = 0, a = 0.004, det = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = hz(m);
    o.detune.value = det;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    if (cut) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 3;
      f.frequency.setValueAtTime(cut * 3.2, t);
      f.frequency.exponentialRampToValueAtTime(cut, t + Math.min(len, 0.18));
      o.connect(f).connect(g);
    } else o.connect(g);
    g.connect(press);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  const kick = (t: number, gain = 1) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(g).connect(press);
    o.start(t);
    o.stop(t + 0.3);
    // (the knock of it, which is all a phone plays of a kick)
    noise(t, 0.035, 0.5 * gain, 'bandpass', 2400, 900, 0.9, 0.001);
    tone(t, 0.07, 57, 0.35 * gain, 'triangle');
  };
  const snare = (t: number, gain = 1) => {
    noise(t, 0.17, 0.55 * gain, 'bandpass', 1900, 1500, 0.7, 0.001);
    noise(t, 0.09, 0.3 * gain, 'highpass', 5200, 5200, 0.7, 0.001);
    tone(t, 0.09, 62, 0.25 * gain, 'triangle');
  };
  const hat = (t: number, gain: number, open = false) => noise(t, open ? 0.16 : 0.035, gain, 'highpass', 7800, 7800, 0.7, 0.001);
  /** a blow: a door slammed in a hall */
  const slam = (t: number, gain = 1) => {
    kick(t, 1.1 * gain);
    noise(t, 1.1, 0.5 * gain, 'lowpass', 2600, 240, 0.6, 0.002);
    noise(t, 0.3, 0.35 * gain, 'bandpass', 900, 500, 0.8, 0.001);
    for (const m of [38, 50, 57, 62]) tone(t, 1.3, m, (m < 45 ? 0.3 : 0.16) * gain, 'sawtooth', 500, 0.003);
  };
  const rise = (t: number, len: number, gain = 0.4) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.setValueAtTime(350, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + len);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.exponentialRampToValueAtTime(gain, t + len);
    g.gain.setValueAtTime(0, t + len + 0.005);
    src.connect(f).connect(g).connect(press);
    src.start(t);
    src.stop(t + len + 0.02);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz(50), t);
    o.frequency.exponentialRampToValueAtTime(hz(74), t + len);
    og.gain.setValueAtTime(0.0008, t);
    og.gain.exponentialRampToValueAtTime(gain * 0.3, t + len);
    og.gain.setValueAtTime(0, t + len + 0.005);
    o.connect(og).connect(press);
    o.start(t);
    o.stop(t + len + 0.02);
  };

  // ---------------------------------------------------------------- the figures
  // (D, A, D, F held, breathing; a clock of hats that comes up; a blow on each figure)
  for (const [m, g] of [[50, 0.07], [57, 0.06], [62, 0.05], [65, 0.035], [38, 0.09]] as [number, number][]) {
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = det;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(500, 0);
      f.frequency.linearRampToValueAtTime(2400, p.hook);
      gn.gain.setValueAtTime(0, 0);
      gn.gain.linearRampToValueAtTime(g, 0.5);
      gn.gain.setValueAtTime(g, p.hook - 0.05);
      gn.gain.linearRampToValueAtTime(0, p.hook);
      o.connect(f).connect(gn).connect(press);
      o.start(0);
      o.stop(p.hook + 0.05);
    }
  }
  for (let t = 0, k = 0; t < p.hook - 0.01; t += BEAT / 2, k++) hat(t, 0.03 + 0.14 * (t / p.hook), false);
  for (const t of p.slams) slam(t, 0.9);
  rise(p.hook - BAR31, BAR31, 0.5);
  for (let k = 0; k < 8; k++) snare(p.hook - BEAT * 2 + (k * BEAT) / 4, 0.25 + k * 0.08);

  // ---------------------------------------------------------------- the roll
  // (Dm, Bb, F, C, a bar each: the kick on every beat, the snare on two and four, sixteenths of bass and hats, a stab of
  // the chord off the beat, and a run of the tune over every fourth bar)
  const CH: number[][] = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]];
  const TUNE = [74, 77, 76, 74, 72, 74, 69, 72];
  const bars = Math.round((p.end - p.hook) / BAR31);
  slam(p.hook, 1);
  for (let b = 0; b < bars; b++) {
    const t0 = p.hook + b * BAR31, ch = CH[b % 4], root = ch[0] - 12, last = b === bars - 1;
    for (let q = 0; q < 4; q++) {
      const t = t0 + q * BEAT;
      kick(t, 0.95);
      if (q % 2 === 1) snare(t, 0.8);
      hat(t + BEAT / 2, 0.16, true);
    }
    for (let s = 0; s < 16; s++) {
      const t = t0 + (s * BEAT) / 4;
      hat(t, s % 4 === 2 ? 0 : 0.07);
      // (the bass, and the same an octave up where a phone hears it)
      if (s % 4 !== 0) {
        const m = root + (s % 8 === 6 ? 12 : s % 8 === 3 ? 7 : 0);
        tone(t, BEAT / 4 - 0.01, m, 0.2, 'sawtooth', 420);
        tone(t, BEAT / 4 - 0.01, m + 12, 0.11, 'square', 900);
      }
    }
    for (const s of [3, 6, 11, 14]) for (const m of ch) for (const det of [-9, 9]) tone(t0 + (s * BEAT) / 4, 0.16, m + 12, 0.05, 'sawtooth', 2600, 0.003, det);
    if (b % 2 === 1) TUNE.forEach((m, k) => tone(t0 + (k * BEAT) / 2, BEAT / 2 - 0.02, m + (b % 4 === 3 ? 0 : -0), 0.07, 'square', 3200, 0.003, k % 2 ? 6 : -6));
    if (b % 4 === 3 || last) for (let k = 0; k < (last ? 8 : 4); k++) snare(t0 + BAR31 - (last ? BEAT * 2 : BEAT) + (k * BEAT) / 4, 0.3 + k * 0.07);
    if (last) rise(t0, BAR31, 0.55);
  }
  for (const t of p.cuts) if (t > p.hook + 0.1 && t < p.end - 0.1) noise(t, 0.22, 0.2, 'highpass', 3000, 9000, 0.7, 0.001);

  // ---------------------------------------------------------------- the end card
  slam(p.end, 1.25);
  for (const [m, g] of [[38, 0.1], [50, 0.09], [57, 0.07], [62, 0.07], [65, 0.05], [69, 0.04]] as [number, number][]) {
    for (const det of [-8, 8]) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = det;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(3200, p.end);
      f.frequency.exponentialRampToValueAtTime(600, p.total);
      gn.gain.setValueAtTime(0, p.end);
      gn.gain.linearRampToValueAtTime(g, p.end + 0.02);
      gn.gain.linearRampToValueAtTime(0, p.total - 0.05);
      o.connect(f).connect(gn).connect(press);
      o.start(p.end);
      o.stop(p.total);
    }
  }
  for (const [k, m] of [74, 77, 81].entries()) tone(p.end + BAR31 + k * BEAT, 1.4, m, 0.09, 'triangle');
}
