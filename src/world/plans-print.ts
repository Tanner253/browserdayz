// A few letters for each kind of building's plan, that change when the plan does. Two things are held to them: the
// server's baked walls (src/sim/walls-print.ts: until 2026-12-27 their print was only of where the buildings stand, and
// nine houses redrawn inside would have left the server with the old walls and nothing said), and what is kept across a
// restart in a house that has been redrawn since (server/replan.ts).
import { RNG } from '../core/noise';
import { blueprint } from './blueprints';
import type { BuildingPlot } from './worldgen';

/** what a plan has that nobody walks into: its paints, its board, what it is for, how its doors were numbered */
const LOOKS = new Set(['ext', 'int', 'floor', 'roof', 'key', 'dress', 'sashes', 'sign', 'usage', 'covered', 'boards', 'bars', 'threw', 'still', 'added', 'join']);

/** @param solid of what stops a body or a round and is fixed: not of what stands in the rooms, nor of the places for things */
export function planPrint(kind: BuildingPlot['type'], solid = false): string {
  // (the bell towers are made by hand and have no plan of this sort: buildings.ts, planTower)
  const s = kind === 'tower' ? kind : JSON.stringify(blueprint(kind, new RNG(1)), (k, v) => (LOOKS.has(k) || (solid && (k === 'furniture' || k === 'loot')) ? undefined : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** every kind that stands on the map, each with its print */
export function plansPrint(buildings: readonly { type: BuildingPlot['type'] }[], solid = false): Record<string, string> {
  return Object.fromEntries([...new Set(buildings.map((b) => b.type))].sort().map((k) => [k, planPrint(k, solid)]));
}
