// The sound of rain and of thunder (src/game/weather.ts says how much of each). Recordings, mixed as Astra set them
// (2026-12-28), after the owner: "the rain pitterpattersounds playing while iom inside a building are teerrible and
// insufferbale". It was made in code until then: 170 pitched ticks a second over the head, for as long as it rained.
// Inside, rain is the country going on beyond the walls: noticed most when it stops, and never over a footstep.
// The files are made by scripts/weather-sounds.mjs, and fetched when it first rains; until they are here it is quiet.

/**
 * Each loop: how long it goes round, in seconds (what scripts/weather-sounds.mjs says of it), how loud in the open, deep in a
 * building and at a door or window, in decibels, and what is taken off its top in the last two (hertz).
 */
const LOOPS = {
  distance: { round: 17.53, out: -10, deep: -23, door: -15, dull: [1050, 4800], more: 0.72 },
  ground: { round: 15.58, out: -14, deep: -100, door: -32, dull: [700, 3400], more: 1.65 },
  canopy: { round: 17.51, out: -13, deep: -100, door: -27, dull: [800, 3800], more: 1.05 },
  shelter: { round: 19.6, out: -100, deep: -20, door: -25, dull: [1900, 2300], more: 0.9 },
  opening: { round: 15.6, out: -100, deep: -100, door: -18, dull: [1200, 6500], more: 0.85 },
} as const;
type Loop = keyof typeof LOOPS;
const NAMES = Object.keys(LOOPS) as Loop[];
/** where in the file a loop begins: past whatever silence an MP3 has of its own */
const FROM = 0.1;
/** how a roof takes a thunderclap: [deep inside, at a door], decibels and hertz */
const CLAP = { less: [-8, -3], dull: [950, 3500] };
const amp = (db: number) => (db <= -100 ? 0 : 10 ** (db / 20));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = ([a, b]: readonly number[], t: number) => a * (b / a) ** t;

/** what each loop is to be, for so much rain and somebody standing so: how loud, and up to what pitch */
export function rainMix(amount: number, at: Pick<Ears, 'roof' | 'height' | 'open'>, forest: number): Record<Loop, [loud: number, top: number]> {
  const o = at.open, one = (n: Loop): [number, number] => {
    const l = LOOPS[n], hard = Math.min(1, amount) ** l.more;
    if (!at.roof) return [hard * amp(l.out) * (n === 'canopy' ? forest : n === 'distance' ? amp(-2 * forest) : amp(-5 * forest)), 18000];
    // (what comes in at a door comes in fast as one nears it; what is over the head is less the higher the roof)
    const near = n === 'ground' ? o ** 2 : n === 'canopy' ? o ** 1.5 * forest : n === 'opening' ? o ** 1.4 : o;
    const high = n === 'shelter' ? amp((-6 * Math.max(0, Math.min(10, at.height - 2))) / 10) : 1;
    return [hard * mix(amp(l.deep), amp(l.door), near) * high, between(l.dull, o)];
  };
  return Object.fromEntries(NAMES.map((n) => [n, one(n)])) as Record<Loop, [number, number]>;
}

/** where the ear is, as far as the weather goes */
export interface Ears {
  /** a roof overhead, and how many metres up */
  roof: boolean; height: number;
  /** under one: how near the open air is, by a door or a window, 0 to 1, and how far to the right of where one looks, -1 to 1 */
  open: number; side: number;
  forest: boolean;
  /** how far down in a bunker, 0 to 1 */
  under: number;
}

interface Voice { loud: GainNode; top: BiquadFilterNode; was: [number, number] }

export class WeatherSound {
  private asked = false;
  private readonly voices = new Map<Loop, Voice>();
  private readonly claps: Record<'near' | 'far', AudioBuffer[]> = { near: [], far: [] };
  private readonly last = { near: 0, far: 0 };
  private readonly bed: GainNode;
  /** what a roof does to thunder, all the way through its roll: one may walk in while it lasts */
  private readonly over: { loud: GainNode; top: BiquadFilterNode };
  private readonly side: StereoPannerNode;
  private forest = 0;
  private open = 0;
  private then = 0;

