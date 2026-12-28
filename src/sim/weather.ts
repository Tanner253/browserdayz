// THE WEATHER (2026-12-28, the first line of the roadmap's phase 4 that was still open). Rules and numbers only: the sky is
// the same for everybody because it is reckoned from the server's clock and nothing else, so that nothing about it is
// ever sent but that clock. What it does to the light, the ground and the ear: src/game/weather.ts. It hurts nobody:
// cold, wet clothes and drowned fires are rules the owner has not asked for yet.

export type WeatherKind = 'clear' | 'grey' | 'fog' | 'rain' | 'storm';
export interface Weather {
  /** how much of the sky is one grey cloud, and how thick the air is (each 0 to 1) */
  grey: number; mist: number;
  /** how hard it rains, and how near a storm is */
  rain: number; storm: number;
}
export const KINDS: Record<WeatherKind, Weather> = {
  clear: { grey: 0, mist: 0, rain: 0, storm: 0 },
  grey: { grey: 0.94, mist: 0.12, rain: 0, storm: 0 },
  fog: { grey: 0.92, mist: 1, rain: 0, storm: 0 },
  rain: { grey: 1, mist: 0.3, rain: 0.7, storm: 0 },
  storm: { grey: 1, mist: 0.45, rain: 1, storm: 1 },
};
export const WEATHER = {
  /** seconds one kind lasts, and the first so many of them in which it comes on */
  spell: 540, turn: 100,
  /** how often each comes: two thirds of the time the sun is out */
  odds: [['clear', 0.66], ['grey', 0.13], ['fog', 0.05], ['rain', 0.12], ['storm', 0.04]] as [WeatherKind, number][],
};

/** a throw of dice that is the same for everybody: 0 to 1 */
export function skyDice(n: number, salt = 0): number {
  let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 0x51ed27, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function kindOf(spell: number): WeatherKind {
  let t = skyDice(spell);
  for (const [kind, odd] of WEATHER.odds) if ((t -= odd) < 0) return kind;
  return 'clear';
}

const ease = (from: number, to: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

/** The weather at a moment of the server's clock, in seconds. The cloud comes before the rain, and goes after it. */
export function weatherAt(seconds: number): Weather {
  const n = Math.floor(seconds / WEATHER.spell), t = (seconds - n * WEATHER.spell) / WEATHER.turn;
  return between(KINDS[kindOf(n - 1)], KINDS[kindOf(n)], t);
}

export function between(a: Weather, b: Weather, t: number): Weather {
  const early = ease(0, 0.6, t), late = ease(0.4, 1, t), go = (x: number, y: number, first: boolean) => x + (y - x) * (first ? early : late);
  return { grey: go(a.grey, b.grey, b.grey > a.grey), mist: go(a.mist, b.mist, b.mist > a.mist), rain: go(a.rain, b.rain, b.rain < a.rain), storm: go(a.storm, b.storm, b.storm < a.storm) };
}

/**
 * Lightning: in a storm one bolt in each so many seconds, at a moment and a distance of its own.
 * @returns how bright it is now (0 to 1), and the last bolt: its number, how many seconds ago it fell and how far off, metres
 */
export function boltAt(seconds: number): { flash: number; n: number; since: number; far: number; turn: number } {
  const every = 17;
  let n = Math.floor(seconds / every), since = seconds - (n + 0.05 + 0.75 * skyDice(n, 7)) * every;
  if (since < 0) since = seconds - (--n + 0.05 + 0.75 * skyDice(n, 7)) * every;
  const far = 500 + 2600 * skyDice(n, 11) ** 1.4;
  // (two strokes down one path, as most are: a sharp one and a longer, paler one)
  const stroke = (at: number, long: number) => (since < at ? 0 : Math.exp(-(since - at) / long));
  return { flash: Math.min(1, stroke(0, 0.05) + 0.7 * stroke(0.13, 0.11)) * (1 - far / 5200), n, since, far, turn: 2 * Math.PI * skyDice(n, 3) };
}
