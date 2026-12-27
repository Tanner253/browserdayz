// Asphalt ribbon draped over the terrain along the road spline, and past its edge a shoulder over which it crumbles
// into whatever ground it lies on. How it is painted: src/world/road-paint.ts.

import * as THREE from 'three';
import { assets } from '../core/assets';
import type { Atmosphere } from './atmosphere';
import { heightAt, type World } from './worldgen';
import { buildBridges } from './bridge';
import { buildWreck } from './crest';
import { buildDrystone, buildGatehouse } from './gatehouse';
import { roadPaint } from './road-paint';

/** the asphalt is a ribbon laid just above the ground, so the two never fight for the same pixels */
const ROAD_LIFT = 0.035;

/** how far past the asphalt's edge its crumbs and the dust over it are drawn, metres */
const SHOULDER = 1.2;

/** how far off a road's line a place is, on the level */
function nearTo(p: ArrayLike<number>, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 5 < p.length; i += 3) {
    const ax = p[i], az = p[i + 2], dx = p[i + 3] - ax, dz = p[i + 5] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/**
 * How far the road surface stands above the ground under this spot (0 away from the road).
 * The ground is what things collide with: anything set down on the road is raised by this,
 * or a knife dropped there lies under the asphalt.
 */
export function roadLift(world: World, x: number, z: number): number {
  for (const road of [world.road, ...world.roads]) {
    const p = road.points, reach = road.width / 2 + 0.2;
    for (let i = 0; i < p.length / 3 - 1; i++) {
      const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < reach) return ROAD_LIFT + 0.006;
    }
  }
  return 0;
}

export function buildRoad(world: World, atmo: Atmosphere, scene: THREE.Object3D, ready?: (o: THREE.Object3D) => Promise<void>) {
  // (the road, and whatever roads have been laid since: one ribbon each, of the one asphalt)
  let mat: THREE.MeshStandardMaterial | null = null;
  let firstMesh: THREE.Mesh | null = null;
  // the mouths of the side streets: the first and last dozen metres of each
  const mouths = world.roads.filter((r) => (r as { side?: boolean }).side).flatMap((r) => [{ road: r, p: r.points.slice(0, 24) }, { road: r, p: r.points.slice(-24) }]);
  for (const road of [world.road, ...world.roads]) {
  // (the road over a bridge is the bridge's own to draw: there is no ground under it to lay asphalt on)
  if ((road as { bridge?: boolean }).bridge) continue;
  const onAnother = (x: number, z: number) => mouths.some((m) => m.road !== road && Math.abs(m.p[0] - x) + Math.abs(m.p[2] - z) < 40 && nearTo(m.p, x, z) < m.road.width / 2 - 0.5);
  const pts = road.points;
  const n = pts.length / 3;
  const W = road.width - 0.6;
  // A side street's asphalt begins under the edge of the road's (see the village's streets in worldgen): it lies a
  // finger's breadth lower, so that where the two overlap they are not two faces in one plane. And it does not stop
  // dead at its far end: its last metres break up into the gravel, as its edges do.
  const side = !!(road as { side?: boolean }).side;
  const lift = side ? ROAD_LIFT - 0.014 : ROAD_LIFT;
  let whole = 0;
  for (let i = 1; i < n; i++) whole += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 2] - pts[i * 3 - 1]);
  // (and on past the asphalt's edge a shoulder, over which it crumbles into the ground it lies on: blended there, so that
  // it ends in the grass or the sand and not at a line; 2026-12-27, src/world/road-paint.ts)
  const reach = 1 + (2 * SHOULDER) / W;
  const STEPS = [-reach, -(1 + reach) / 2, -1, -0.66, -0.33, 0, 0.33, 0.66, 1, (1 + reach) / 2, reach];
  const ACROSS = STEPS.length - 1;
  const TILE = 5;
  const pos: number[] = [];
  const uv: number[] = [];
  const edge: number[] = [];
  const at: number[] = [];
  const idx: number[] = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[i * 3], z = pts[i * 3 + 2];
    const j0 = Math.max(0, i - 1), j1 = Math.min(n - 1, i + 1);
    const tx = pts[j1 * 3] - pts[j0 * 3], tz = pts[j1 * 3 + 2] - pts[j0 * 3 + 2];
    const tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    if (i > 0) along += Math.hypot(x - pts[(i - 1) * 3], z - pts[(i - 1) * 3 + 2]);
    for (let k = 0; k <= ACROSS; k++) {
      const s = STEPS[k] / 2;
      const px = x + nx * s * W, pz = z + nz * s * W;
      pos.push(px, heightAt(world.heights, px, pz) + lift, pz);
      uv.push((s + 0.5) * (W / TILE), along / TILE);
      // (where another road comes in, no shoulder is laid across its mouth)
      const e = Math.abs(s) * 2, mouth = e > 0.99 && onAnother(px, pz) ? 2 : 0;
      edge.push(Math.max(e, mouth, side ? 1 - (whole - along) / 4.5 : 0));
      at.push(s * W, along);
    }
    if (i < n - 1) {
      for (let k = 0; k < ACROSS; k++) {
        const a = i * (ACROSS + 1) + k, b = a + 1, c = a + ACROSS + 1, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('aRoad', new THREE.Float32BufferAttribute(at, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  if (!mat) {
  const t = assets.pbr('asphalt_02');
  mat = new THREE.MeshStandardMaterial({
    map: t.map,
    normalMap: t.normalMap,
    roughnessMap: t.armMap,
    aoMap: t.armMap,
    roughness: 1,
    metalness: 0,
    color: 0xd8d4cc,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    // (blended, so that its edge can thin away; it keeps its depth, for the marks and the shade laid on it after)
    transparent: true,
    depthWrite: true,
  });
  const paint = roadPaint();
  atmo.register(mat, paint.patch, paint.key);
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'road';
  // (after all that is solid and before water, glass and marks; a side street before the road it runs in under)
  mesh.renderOrder = side ? -6 : -5;
  scene.add(mesh);
  firstMesh ??= mesh;
  }
  // and the bridges the road goes over: their decks, piers and railings, and what is solid of them
  buildBridges(world, atmo, scene);
  // and the ruined gatehouse the mountain road stops at
  if (world.gatehouse) buildGatehouse(world.gatehouse, atmo, scene);
  // and what stands on the crest over it: the old village's low walls, and the helicopter behind the fort
  buildDrystone(world.walls, atmo, scene);
  buildWreck(world, scene, ready);
  return firstMesh!;
}