  /** @param out where it is heard: not through what dulls the birds under a roof, as each part here is dulled by itself */
  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.bed = ctx.createGain();
    this.bed.connect(out);
    this.side = ctx.createStereoPanner();
    this.side.connect(this.bed);
    this.over = { loud: ctx.createGain(), top: this.lowpass() };
    this.over.top.connect(this.over.loud).connect(out);
  }

  private lowpass() {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 18000;
    f.Q.value = 0;
    return f;
  }

  private async fetch(name: string): Promise<AudioBuffer | null> {
    for (let go = 0; go < 3; go++) {
      try {
        const res = await fetch(`assets/sounds/weather/${name}.mp3`);
        if (!res.ok) throw new Error(String(res.status));
        return await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await res.arrayBuffer());
      } catch {
        // (a bad line: again in a while, and after the third time it is left out)
        await new Promise((r) => setTimeout(r, 1500 * (go + 1)));
      }
    }
    return null;
  }

  private load() {
    this.asked = true;
    for (const name of NAMES)
      void this.fetch(`rain_${name}`).then((buffer) => {
        if (!buffer) return;
        const src = this.ctx.createBufferSource(), low = this.ctx.createBiquadFilter(), top = this.lowpass(), loud = this.ctx.createGain();
        src.buffer = buffer;
        src.loop = true;
        src.loopStart = FROM;
        src.loopEnd = FROM + LOOPS[name].round;
        low.type = 'highpass';
        low.frequency.value = name === 'shelter' ? 110 : 90;
        low.Q.value = 0;
        loud.gain.value = 0;
        src.connect(low).connect(top).connect(loud).connect(name === 'opening' ? this.side : this.bed);
        src.start(0, FROM + Math.random() * LOOPS[name].round);
        this.voices.set(name, { loud, top, was: [0, 18000] });
      });
    for (const [kind, name] of [['near', 'thunder_near'], ['near', 'thunder_near_2'], ['far', 'thunder_far'], ['far', 'thunder_far_2']] as const)
      void this.fetch(name).then((b) => b && this.claps[kind].push(b));
  }

  /** @param amount how hard it rains, 0 to 1 */
  rain(amount: number, at: Ears) {
    if (!this.asked) {
      if (amount < 0.01) return;
      this.load();
    }
    const t = this.ctx.currentTime, dt = Math.min(0.25, Math.max(0, t - this.then)), deep = at.under > 0.5;
    this.then = t;
    this.forest += ((at.forest ? 1 : 0) - this.forest) * (1 - Math.exp(-dt));
    this.open += (at.open - this.open) * (1 - Math.exp(-dt / 0.25));
    const want = rainMix(deep ? 0 : amount, { roof: at.roof, height: at.height, open: this.open }, this.forest);
    // (some 1.6 seconds through a door; underground there is no weather at all, and that at once)
    const ease = deep ? 0.08 : 0.45;
    for (const [name, v] of this.voices) {
      const [loud, top] = want[name], [l, f] = v.was;
      if (Math.abs(loud - l) > 0.02 * Math.max(loud, l)) v.loud.gain.setTargetAtTime((v.was[0] = loud < 1e-4 ? 0 : loud), t, ease);
      if (Math.abs(top / f - 1) > 0.03) v.top.frequency.setTargetAtTime((v.was[1] = top), t, ease);
    }
    this.side.pan.setTargetAtTime(at.side, t, 0.3);
    this.over.loud.gain.setTargetAtTime(deep ? 0 : at.roof ? amp(mix(CLAP.less[0], CLAP.less[1], this.open)) : 1, t, deep ? 0.08 : 0.4);
    this.over.top.frequency.setTargetAtTime(at.roof ? between(CLAP.dull, this.open) : 18000, t, 0.4);
  }

  /** @param far metres off @param side how far to the right of where one looks, -1 to 1 */
  thunder(far: number, side: number) {
    const { ctx } = this, t = ctx.currentTime + 0.02, off = Math.max(0, Math.min(1, (far - 500) / 2600));
    // (close by it tears and then rolls, far off it only rolls; between the two it may be either)
    const kind = Math.random() < (1700 - far) / 600 ? 'near' : 'far', takes = this.claps[kind];
    if (!takes.length) return;
    const src = ctx.createBufferSource(), top = this.lowpass(), loud = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = takes[this.last[kind]++ % takes.length];
    // (never twice quite the same)
    src.playbackRate.value = 0.94 + 0.12 * Math.random();
    top.frequency.value = between([9000, 1300], off);
    loud.gain.value = amp(mix(-5, -13, off));
    pan.pan.value = 0.55 * side;
    src.connect(top).connect(loud).connect(pan).connect(this.over.top);
    src.start(t);
    // the rain gives way to the strongest of it
    this.bed.gain.setTargetAtTime(amp(-1.5), t, 0.2);
    this.bed.gain.setTargetAtTime(1, t + 3, 0.8);
  }
}
