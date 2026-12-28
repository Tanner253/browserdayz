// Big things that stand through one another, through a fence or through a house's wall, by the boxes their models fill as
// they are set down. The owner, 2026-12-28, of a container through the plant's fence: "clipping in walls".
//   npx tsx src/dev/crossing.ts [least depth, m: 0.15] [kinds,comma]

import fs from 'node:fs';
import { assets } from '../core/assets';
import { physics } from '../core/physics';
import { Buildings } from '../world/buildings';
import { generateWorld, heightAt, type Instance } from '../world/worldgen';
import * as THREE from 'three';
import { FENCES } from '../sim/priozerny-things';
import { BUILDING_FOOTPRINT } from '../world/worldgen/layout';

/** what lies loose, grows, is a heap things are meant to lie against, or stands over other things with room under it */
const LOOSE = /tree|pine|fir|birch|bush|fern|grass|reed|rock|boulder|stone|stump|trunk|branch|shrub|plant|moss|mushroom|debris|rubble|trash|paper|pumpkin|root|cliff|log_pile|leaf|weed|flower|nettle|dandelion|wire|cable|rug|carpet|mine_timber|overhead_crane|radar_dome/i;
/** what stands in a line and nothing big is to stand through */
const LINE = /fence|wall|barrier|gate|hedge|railing/i;

