// Dust, chips and sparks share the existing billboard pool.
import * as THREE from 'three';
import { physics, SOLID_GROUPS } from '../core/physics';

/** how a particle is drawn: a soft puff as it was, dust with a lit side that tears as it thins, or a tumbling piece of something */
export type Drawn = 'puff' | 'dust' | 'chip';
export interface Bit {
  p: THREE.Vector3;
  v?: THREE.Vector3;
  max?: number;
  size?: number;
  grow?: number;
  color?: THREE.Color;
  alpha?: number;
  gravity?: number;
  drag?: number;
  additive?: boolean;
  soft?: number;
  drawn?: Drawn;
  /** seconds of its flight seen as one streak (sparks, drops, the first rush of dust) */
  shutter?: number;
  /** Aspect ratio. Negative values carry a skirt's height or a spark's bounce time. */
  long?: number;
  /** 0 to 1: how far the wind has it, once its own speed is spent */
  wind?: number;
}

interface Kind {
  /** the dust it makes, and how much of it, how fast it leaves, how long it hangs */
  dust: number;
  puffs: number;
  speed: number;
  wide: number;
  hang: number;
  thick: number;
  /** what flies: how many, their colours, how big, how long for their width, how fast */
  bits: number;
  of: number[];
  big: number;
  long?: number;
  fling: number;
  sparks?: number;
  /** ground: it goes up more than off, and spreads along it */
  ground?: boolean;
  /** a face: what is loosened runs down it */
  runs?: boolean;
}

// (greyer than the sand it comes off: in a low sun the same colour stood up from it as orange smoke)
const SAND: Kind = { dust: 0xc6b69a, puffs: 9, speed: 3.1, wide: 0.7, hang: 1.6, thick: 0.78, bits: 14, of: [0xa98f68, 0xc9b48c, 0x857050], big: 0.015, fling: 3.6, ground: true };
const KINDS: Record<string, Kind> = {
  sand: SAND,
  dirt: { ...SAND, dust: 0x887a64, puffs: 5, speed: 2.4, thick: 0.46, bits: 18, of: [0x4c3a28, 0x6b553c, 0x35291d], big: 0.022, fling: 3.2 },
  gravel: { ...SAND, dust: 0xa99a82, puffs: 5, speed: 2.6, bits: 17, of: [0x8d8576, 0x6e675b, 0xa89f8e], big: 0.016, fling: 4, sparks: 1 },
  grass: { dust: 0x8d7a5c, puffs: 6, speed: 1.9, wide: 0.46, hang: 0.9, thick: 0.46, bits: 17, of: [0x3d2f20, 0x55692e, 0x46361f, 0x6d7f3a], big: 0.022, long: 2.2, fling: 3.1, ground: true },
  foliage: { dust: 0x5e6b3e, puffs: 2, speed: 0.8, wide: 0.3, hang: 0.6, thick: 0.2, bits: 9, of: [0x5d7434, 0x4a5a30, 0x7d8a48], big: 0.02, long: 2, fling: 1.6 },
  plaster: { dust: 0xd8cfbf, puffs: 6, speed: 2.6, wide: 0.5, hang: 1.3, thick: 0.74, bits: 15, of: [0xcfc6b6, 0xe2dbce, 0x94836e], big: 0.021, fling: 2.8, runs: true },
  concrete: { dust: 0xbab4a9, puffs: 5, speed: 2.9, wide: 0.44, hang: 1.2, thick: 0.64, bits: 13, of: [0xa29d93, 0x7f7b73, 0xc0bbb0], big: 0.018, fling: 3.6, sparks: 3, runs: true },
  rock: { dust: 0xa59c8d, puffs: 5, speed: 2.8, wide: 0.4, hang: 1.1, thick: 0.5, bits: 13, of: [0x837b6f, 0x635d54, 0xa39a8b], big: 0.016, fling: 4, sparks: 5 },
  asphalt: { dust: 0x77736d, puffs: 4, speed: 2.2, wide: 0.36, hang: 0.9, thick: 0.42, bits: 14, of: [0x35332f, 0x55524c, 0x6f6b63], big: 0.013, fling: 3.4, sparks: 2, ground: true },
  wood: { dust: 0xc7a97c, puffs: 3, speed: 1.7, wide: 0.28, hang: 0.8, thick: 0.4, bits: 15, of: [0xd9bb88, 0xa97e4e, 0xe5cfa4], big: 0.009, long: 6.8, fling: 4.1 },
  cloth: { dust: 0x9b9382, puffs: 3, speed: 1.1, wide: 0.24, hang: 0.8, thick: 0.3, bits: 5, of: [0x8a8272, 0x5d574b], big: 0.008, long: 4, fling: 1.5 },
  metal: { dust: 0x8c8c8c, puffs: 2, speed: 1.5, wide: 0.2, hang: 0.84, thick: 0.39, bits: 3, of: [0x55565a, 0x8d8f94], big: 0.009, long: 2, fling: 3, sparks: 8 },
  glass: { dust: 0xdfe6e6, puffs: 2, speed: 1.2, wide: 0.2, hang: 0.5, thick: 0.22, bits: 16, of: [0xcfe0e0, 0xf2ffff, 0x9fb5b5], big: 0.013, long: 1.8, fling: 2.6 },
  // (a round into water throws a short white column of it, and it falls back)
  water: { dust: 0xdde6ea, puffs: 7, speed: 3.4, wide: 0.3, hang: 0.62, thick: 0.8, bits: 18, of: [0xe6eef0, 0xbccad0, 0xf4f8f8], big: 0.017, fling: 3.4 },
  snow: { dust: 0xeef2f6, puffs: 6, speed: 2.5, wide: 0.5, hang: 1.3, thick: 0.6, bits: 14, of: [0xf4f8fb, 0xd5dee6], big: 0.014, fling: 2.8, ground: true },
};
const PLAIN = KINDS.concrete;

