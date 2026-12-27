// What a round throws up, by what it strikes. Every kind of ground and wall answered with the same six round grey puffs
// (2026-12-27); here sand goes up in a thin fast column and rains back, plaster bursts pale and runs down the wall,
// wood gives splinters, steel a fan of sparks. Drawn by the pool of particles in effects.ts: nothing here is a mesh.

import * as THREE from 'three';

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
  /** a piece this many times as long as it is wide (splinters, blades of grass) */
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

const SAND: Kind = { dust: 0xd3bd97, puffs: 9, speed: 3.1, wide: 0.7, hang: 1.6, thick: 0.62, bits: 24, of: [0xa98f68, 0xc9b48c, 0x857050], big: 0.015, fling: 3.6, ground: true };
const KINDS: Record<string, Kind> = {
  sand: SAND,
  dirt: { ...SAND, dust: 0x8d7759, puffs: 5, speed: 2.4, thick: 0.46, bits: 20, of: [0x4c3a28, 0x6b553c, 0x35291d], big: 0.022, fling: 3.2 },
  gravel: { ...SAND, dust: 0xa99a82, puffs: 5, speed: 2.6, bits: 18, of: [0x8d8576, 0x6e675b, 0xa89f8e], big: 0.016, fling: 4, sparks: 1 },
  grass: { dust: 0x8d7a5c, puffs: 6, speed: 1.9, wide: 0.46, hang: 0.9, thick: 0.46, bits: 18, of: [0x3d2f20, 0x55692e, 0x46361f, 0x6d7f3a], big: 0.022, long: 2.2, fling: 3.1, ground: true },
  foliage: { dust: 0x5e6b3e, puffs: 2, speed: 0.8, wide: 0.3, hang: 0.6, thick: 0.2, bits: 9, of: [0x5d7434, 0x4a5a30, 0x7d8a48], big: 0.02, long: 2, fling: 1.6 },
  plaster: { dust: 0xd8cfbf, puffs: 6, speed: 2.6, wide: 0.5, hang: 1.3, thick: 0.62, bits: 15, of: [0xcfc6b6, 0xe2dbce, 0x94836e], big: 0.021, fling: 2.8, runs: true },
  concrete: { dust: 0xbab4a9, puffs: 5, speed: 2.9, wide: 0.44, hang: 1.2, thick: 0.56, bits: 13, of: [0xa29d93, 0x7f7b73, 0xc0bbb0], big: 0.018, fling: 3.6, sparks: 3, runs: true },
  rock: { dust: 0xa59c8d, puffs: 5, speed: 2.8, wide: 0.4, hang: 1.1, thick: 0.5, bits: 13, of: [0x837b6f, 0x635d54, 0xa39a8b], big: 0.016, fling: 4, sparks: 5 },
  asphalt: { dust: 0x77736d, puffs: 4, speed: 2.2, wide: 0.36, hang: 0.9, thick: 0.42, bits: 14, of: [0x35332f, 0x55524c, 0x6f6b63], big: 0.013, fling: 3.4, sparks: 2, ground: true },
  wood: { dust: 0xc7a97c, puffs: 3, speed: 1.7, wide: 0.28, hang: 0.8, thick: 0.4, bits: 15, of: [0xd9bb88, 0xa97e4e, 0xe5cfa4], big: 0.0075, long: 5.5, fling: 3 },
  cloth: { dust: 0x9b9382, puffs: 3, speed: 1.1, wide: 0.24, hang: 0.8, thick: 0.3, bits: 5, of: [0x8a8272, 0x5d574b], big: 0.008, long: 4, fling: 1.5 },
  metal: { dust: 0x8c8c8c, puffs: 2, speed: 1.5, wide: 0.2, hang: 0.5, thick: 0.26, bits: 3, of: [0x55565a, 0x8d8f94], big: 0.009, long: 2, fling: 3, sparks: 17 },
  glass: { dust: 0xdfe6e6, puffs: 2, speed: 1.2, wide: 0.2, hang: 0.5, thick: 0.22, bits: 16, of: [0xcfe0e0, 0xf2ffff, 0x9fb5b5], big: 0.013, long: 1.8, fling: 2.6 },
  snow: { dust: 0xeef2f6, puffs: 6, speed: 2.5, wide: 0.5, hang: 1.3, thick: 0.6, bits: 14, of: [0xf4f8fb, 0xd5dee6], big: 0.014, fling: 2.8, ground: true },
};
const PLAIN = KINDS.concrete;

const r = Math.random;
const any = (k: number) => new THREE.Vector3((r() - 0.5) * k, (r() - 0.5) * k, (r() - 0.5) * k);
/** a spark: seen as the streak it makes in a sixtieth of a second */
const HOT = [4.6, 2.3, 0.7] as const;

