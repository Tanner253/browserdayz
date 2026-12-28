// The sound of rain and of thunder (src/game/weather.ts says how much of each). Made here and not recorded: rain is a wash
// of far drops with the near ones ticking over it, and under a roof the wash is dulled and the drops drum overhead.

interface Ears {
  ctx: BaseAudioContext;
  /** two seconds of white noise */
  hiss: AudioBuffer;
  /** where the out of doors is heard (dulled by itself when there is a roof overhead), and where it is not */
  open: AudioNode; bare: AudioNode;
}

/** some seconds of single drops, each a short tick with a pitch of its own, that run round without a seam */
function drops(ctx: BaseAudioContext, seconds: number, each: number, pitch: [number, number], ring: number) {
  const rate = ctx.sampleRate, n = Math.floor(rate * seconds), b = ctx.createBuffer(2, n, rate);
  const left = b.getChannelData(0), right = b.getChannelData(1), long = Math.floor(rate * ring * 5);
  for (let k = 0; k < seconds * each; k++) {
    const at = Math.floor(Math.random() * n), loud = Math.random() ** 3 * 0.9 + 0.08, side = Math.random();
    const step = (2 * Math.PI * (pitch[0] + (pitch[1] - pitch[0]) * Math.random() ** 1.6)) / rate, die = Math.exp(-1 / (rate * ring * (0.5 + Math.random())));
    let e = loud;
    for (let i = 0; i < long; i++, e *= die) {
      const v = e * (0.65 * Math.sin(step * i) + 0.35 * (Math.random() * 2 - 1)) * Math.min(1, i / 12), o = (at + i) % n;
      left[o] += v * (1 - side);
      right[o] += v * side;
    }
  }
  return b;
}

export class WeatherSound {
  private wash: GainNode | null = null;
  private near: GainNode | null = null;
  private roof: GainNode | null = null;
  private was = [-1, -1, -1];
  constructor(private readonly ears: Ears) {}

  private loop(buffer: AudioBuffer, to: AudioNode, speed = 1) {
    const s = this.ears.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = speed;
    s.connect(to);
    s.start(0, Math.random() * buffer.duration);
  }
  private band(type: BiquadFilterType, freq: number, q = 0.5) {
    const f = this.ears.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  /** @param amount how hard it rains, 0 to 1 */
  rain(amount: number, indoors: boolean) {
    const { ctx, hiss, open, bare } = this.ears;
    if (!this.wash) {
      if (amount < 0.01) return;
      const gain = (to: AudioNode) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(to); return g; };
      this.wash = gain(open);
      this.near = gain(open);
      this.roof = gain(bare);
      const low = this.band('bandpass', 1100, 0.35), high = this.band('highpass', 3800);
      const thin = ctx.createGain();
      thin.gain.value = 0.35;
      low.connect(this.wash);
      high.connect(thin).connect(this.wash);
      this.loop(hiss, low, 0.83);
      this.loop(hiss, high, 1.07);
      this.loop(drops(ctx, 3.7, 260, [1500, 6200], 0.0035), this.near);
      const drum = this.band('lowpass', 1500);
      drum.connect(this.roof);
      this.loop(drops(ctx, 4.3, 170, [130, 700], 0.012), drum);
    }
    const to = [0.17 * amount ** 0.8, indoors ? 0 : 0.2 * amount, indoors ? 0.34 * amount : 0];
    [this.wash, this.near!, this.roof!].forEach((g, i) => {
      if (Math.abs(to[i] - this.was[i]) < 0.004 && (to[i] > 0 || this.was[i] === 0)) return;
      this.was[i] = to[i];
      g.gain.setTargetAtTime(to[i], ctx.currentTime, 0.5);
    });
  }

  /** @param far metres off @param side how far to the right of where one looks, -1 to 1 */
  thunder(far: number, side: number) {
    const { ctx, hiss, open } = this.ears, t = ctx.currentTime + 0.02, close = 1 - Math.min(1, (far - 500) / 2600);
    const pan = ctx.createStereoPanner(), out = ctx.createGain();
    pan.pan.value = 0.6 * side;
    out.gain.value = 0.5 + 0.75 * close;
    out.connect(pan).connect(open);
    // the roll: one long low noise with the bolt's bends arriving one after another
    const long = 4.5 + 4 * Math.random(), src = ctx.createBufferSource(), low = this.band('lowpass', 420 + 900 * close, 0.4), roll = ctx.createGain();
    src.buffer = hiss;
    src.loop = true;
    src.playbackRate.value = 0.55;
    low.frequency.setTargetAtTime(85, t + 0.15, 0.9 + 0.8 * Math.random());
    roll.gain.setValueAtTime(0.0001, t);
    let at = t, loud = 1;
    while (at < t + long - 0.6) {
      const rise = 0.03 + 0.16 * Math.random() * (1.4 - close), hold = 0.16 + 0.5 * Math.random();
      roll.gain.linearRampToValueAtTime(loud * (0.5 + 0.5 * Math.random()), at + rise);
      roll.gain.linearRampToValueAtTime(loud * 0.22, at + rise + hold);
      at += rise + hold;
      loud *= 0.8;
    }
    roll.gain.exponentialRampToValueAtTime(0.0001, t + long);
    src.connect(low).connect(roll).connect(out);
    src.start(t, Math.random());
    src.stop(t + long + 0.1);
    if (close < 0.45) return;
    // near by, the tearing crack before it
    const rip = ctx.createBufferSource(), high = this.band('bandpass', 2300, 0.4), tear = ctx.createGain();
    rip.buffer = hiss;
    tear.gain.setValueAtTime(0.0001, t);
    for (let i = 0, a = t; i < 7; i++) {
      tear.gain.linearRampToValueAtTime((0.75 * close * (0.4 + 0.6 * Math.random())) / (1 + 0.3 * i), a + 0.006);
      a += 0.02 + 0.05 * Math.random();
      tear.gain.linearRampToValueAtTime(0.05, a);
    }
    tear.gain.setTargetAtTime(0.0001, t + 0.4, 0.12);
    rip.connect(high).connect(tear).connect(out);
    rip.start(t);
    rip.stop(t + 1.4);
  }
}
