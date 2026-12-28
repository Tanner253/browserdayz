// Kamenka as it was built again (2026-12-28): what the rest of the map counts by is what it was, one can get about it over
// its roofs, and a car can drive through it.   npx tsx test/kamenka.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWorldData } from '../server/world';
import { KAM_PLOTS, PLANKS, STAYS, houseAt, kamPlot } from '../src/sim/kamenka';
import { KAM, LOWER, LOWER_HALF, STEPS, kamToWorld, onLower, onUpper } from '../src/sim/kamenka-ground';
import { KAM_SIZE, type KamType } from '../src/sim/kamenka-sizes';
import { KAM_TREES, kamThings } from '../src/sim/kamenka-things';
import { made } from '../src/world/kamenka/numbers';
import { kamPlan } from '../src/world/kamenka/plans';
import { generateWorld, heightAt } from '../src/world/worldgen';
import { KAM_FLOOR } from '../src/world/worldgen/kamenka';

let n = 0;
const ok = (name: string, f: () => void) => { f(); n++; console.log('  ok  ' + name); };
const world = generateWorld(), data = buildWorldData(process.cwd()), models = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')).models as Record<string, { min: number[]; max: number[] }>;
const ours = world.buildings.filter((b) => Math.hypot(b.x - KAM.x, b.z - KAM.z) < 130);

ok('each of its houses stands once, where it is said to, and the hospital with its sheds is where it was', () => {
  for (const p of KAM_PLOTS) {
    const [x, z] = kamToWorld(p.u, p.v), at = ours.filter((b) => b.type === p.type && Math.hypot(b.x - x, b.z - z) < 0.01);
    assert.equal(at.length, 1, `${p.type} at ${p.u}, ${p.v}`);
    assert.ok(Math.abs(at[0].floorY - KAM_FLOOR - p.floor) < 1e-6, `${p.type}'s floor`);
  }
  for (const id of [...STAYS, 'hospital_128', 'hospital_wing_129', 'hospital_lobby_130']) assert.ok(ours.some((b) => b.id === id), `${id} is gone`);
  assert.equal(new Set(world.buildings.map((b) => b.id)).size, world.buildings.length, 'two buildings of one name');
});

ok('its houses make enough of all that is told by its number to stand where the old town\'s did', () => {
  // (a place, a door and a drum are told by how many come before: src/world/kamenka/numbers.ts, which throws if one is short)
  assert.ok(made && made.places >= 412 && made.racked >= 12 && made.doors + made.added >= 145 && made.drums >= 12, JSON.stringify(made));
  const of = (...u: string[]) => data.lootPoints.filter((p) => /^kam_/.test(p.building) && u.some((q) => p.usage.includes(q as never))).length;
  assert.ok(of('Police') >= 20 && of('Military') >= 60 && of('Shop') >= 25 && of('Medic') >= 8, `police ${of('Police')}, army ${of('Military')}, shops ${of('Shop')}, chemist ${of('Medic')}`);
  assert.ok(data.lootPoints.filter((p) => /^kam_/.test(p.building)).every((p) => p.usage.includes('East')), 'a place in the town off its rung');
});

ok('each plank lies on both its roofs, or a floor or a window sill of theirs, and no steeper than one can walk', () => {
  for (const { a, b, of } of PLANKS) {
    assert.ok(Math.abs(a[2] - b[2]) / Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4, `the plank from ${a} is steep`);
    for (const type of of) {
      const p = kamPlot(type), bp = kamPlan(type as KamType), deck = p.floor + bp.h + (bp.levels ?? []).reduce((h, l) => h + 0.2 + l.h, 0) + 0.2;
      const end = [a, b].map(([u, v, y]) => { const c = Math.cos(p.turn), s = Math.sin(p.turn), du = u - p.u, dv = v - p.v; return { y, off: Math.max(Math.abs(du * c - dv * s) - p.w / 2, Math.abs(du * s + dv * c) - p.d / 2) }; }).sort((x, y) => x.off - y.off)[0];
      assert.ok(end.off < 0.1 && end.y > deck - 0.05 && end.y < deck + 0.3, `the plank to ${type} ends ${end.off.toFixed(2)} m off it, ${(end.y - deck).toFixed(2)} m over its roof`);
    }
  }
});

ok('a car drives through from end to end, under the gate, and round by the upper street but for the lorry', () => {
  const big = (kind: string, scale = 1) => { const m = models[kind]; return m ? Math.min(m.max[0] - m.min[0], m.max[2] - m.min[2]) * scale / 2 : 0.3; };
  // (its asphalt, all of its width, has nothing on it: 6.5 m)
  for (const t of kamThings()) if (t.y === undefined) assert.ok(Math.abs(onLower(t.u, t.v).d) > LOWER_HALF - 0.35 + Math.min(0.3, big(t.kind)), `${t.kind} at ${t.u.toFixed(1)}, ${t.v.toFixed(1)} is on the road`);
  for (const [kind, u, v] of KAM_TREES) assert.ok(Math.abs(onLower(u, v).d) > 5 && Math.abs(onUpper(u, v).d) > 3 && houseAt(u, v).off > 0.8, `${kind} at ${u}, ${v} is in the way`);
  for (const [u, v] of LOWER) if (Math.abs(v) < 78) for (const d of [-1.6, 0, 1.6]) { const h = houseAt(u + d, v); assert.ok(h.off > 1 || h.p.type === 'kam_gate', `${h.p.type} stands in the road at ${v.toFixed(0)}`); }
  // (and none of it steeper than a car climbs)
  for (let i = 1; i < LOWER.length; i++) { const at = ([u, v]: number[]) => { const [x, z] = kamToWorld(u, v); return heightAt(world.heights, x, z); }; assert.ok(Math.abs(at(LOWER[i]) - at(LOWER[i - 1])) / Math.hypot(LOWER[i][0] - LOWER[i - 1][0], LOWER[i][1] - LOWER[i - 1][1]) < 0.2, `the road is steep at ${LOWER[i][1]}`); }
});

ok('its stairs are stairs a body climbs, and nothing of what lies about is inside a house', () => {
  for (const s of STEPS) { const rise = (s.y1 - s.y0) / Math.round((s.y1 - s.y0) / 0.168); assert.ok(rise < 0.2 && Math.abs(s.u1 - s.u0) / (s.y1 - s.y0) > 1.1, `a stair of ${rise.toFixed(2)} m steps`); }
  for (const t of kamThings()) if (t.y === undefined) assert.ok(houseAt(t.u, t.v).off > 0.15, `${t.kind} at ${t.u.toFixed(1)}, ${t.v.toFixed(1)} is ${(-houseAt(t.u, t.v).off).toFixed(2)} m inside ${houseAt(t.u, t.v).p.type}`);
  for (const t of kamThings()) assert.ok(models[t.kind], `no model ${t.kind}`);
  assert.ok(Object.keys(KAM_SIZE).length >= 29);
});

console.log(`\n${n} checks passed`);
process.exit(0);