/**
 * One round into `what`, at `at` with the face's `n` toward whoever looks. `far` metres off: beyond a stone's throw the
 * crumbs are under a pixel, and are not made; the dust is a little bigger, so that where one is hitting can be seen.
 */
export function strike(spawn: (b: Bit) => void, what: string, at: THREE.Vector3, n: THREE.Vector3, far: number) {
  const k = KINDS[what] ?? PLAIN, dust = new THREE.Color(k.dust), big = Math.min(1.7, 1 + Math.max(0, far - 25) / 90), few = far > 70 ? 0 : far > 30 ? 0.4 : 1;
  // (off the ground it goes up, whatever the slope; off a wall straight out)
  const out = k.ground ? n.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.55, 0)).normalize() : n;
  const lean = any(0.5);
  // the first rush: thin, fast, gone in a third of a second
  for (let i = 0; i < 3; i++) {
    spawn({ p: at.clone().addScaledVector(n, 0.03), v: out.clone().add(lean.clone().multiplyScalar(0.5)).add(any(0.28)).multiplyScalar(k.speed * (1.9 + r() * 1.7)), max: 0.24 + r() * 0.18, size: 0.05 * big, grow: k.wide * 0.55 * big, color: dust.clone().multiplyScalar(1.05), alpha: Math.min(1, k.thick * 1.5), gravity: 0, drag: 7.5, drawn: 'dust', shutter: 0.03 });
  }
  // the body of it, which stands, tears and goes off with the wind
  for (let i = 0; i < k.puffs; i++) {
    const up = r();
    spawn({ p: at.clone().addScaledVector(n, 0.05), v: out.clone().add(lean).add(any(0.7)).multiplyScalar(k.speed * (0.35 + up)), max: k.hang * (0.55 + r() * 0.65), size: 0.07 * big, grow: k.wide * (0.7 + r() * 0.7) * big, color: dust.clone().multiplyScalar(0.9 + r() * 0.2), alpha: k.thick, gravity: k.ground ? 0.35 : 0.1, drag: 3.6, drawn: 'dust', wind: 0.7 + r() * 0.3 });
  }
  // along the ground as well, low; or down the face
  if (k.ground) for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    spawn({ p: at.clone().addScaledVector(n, 0.04), v: new THREE.Vector3(Math.cos(a), 0.12, Math.sin(a)).multiplyScalar(0.9 + r() * 0.9), max: 0.55 + r() * 0.4, size: 0.06, grow: k.wide * 0.7, color: dust.clone(), alpha: k.thick * 0.6, gravity: 0, drag: 4.5, drawn: 'dust', wind: 0.5 });
  }
  if (k.runs && Math.abs(n.y) < 0.5) for (let i = 0; i < 3; i++) {
    spawn({ p: at.clone().addScaledVector(n, 0.03), v: n.clone().multiplyScalar(0.16).add(any(0.12)), max: 0.8 + r() * 0.6, size: 0.05, grow: 0.2 + r() * 0.12, color: dust.clone(), alpha: k.thick * 0.6, gravity: 1.1, drag: 1.6, drawn: 'dust', soft: 0.12 });
  }
  // what is broken off
  for (let i = 0; i < k.bits * few; i++) {
    const c = new THREE.Color(k.of[i % k.of.length]).multiplyScalar(0.8 + r() * 0.4);
    spawn({ p: at.clone().addScaledVector(n, 0.02), v: out.clone().multiplyScalar(k.fling * (0.3 + r())).add(any(k.fling * 0.95)), max: 0.45 + r() * 0.55, size: k.big * (0.45 + r() * r() * 1.8), color: c, alpha: 1, gravity: 9.8, drag: 0.5, drawn: 'chip', long: k.long ? 1 + (k.long - 1) * (0.4 + r() * 0.8) : 1 });
  }
  for (let i = 0; i < (k.sparks ?? 0) * (few ? 1 : 0.5); i++) {
    const hot = 0.5 + r() * 0.9;
    spawn({ p: at.clone().addScaledVector(n, 0.01), v: n.clone().multiplyScalar(2 + r() * 3).add(any(9)), max: 0.1 + r() * r() * 0.45, size: 0.006 + r() * 0.006, color: new THREE.Color(HOT[0] * hot, HOT[1] * hot, HOT[2] * hot), alpha: 1, gravity: 9.8, drag: 1.4, additive: true, shutter: 0.02 });
  }
}

/** the name a kind of ground goes by here, from what src/world/ground.ts calls it */
export const GROUND: Record<string, string> = { dune: 'sand', beach: 'sand', wet: 'sand', cracked: 'sand', grit: 'sand', canyon: 'rock', rock: 'rock', crag: 'rock', stony: 'gravel', trodden: 'dirt', needle: 'dirt', leaf: 'dirt', moss: 'dirt', earth: 'dirt', lush: 'grass', turf: 'grass', dry: 'grass', edge: 'grass' };
