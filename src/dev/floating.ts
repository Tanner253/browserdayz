// What lies or stands on the open ground with air under it, over every prop on the map: each model's own underside, a
// piece of its length at a time, set down as the game sets it, against the ground under that piece (the owner, 2026-12-28,
// of the last shot of the trailer: "floating log in final shot, need to fix in the game too"). In seconds, with no browser:
//   npx tsx src/dev/floating.ts [over=0.06 m] [a kind: each of them that floats]
import fs from 'node:fs';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { LAID, SEAT, footFor, rest, seat, seatKind, seatedPoint, type Foot } from '../world/seat';
import { BUILDING_FOOTPRINT, generateWorld, heightAt, type Instance } from '../world/worldgen';

const OVER = +(process.argv[2] ?? 0.06), ONE = process.argv[3], CUTS = 12;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const models = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8')).models as Record<string, { url: string }>;
const world = generateWorld(), ground = (x: number, z: number) => heightAt(world.surface, x, z);

type P3 = [number, number, number];
async function points(kind: string): Promise<P3[]> {
  const doc = await io.read('public/' + models[kind.split(/[#@]/)[0]].url), out: P3[] = [], scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const walk = (n: Node) => {
    const m = n.getWorldMatrix();
    for (const prim of n.getMesh()?.listPrimitives() ?? []) {
      const a = prim.getAttribute('POSITION')!;
      for (let i = 0; i < a.getCount(); i++) { const [x, y, z] = a.getElement(i, [0, 0, 0]); out.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]); }
    }
    for (const c of n.listChildren()) walk(c);
  };
  const tops = scene.listChildren();
  for (const n of kind.includes('#') ? [tops[+kind.split('#')[1] % tops.length]] : tops) walk(n);
  return out;
}
/** the lowest point of each piece of a thing's length (a third of its breadth at a time), and what the game seats it by */
interface Under { low: P3[]; long: number; high: number; foot: Foot }
const unders = new Map<string, Under | null>();
async function under(kind: string): Promise<Under | null> {
  const pts = await points(kind);
  if (!pts.length) return null;
  const laid = LAID[kind.split(/[#@]/)[0]];
  if (laid) for (const p of pts) {
    const [cx, sx, cz, sz] = [Math.cos(laid[0]), Math.sin(laid[0]), Math.cos(laid[1]), Math.sin(laid[1])], y = p[1] * cx - p[2] * sx, z = p[1] * sx + p[2] * cx, x = p[0];
    (p[0] = x * cz - y * sz), (p[1] = x * sz + y * cz), (p[2] = z);
  }
  const lo = [0, 1, 2].map((k) => pts.reduce((m, p) => Math.min(m, p[k]), Infinity)), hi = [0, 1, 2].map((k) => pts.reduce((m, p) => Math.max(m, p[k]), -Infinity));
  for (const p of pts) (p[0] -= (lo[0] + hi[0]) / 2), (p[1] -= lo[1]), (p[2] -= (lo[2] + hi[2]) / 2);
  const w = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], a = w[0] > w[2] ? 0 : 2, b = 2 - a, low = new Map<number, P3>();
  for (const p of pts) {
    const k = Math.min(CUTS - 1, Math.floor((p[a] / w[a] + 0.5) * CUTS)) * 3 + Math.min(2, Math.floor((p[b] / w[b] + 0.5) * 3)), q = low.get(k);
    if (!q || p[1] < q[1]) low.set(k, p);
  }
  return { low: [...low.values()], long: Math.max(w[0], w[2]), high: w[1], foot: footFor(kind.split(/[#@]/)[0], pts.flat(), laid ? 0 : Math.max(0, -lo[1])) };
}
/** in a house or under its eaves: what is there stands on a floor */
const inside = (x: number, z: number) => world.buildings.some((b) => { const [w, d] = BUILDING_FOOTPRINT[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < w / 2 + 0.1 && Math.abs(dx * s + dz * c) < d / 2 + 0.1; });
const rows = new Map<string, { n: number; bad: number; worst: number; at: string; own: number }>();
for (const it of [...world.props, ...world.rocks] as Instance[]) {
  const id = it.kind.split(/[#@]/)[0];
  if (!models[id] || (ONE && !ONE.split(',').includes(it.kind))) continue;
  if (!unders.has(it.kind)) unders.set(it.kind, await under(it.kind));
  const u = unders.get(it.kind);
  if (!u || u.long < 0.8 || Math.abs(it.y - heightAt(world.heights, it.x, it.z)) > (ONE ? 0.9 : 0.12) || inside(it.x, it.z)) continue;
  const how = seatKind(id), lean = (how ? seat(ground, it, u.foot, SEAT[how]) : undefined) ?? it.lean ?? rest(ground, (x, z) => heightAt(world.heights, x, z), it, u.foot);
  // (what it stands on: the points within a hand of its lowest; the rest of its underside is the model's own, told apart)
  let worst = -Infinity, own = 0;
  for (const p of u.low) {
    const q = seatedPoint(p, it.rot, it.scale, lean?.[0] ?? 0, lean?.[1] ?? 0), gap = (lean?.[2] ?? it.y) + q[1] - ground(it.x + q[0], it.z + q[2]);
    if (p[1] < 0.06) worst = Math.max(worst, gap);
    else own = Math.max(own, gap);
  }
  const r = rows.get(it.kind) ?? { n: 0, bad: 0, worst: 0, at: '', own: 0 };
  rows.set(it.kind, r);
  r.n++;
  r.own = Math.max(r.own, own);
  if (worst > OVER) r.bad++;
  if (ONE && worst > OVER) console.log(`${it.kind} ${it.x.toFixed(1)}, ${it.z.toFixed(1)}  ${worst.toFixed(2)} m over; ${lean ? `laid ${lean.map((v) => v.toFixed(2))}` : 'as planned'}, its y ${(it.y - heightAt(world.heights, it.x, it.z)).toFixed(3)} from the plan's ground and ${(it.y - ground(it.x, it.z)).toFixed(3)} from what is seen`);
  if (worst > r.worst) (r.worst = worst), (r.at = `${it.x.toFixed(1)}, ${it.z.toFixed(1)}`);
}
console.log('kind                          long  high     n  float  worst     where                 (its own underside clear of the ground)');
for (const [k, r] of [...rows].sort((p, q) => q[1].worst - p[1].worst)) if (r.bad || r.own > 0.35) {
  const u = unders.get(k)!;
  console.log(`${k.padEnd(28)} ${u.long.toFixed(1).padStart(5)} ${u.high.toFixed(1).padStart(5)} ${String(r.n).padStart(5)} ${String(r.bad).padStart(6)} ${r.worst.toFixed(2).padStart(6)}  ${r.at.padEnd(20)} ${r.own.toFixed(2).padStart(8)}`);
}