export interface Standing { it: Instance; hx: number; hz: number; x: number; z: number; y0: number; y1: number; c: number; s: number }
export function standing(it: Instance): Standing | null {
  // (a pole is its foot: its arm is out over whatever stands by it)
  const m = it.kind === 'lamp_pole' ? { min: [-0.15, 0, -0.15], max: [0.15, 8, 0.15] } : (assets.manifest.models as Record<string, { min: number[]; max: number[] }>)[it.kind.split(/[#@]/)[0]];
  if (!m || it.tipped) return null;
  const c = Math.cos(it.rot), s = Math.sin(it.rot), k = it.scale, mx = ((m.min[0] + m.max[0]) / 2) * k, mz = ((m.min[2] + m.max[2]) / 2) * k;
  return { it, hx: ((m.max[0] - m.min[0]) / 2) * k, hz: ((m.max[2] - m.min[2]) / 2) * k, x: it.x + mx * c + mz * s, z: it.z - mx * s + mz * c, y0: it.y + m.min[1] * k, y1: it.y + m.max[1] * k, c, s };
}
/** how far one box is into another seen from above (the least it would have to be moved), 0 where they are clear */
export function depth(p: Omit<Standing, 'it'>, q: Omit<Standing, 'it'>): number {
  const dx = q.x - p.x, dz = q.z - p.z;
  let least = Infinity;
  for (const [ax, az] of [[p.c, -p.s], [p.s, p.c], [q.c, -q.s], [q.s, q.c]]) {
    const r = (o: Omit<Standing, 'it'>) => o.hx * Math.abs(o.c * ax - o.s * az) + o.hz * Math.abs(o.s * ax + o.c * az), gap = r(p) + r(q) - Math.abs(dx * ax + dz * az);
    if (gap <= 0) return 0;
    least = Math.min(least, gap);
  }
  return least;
}

if (process.argv[1]?.endsWith('crossing.ts')) {
  assets.manifest = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
  await physics.init();
  const world = generateWorld();
  const houses = new Buildings(world, null as never);
  houses.plan();
  const least = Number(process.argv[2] ?? 0.15), only = process.argv[3]?.split(',');
  const all = world.props.map(standing).filter((q): q is Standing => !!q && !LOOSE.test(q.it.kind) && q.y1 - q.y0 > 0.5 && (LINE.test(q.it.kind) || Math.max(q.hx, q.hz) > 0.55));
  // (a town's walls of slabs, each slab that still stands: see planSlabs in src/world/buildings.ts)
  const slabs: Omit<Standing, 'it'>[] = [];
  for (const { a, b, gone = [] } of world.slabs ?? []) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 2.5)), w = len / n, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    for (let k = 0; k < n; k++) if (!gone.includes(k)) {
      const x = a[0] + dx * w * (k + 0.5), z = a[1] + dz * w * (k + 0.5), y = heightAt(world.heights, x, z);
      slabs.push({ hx: w / 2, hz: 0.17, x, z, y0: y, y1: y + 2.4, c: dx, s: -dz });
    }
  }
  // (and Priozerny's fences, which that town makes for itself: src/world/priozerny/yard.ts)
  for (const { line, gates = [] } of FENCES) for (let i = 0, s = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len)), w = len / n, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    for (let k = 0; k < n; k++) {
      const x = a[0] + dx * w * (k + 0.5), z = a[1] + dz * w * (k + 0.5), y = heightAt(world.heights, x, z);
      if (!gates.some(([at, wide]) => Math.abs(s + w * (k + 0.5) - at) < wide / 2 + w / 2)) slabs.push({ hx: w / 2, hz: 0.12, x, z, y0: y, y1: y + 1, c: dx, s: -dz });
    }
    s += len;
  }
  const said: { d: number; line: string; key: string }[] = [], CELL = 12, grid = new Map<string, Standing[]>();
  for (const q of all) (grid.get(`${Math.floor(q.x / CELL)},${Math.floor(q.z / CELL)}`) ?? grid.set(`${Math.floor(q.x / CELL)},${Math.floor(q.z / CELL)}`, []).get(`${Math.floor(q.x / CELL)},${Math.floor(q.z / CELL)}`)!).push(q);
  const say = (q: Standing) => `${q.it.kind} (${q.it.x.toFixed(1)}, ${q.it.y.toFixed(1)}, ${q.it.z.toFixed(1)})`;
  for (const p of all) {
    if (only && !only.includes(p.it.kind)) continue;
    const gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
    for (let i = gx - 1; i <= gx + 1; i++) for (let k = gz - 1; k <= gz + 1; k++) for (const q of grid.get(`${i},${k}`) ?? []) {
      if (p === q) continue;
      // (a fence's lengths join, and a fence is said of from the big thing's side)
      if (LINE.test(p.it.kind) || (!LINE.test(q.it.kind) && (p.it.x > q.it.x || (p.it.x === q.it.x && p.it.z > q.it.z)))) continue;
      if (Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) < 0.15) continue;
      const d = depth(p, q);
      if (d >= least) said.push({ d, key: `${p.it.kind} x ${q.it.kind}`, line: `${d.toFixed(2)}  ${say(p)} into ${say(q)}` });
    }
    for (const q of slabs) {
      if (Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 14 || Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) < 0.15) continue;
      const d = depth(p, q);
      if (d >= least) said.push({ d, key: `${p.it.kind} x slab wall`, line: `${d.toFixed(2)}  ${say(p)} into the slab at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}` });
    }
    // (a house's own furniture is drawn from near only: it is indoors)
    if (!p.it.far || p.it.far > 100) for (const b of world.buildings) {
      if (Math.abs(b.x - p.x) + Math.abs(b.z - p.z) > 60) continue;
      const [w, dd] = BUILDING_FOOTPRINT[b.type], house = { hx: w / 2, hz: dd / 2, x: b.x, z: b.z, y0: b.floorY - 1, y1: b.floorY + 3, c: Math.cos(b.rot), s: Math.sin(b.rot) };
      if (Math.min(p.y1, house.y1) - Math.max(p.y0, house.y0) < 0.3) continue;
      const d = depth(p, house), inside = d >= 2 * Math.min(p.hx, p.hz);
      if (d >= least && !inside) said.push({ d, key: `${p.it.kind} x house`, line: `${d.toFixed(2)}  ${say(p)} into ${b.type} ${b.id}` });
    }
  }
  // What stands in the way of a door out of doors: a body's width of the doorway, a step deep (the owner, 2026-12-28, of a
  // car under its cover behind Kamenka's baker: "car blocking path").
  const indoors = (x: number, z: number) => world.buildings.some((b) => { const [w, d] = BUILDING_FOOTPRINT[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < w / 2 - 0.05 && Math.abs(dx * s + dz * c) < d / 2 - 0.05; });
  const solid = all.filter((q) => !LINE.test(q.it.kind) || /barrier|sandbag/.test(q.it.kind));
  for (const d of houses.doorSpecs) {
    const m = new THREE.Vector3(d.w / 2, 0, 0).applyMatrix4(d.m), u = new THREE.Vector3(1, 0, 0).transformDirection(d.m), n = new THREE.Vector3(0, 0, 1).transformDirection(d.m);
    for (const side of [1, -1]) {
      const x = m.x + n.x * side * 0.75, z = m.z + n.z * side * 0.75;
      if (indoors(x, z)) continue;
      const way = { hx: 0.32, hz: 0.5, x, z, y0: m.y + 0.2, y1: m.y + 1.6, c: u.x, s: -u.z };
      for (const q of solid) if (Math.abs(q.x - x) + Math.abs(q.z - z) < 12 && Math.min(q.y1, way.y1) - Math.max(q.y0, way.y0) > 0.15 && !d.id.startsWith('container') && depth(q, way) > 0) said.push({ d: depth(q, way), key: 'before a door', line: `${depth(q, way).toFixed(2)}  ${say(q)} before ${d.id}` });
    }
  }
  const by = new Map<string, typeof said>();
  for (const s of said) by.set(s.key, [...(by.get(s.key) ?? []), s]);
  for (const [key, list] of [...by].sort((a, b) => Math.max(...b[1].map((s) => s.d)) - Math.max(...a[1].map((s) => s.d)))) {
    console.log(`${key}: ${list.length}`);
    for (const s of list.sort((a, b) => b.d - a.d).slice(0, only ? 60 : key === 'before a door' ? 99 : 6)) console.log(`   ${s.line}`);
  }
  console.log(`${said.length} crossings ${least} m deep or more, of ${all.length} things`);
}
