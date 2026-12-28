// How KAMENKA's houses are counted (2026-12-28). A place for a thing, a door and a fuel drum are each told, on the wire and
// in what the server keeps, by how many come before them on the map; and the old town's twenty-six houses stood in the
// middle of the list. So the new town makes exactly as many of each there as they did: what it has over is put at the very
// end (its doors, its drums) or left out (its plainest places for things), and nothing outside the town has another number.

import { barrelSpots } from '../../sim/barrels';
import { STAYS } from '../../sim/kamenka';
import type { Buildings, LootPoint } from '../buildings';
import type { BuildingPlot, Instance } from '../worldgen';

/** what the old town's houses made: places for things, places on racks' boards, doors, doors of upper floors, fuel drums */
const WAS = { places: 412, racked: 12, doors: 70, added: 75, drums: 12 };
type Doors = Buildings['doorSpecs'];
interface Lists { places: LootPoint[]; racked: LootPoint[]; doors: Doors; added: Doors; props: Instance[] }
export interface Over { doors: Doors; added: Doors; props: Instance[] }

const OURS = /^kam_|^izba\w*_1\d{3}$/;
/** where in the list of buildings the town's block is, and which of its houses come after every other building */
export function kamBlock(list: readonly BuildingPlot[]) {
  const ours = (p: BuildingPlot) => OURS.test(p.id) || STAYS.includes(p.id), first = list.findIndex(ours);
  // (a house of it looked at by itself, src/dev/walls.ts: no block of a town to number)
  if (first < 0 || !list.some((p) => p.type === 'kam_gate')) return null;
  let last = first;
  while (last + 1 < list.length && ours(list[last + 1])) last++;
  const rest: number[] = [];
  for (let i = last + 1; i < list.length; i++) if (ours(list[i])) rest.push(i);
  return { first, last, rest };
}
export const lengths = (l: Lists) => ({ places: l.places.length, racked: l.racked.length, doors: l.doors.length, added: l.added.length, props: l.props.length });

/** what a place is worth keeping: a soldier's, a shop's, a chemist's before one more floor of somebody's bedroom */
const plain = (p: LootPoint) => p.usage.length === 1 && p.usage[0] === 'Town';
function thin(list: LootPoint[], from: number, keep: number) {
  let over = list.length - from - keep;
  if (over < 0) throw new Error(`Kamenka: ${-over} places too few`);
  // (evenly from all of them, and never two running from one house where it can be helped)
  for (const only of [true, false]) {
    const may = list.slice(from).map((_, k) => k + from).filter((k) => !only || plain(list[k])), n = Math.min(over, may.length), gone = new Set<number>();
    for (let k = 0; k < n; k++) gone.add(may[Math.floor(((k + 0.5) * may.length) / n)]);
    const kept = list.slice(from).filter((_, k) => !gone.has(k + from));
    list.splice(from, list.length - from, ...kept);
    over -= gone.size;
    if (over <= 0) return;
  }
}

/** what the town's houses made of each before any was left out (said by test/kamenka.test.ts) */
export let made: Record<keyof typeof WAS, number> | null = null;
/** once every one of the town's houses is laid: as many of each thing left in the lists as the old town's had; the rest given back, to go after everything */
export function settle(l: Lists, was: ReturnType<typeof lengths>): Over {
  made = { places: l.places.length - was.places, racked: l.racked.length - was.racked, doors: l.doors.length - was.doors, added: l.added.length - was.added, drums: barrelSpots(l.props.slice(was.props)).length };
  thin(l.places, was.places, WAS.places);
  thin(l.racked, was.racked, WAS.racked);
  // (whichever list is short of what it had is made up from the other)
  const doors = l.doors.splice(was.doors), added = l.added.splice(was.added);
  if (doors.length + added.length < WAS.doors + WAS.added) throw new Error('Kamenka: too few doors');
  while (doors.length < WAS.doors) doors.push(added.pop()!);
  while (added.length < WAS.added) added.push(doors.pop()!);
  l.doors.push(...doors.splice(0, WAS.doors));
  l.added.push(...added.splice(0, WAS.added));
  const drums = barrelSpots(l.props.slice(was.props)), late = new Set(drums.slice(WAS.drums));
  if (drums.length < WAS.drums) throw new Error(`Kamenka: ${WAS.drums - drums.length} drums too few`);
  l.props.push(...l.props.splice(was.props).filter((q) => !late.has(q)));
  return { doors, added, props: [...late] };
}
