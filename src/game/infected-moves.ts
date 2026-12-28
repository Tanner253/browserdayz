// How the infected move: motion capture from Higgsfield's library (the owner, 2026-10-25: "our zombies animations and
// rigging is subject to be redone now as well"), made a sick body's (the owner, 2026-12-27: "they run to 'normal' and not
// like zombies would run"): scripts/mocap-infected.mjs, public/assets/characters/moves-infected.glb. Each kind has a few
// walks, runs and ways of standing, and each one of them takes one of each by its number, so that a crowd never moves as
// one; and of the blows, those its kind throws, oftener the ones written oftener. Every game picks the same.
// What plays them is src/game/avatar/husk.ts.

import type * as THREE from 'three';
import { assets } from '../core/assets';
import { blowOf } from '../sim/infected-blows';
import { roll, type InfectedKind } from './infected-kinds';
import TABLE from './infected-moves.json';

export const INFECTED_MOVE_FILE = 'assets/characters/moves-infected.glb';
let lib: Promise<Map<string, THREE.AnimationClip>> | null = null;
const infectedClips = () => (lib ??= assets.loadGLTF(INFECTED_MOVE_FILE).then((g) => new Map(g.animations.map((c) => [c.name, c]))));

export type HuskMove = keyof typeof TABLE;
interface Row { dur: number; pace?: number; strides?: number; trips?: number[][]; rest?: number[]; lands?: number }
/** a movement's own figures: how long it is, and a gait's pace, strides and which of them it stumbles in; a fall's end, metres ahead and to the left */
export const HUSK = TABLE as Record<HuskMove, Row>;

const S = ['zSwipeL', 'zSwipeR'] as const, C = ['zCuffL', 'zCuffR'] as const;
const KIND_MOVES: Record<InfectedKind, { walk: HuskMove[]; run: HuskMove[]; idle: HuskMove[]; blow: HuskMove[] }> = {
  villager: { walk: ['zUnsteady', 'zMonster', 'zLimp', 'zInjured'], run: ['zRage', 'zGrasp', 'zLope', 'zClutch'], idle: ['zSlump', 'zLean', 'zBowed'], blow: [...S, ...C, 'zClub', 'zBite', 'zBite', 'zTackle'] },
  babushka: { walk: ['zLimp2', 'zUnsteady', 'zInjured'], run: ['zHobble', 'zClutch'], idle: ['zBowed', 'zSlump'], blow: [...C, 'zBite', 'zBite', ...S, 'zTackle'] },
  oldman: { walk: ['zLimp2', 'zInjured', 'zMummy'], run: ['zHobble', 'zLope'], idle: ['zBowed', 'zLean'], blow: [...C, 'zBite', 'zFling', ...S, 'zTackle'] },
  worker: { walk: ['zLimp2', 'zMonster', 'zLimp'], run: ['zLope', 'zStampede', 'zGrasp'], idle: ['zLean', 'zSlump'], blow: ['zClub', 'zClub', ...S, 'zFling', 'zBite', ...C, 'zTackle'] },
  conscript: { walk: ['zMonster', 'zLimp', 'zUnsteady'], run: ['zRage', 'zStampede', 'zLope'], idle: ['zSlump', 'zLean'], blow: ['zClub', ...S, 'zFling', ...C, 'zBite', 'zTackle', 'zTackle'] },
  militia: { walk: ['zLimp', 'zUnsteady', 'zMonster'], run: ['zGrasp', 'zRage'], idle: ['zLean', 'zSlump'], blow: [...S, 'zClub', ...C, 'zBite', 'zTackle'] },
  patient: { walk: ['zMummy', 'zInjured', 'zLimp2'], run: ['zClutch', 'zScuttle', 'zHobble'], idle: ['zBowed', 'zSlump'], blow: ['zBite', 'zBite', ...C, 'zFling', ...S, 'zTackle'] },
  nurse: { walk: ['zUnsteady', 'zLimp2', 'zMummy'], run: ['zClutch', 'zGrasp', 'zRage'], idle: ['zSlump', 'zLean'], blow: ['zBite', ...C, ...S, 'zFling', 'zTackle'] },
  hazmat: { walk: ['zUnsteady', 'zInjured', 'zMonster'], run: ['zLope', 'zStampede', 'zHobble'], idle: ['zBowed', 'zLean', 'zSlump'], blow: ['zClub', ...S, ...C, 'zBite', 'zTackle'] },
  bloated: { walk: ['zDrag'], run: ['zStampede'], idle: ['zLean'], blow: ['zClub', 'zClub', ...S, 'zBite', ...C] },
  starved: { walk: ['zMonster', 'zMummy'], run: ['zScuttle', 'zRage'], idle: ['zBowed'], blow: ['zBite', 'zFling', 'zTackle', 'zTackle', ...S, ...C] },
  burned: { walk: ['zMummy', 'zUnsteady', 'zInjured'], run: ['zClutch', 'zScuttle'], idle: ['zSlump', 'zBowed'], blow: ['zFling', 'zBite', ...S, 'zClub', ...C, 'zTackle'] },
};
/** how much each is knocked about by what hits it, a man's share being 1 */
const GIVES: Partial<Record<InfectedKind, number>> = { bloated: 0.45, worker: 0.9, babushka: 1.15, oldman: 1.1, nurse: 1.1, patient: 1.1, starved: 1.35 };

export interface InfectedMoves {
  clips: Map<string, THREE.AnimationClip>;
  walk: HuskMove;
  run: HuskMove;
  idle: HuskMove;
  /** its blows, by their numbers in src/sim/infected-blows.ts */
  blows: number[];
  gives: number;
  /** keeps one from swaying, twitching and stepping in time with the next */
  seed: number;
}

/** the `i`th one's movements, of its kind */
export async function infectedMoves(kind: InfectedKind, i: number): Promise<InfectedMoves> {
  const clips = await infectedClips(), m = KIND_MOVES[kind], one = <T>(of: T[], salt: number) => of[Math.floor(roll(i, salt) * of.length)];
  return { clips, walk: one(m.walk, 11), run: one(m.run, 12), idle: one(m.idle, 13), blows: m.blow.map(blowOf), gives: GIVES[kind] ?? 1, seed: (i * 7.31) % 20 };
}