const r = Math.random;
const down = new THREE.Vector3(0, -1, 0);

/** A local frame keeps the spray attached to sloping ground and oblique walls. */
export function strike(spawn: (b: Bit) => void, what: string, at: THREE.Vector3, n: THREE.Vector3, far: number) {
  const k = KINDS[what] ?? PLAIN;
  const dust = new THREE.Color(k.dust);
  const big = Math.min(1.7, 1 + Math.max(0, far - 16) / 95);
  const few = far > 70 ? 0 : far > 30 ? 0.4 : 1;
  const soil = what === 'grass' || what === 'dirt';
  const right = new THREE.Vector3();
  if (Math.abs(n.y) < 0.96) right.crossVectors(n, down).normalize();
  else right.set(0, -n.z, n.y).normalize();
  const up = new THREE.Vector3().crossVectors(n, right);
  const turn = r() * Math.PI * 2;
  const spray = (i: number, speed: number, spread: number) => {
    const a = turn + 2.4 * i + 0.62 * (r() - 0.5);
    return n.clone().multiplyScalar(speed).addScaledVector(right, spread * Math.cos(a)).addScaledVector(up, spread * Math.sin(a));
  };
  const origin = at.clone().addScaledVector(n, 0.027);
  const colour = (gain: number) => dust.clone().multiplyScalar(gain);

  // The first rush: a leading one and shorter ones round it, each its own length and lean, soft enough to run together.
  // (Two of a kind, thin and pale with a grain drawn out along them, were ears of wheat stuck in a wall; in grass, straws;
  // and four as strong as each other, a flower on it. The cloud behind them is the strike, and they are its edge.)
  for (let i = 0; i < 4; i++) {
    const speed = k.speed * (4.4 - i * 0.85 + (r() - 0.5) * 1.3);
    spawn({
      p: origin, v: spray(k.runs ? r() * 1.1 : i, speed, speed * (0.05 + (k.runs ? 0.22 * r() : 0.17) * i * (0.6 + r() * 0.7))), max: 0.15 + r() * 0.09,
      size: (0.058 + 0.034 * r()) * big, grow: k.wide * 0.34 * big, color: colour(soil ? 0.5 : i ? 0.8 : 1.02),
      alpha: Math.min(1, k.thick * (i ? 0.62 : 0.9)), drag: 11.5, drawn: 'dust', shutter: 0.03, long: 2.55 + r() * 0.6,
    });
  }
  // Faster parcels break out around the lip. The foot holds the darker soil.
  for (let i = 0; i < k.puffs; i++) {
    const t = (i + r() * 0.55) / k.puffs;
    const speed = k.speed * (0.34 + 1.53 * t);
    // (off a wall, looked at along the shot, five alike and evenly round were a flower: there each goes its own way and
    // far or hardly at all, is big or small, and is not drawn out along its way)
    const own = k.runs ? 0.55 + 0.95 * r() : 1;
    const spread = speed * (k.runs ? 0.06 + 0.95 * r() * r() : 0.18 + 0.48 * r());
    spawn({
      p: origin, v: spray(k.runs ? i + 1.6 * r() : i + 1, speed, spread), max: k.hang * (0.76 + 0.35 * r()),
      size: (0.1 - 0.045 * t) * big * own, grow: k.wide * (0.62 + 0.52 * t + 0.22 * r()) * big * own,
      color: colour((soil ? 0.29 : 0.65) + 0.52 * t), alpha: k.thick * (1.13 - 0.43 * t) * (what === 'metal' ? 1.35 : 1),
      gravity: what === 'water' ? 7 : k.ground ? 0.57 : 0.24, drag: what === 'water' ? 2.6 : 5.1, soft: 0.012 + 0.06 * t,
      drawn: 'dust', shutter: k.runs ? 0.02 : 0.058, long: k.runs ? 1 + 0.25 * r() : 1.18 + 0.57 * r(), wind: 0.82 + r() * 0.18,
    });
  }
  // (and one cloud in the middle of them that they are the edge of)
  if (k.runs) spawn({
    p: origin, v: spray(r() * 3, k.speed * 0.5, 0.12), max: k.hang * 0.85, size: 0.12 * big, grow: k.wide * 1.05 * big,
    color: colour(0.86), alpha: k.thick * 0.9, gravity: 0.2, drag: 5, soft: 0.05, drawn: 'dust', wind: 0.9,
  });
  if (k.ground) for (let i = 0; i < 4; i++) {
    const v = spray(i, 0, 1.05 + r() * 1.56);
    // With level travel the shader knows the contact height without a depth read.
    const flat = n.y > 0.97;
    if (flat) v.y = 0;
    spawn({
      p: at.clone().addScaledVector(n, 0.048), v, max: 0.6 + r() * 0.39, size: 0.072, grow: k.wide * 0.75,
      color: colour(soil ? 0.48 : 0.86), alpha: k.thick * 0.74, drag: 5, wind: 0.57,
      drawn: 'dust', long: flat ? -0.048 * n.y : 1.28, shutter: 0.047,
    });
  }
  if (k.runs && Math.abs(n.y) < 0.5) for (let i = 0; i < 3; i++) {
    spawn({
      p: origin, v: spray(i, 0.21, r() * 0.48), max: 0.71 + r() * 0.49, size: 0.042, grow: 0.28 + r() * 0.11,
      color: colour(0.81), alpha: k.thick * 0.61, gravity: 1.7, drag: 1.7, drawn: 'dust', soft: 0.11,
      shutter: 0.105, long: 1.53, wind: 0.19,
    });
  }
  for (let i = 0; i < k.bits * few; i++) {
    const heavy = r() * r();
    const speed = k.fling * (0.63 + r() * 0.94 - 0.31 * heavy);
    const v = spray(i, speed, k.fling * (0.17 + 0.71 * r()));
    const c = new THREE.Color(k.of[i % k.of.length]).multiplyScalar((0.74 + r() * 0.4) * (soil ? 0.68 : 1));
    spawn({
      p: origin, v, max: 0.38 + r() * 0.46, size: k.big * (0.69 + heavy * 1.44) * Math.min(1.55, 1 + far * 0.018),
      color: c, gravity: 9.8, drag: 0.53 + r() * 0.62, drawn: 'chip',
      long: k.long ? 1 + (k.long - 1) * (0.51 + r() * 0.74) : 1 + r() * 0.67,
    });
  }

  if (!k.sparks) return;
  // One floor estimate for the fan, never a collision query per spark per frame.
  const steel = what === 'metal';
  const floor = steel && far <= 30 && n.y < 0.95 && physics.world
    ? physics.raycast(at.clone().addScaledVector(n, 0.12), down, 3.5, SOLID_GROUPS) : null;
  const drop = n.y >= 0.95 ? 0.027 : floor ? Math.max(0, origin.y - floor.point.y) : Infinity;
  for (let i = 0; i < k.sparks * (few ? 1 : 0.5); i++) {
    const v = spray(i, 1.5 + 3.3 * r(), 2.1 + 4.8 * r());
    const hot = 0.69 + r() * 0.74;
    const hit = (v.y + Math.sqrt(v.y * v.y + 19.6 * drop)) / 9.8;
    // For a bounce the vertex shader adds gravity to the pool's straight path.
    const bounce = steel && hit > 0 && hit < 0.54;
    spawn({
      p: origin, v, max: bounce ? 0.62 : 0.14 + r() * 0.28, size: 0.009 + r() * 0.008,
      color: new THREE.Color(6.1 * hot, 2.34 * hot, 0.43 * hot), additive: true,
      gravity: bounce ? 0 : 9.8, drag: bounce ? 0 : 1.55, shutter: 0.018, long: bounce ? -hit : 0,
    });
  }
}

/** the name a kind of ground goes by here, from what src/world/ground.ts calls it */
export const GROUND: Record<string, string> = { dune: 'sand', beach: 'sand', wet: 'sand', cracked: 'sand', grit: 'sand', canyon: 'rock', rock: 'rock', crag: 'rock', stony: 'gravel', trodden: 'dirt', needle: 'dirt', leaf: 'dirt', moss: 'dirt', earth: 'dirt', lush: 'grass', turf: 'grass', dry: 'grass', edge: 'grass' };
