// The brook's stones (2026-12-28, the empty valley): Poly Haven's Namaqualand Stones 01 (CC0), pebbles scanned a
// hand's breadth long. Four of them, each worn rounder still, as a stream leaves them, and made a model of its own a metre long, for a stream's cobbles.
//   node scripts/river-stones.mjs      writes river_stone_a, b, c, e into assets-src/incoming/made/stones
// (then scripts/packs.mjs, tier-now, lods, lean, as any model comes in)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, prune } from '@gltf-transform/functions';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', OUT = 'assets-src/incoming/made/stones', io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(OUT, { recursive: true });
for (const k of ['a', 'b', 'c', 'e']) {
  const d = await io.read(path.join(SRC, 'models/namaqualand_stones_01/namaqualand_stones_01_2k.gltf')), scene = d.getRoot().listScenes()[0];
  for (const n of d.getRoot().listNodes()) if (n.getMesh() && !n.getName().endsWith(`_${k}`)) n.dispose();
  const n = d.getRoot().listNodes().find((q) => q.getMesh()), b = getBounds(n), size = b.max.map((v, i) => v - b.min[i]), s = 1 / Math.max(...size), t = n.getWorldTranslation(), was = n.getWorldScale();
  // (about its own middle, so that a stone sunk by a share of its size is sunk by that share)
  n.setTranslation(t.map((v, i) => (v - (b.max[i] + b.min[i]) / 2) * s)).setScale(was.map((v) => v * s));
  // (near half way to the egg it would be in the end: its faces stay, its corners go)
  const P = n.getMesh().listPrimitives()[0], pos = P.getAttribute('POSITION'), nor = P.getAttribute('NORMAL'), lo = pos.getMin([]), hi = pos.getMax([]), mid = lo.map((v, i) => (v + hi[i]) / 2), half = lo.map((v, i) => (hi[i] - v) / 2), ROUND = 0.45;
  for (let i = 0, p = [], q = []; i < pos.getCount(); i++) {
    pos.getElement(i, p); nor.getElement(i, q);
    const u = p.map((v, k) => (v - mid[k]) / half[k]), L = Math.hypot(...u) || 1, egg = u.map((v) => v / L), m = q.map((v, k) => v * (1 - ROUND) + ROUND * (egg[k] / half[k]) / Math.hypot(...egg.map((e, j) => e / half[j]))), M = Math.hypot(...m) || 1;
    pos.setElement(i, u.map((v, k) => mid[k] + half[k] * (v * (1 - ROUND) + egg[k] * 0.94 * ROUND)));
    nor.setElement(i, m.map((v) => v / M));
  }
  P.setAttribute('TANGENT', null);
  if (!scene.listChildren().includes(n)) scene.addChild(n);
  await d.transform(prune());
  await io.write(`${OUT}/river_stone_${k}.glb`, d);
  console.log(`river_stone_${k}`, size.map((v) => (v * s).toFixed(2)).join(' x '));
}
