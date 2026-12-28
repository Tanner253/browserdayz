// `?water` on a development build: the water by itself (src/world/water.ts, src/world/ocean.ts), in a small valley with
// a river, a lake, a swamp and a stretch of shore, under the game's own sky, sun and shadows. No world, no server: up in
// seconds, the same picture every time, to work on the look of the water and on what moves it.
//
// By script (window.W; PLAY_NOWAIT=1 assets-src/_wf/me/play.mjs with progress/up/water-page.js):
//   W.cam([x, y, z], [x, y, z], fov)   the eye, and what it looks at (y over the water there)
//   W.at(seconds)                      the water's own clock set, so that two pictures are of the same waves
//   W.run(seconds, each?)              so long gone by at sixty frames a second, `each` called for every one
//   W.stir(x, z, r, h)                 the water dented there
//   W.hour(light, low)                 1 noon, 0 night
// `&coast`: the western beach instead, at its own place on the map and its own slope (what is reckoned from the map's
// middle goes wrong only that far from it: the breakers did, 2026-12-27).

import * as THREE from 'three';
import { Renderer } from '../core/renderer';
import { assets } from '../core/assets';
import { Strips } from '../core/strips';
import { Atmosphere } from '../world/atmosphere';
import { Waterways } from '../world/water';
import { Ocean } from '../world/ocean';
import { behind } from '../world/water-behind';
import { Ripples } from '../world/ripples';
import { waterAt, type Waters } from '../sim/water';

const COAST = new URLSearchParams(location.search).has('coast');
/** the ground's middle, and how high the sea stands */
const MX = COAST ? -3680 : 0, MZ = COAST ? 420 : 0, SEA = COAST ? -16 : -0.02;
const HALF = 200, CELL = 1;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the river's middle at a point along it */
const bend = (x: number) => 14 * Math.sin(x / 38) + 5 * Math.sin(x / 13);
const lakeEdge = (a: number, r: number) => r * (1 + 0.12 * Math.sin(a * 3) + 0.06 * Math.sin(a * 7 + 1));
const ring = (cx: number, cz: number, r: number): [number, number][] => Array.from({ length: 48 }, (_, k) => {
  const a = (k / 48) * Math.PI * 2, q = lakeEdge(a, r) + 5;
  return [cx + Math.cos(a) * q, cz + Math.sin(a) * q];
});
/** the ground: gentle hills, the river's bed, the lake's bowl, the swamp's flat, and the shore falling to the sea in the west */
export const pageGround = (x: number, z: number) => {
  if (COAST) {
    // (a metre down in twenty-eight, the water's line wandering as the map's does, a bar here and there)
    const shore = -3716 + 9 * Math.sin(z / 61) + 4 * Math.sin(z / 23 + 1), off = x - shore;
    return SEA + (off < 0 ? 0.035 * off + 0.32 * Math.exp(-(((off + 26) / 6) ** 2)) * smooth(0.2, 0.9, Math.sin(z / 47)) : 0.035 * Math.min(off, 60)) + 0.012 * Math.sin(x * 0.9 + z * 0.3) * Math.sin(z * 0.7);
  }
  let h = 1.6 + 0.5 * Math.sin(x / 17) * Math.cos(z / 21) + 0.16 * Math.sin(x * 0.9) * Math.sin(z * 0.7) + 0.05 * Math.sin(x * 2.3 + z * 1.7);
  const river = Math.abs(z - bend(x));
  h = h * smooth(4.2, 13, river) + (1 - smooth(4.2, 13, river)) * (-0.15 - 0.85 * (1 - smooth(0, 5, river)) + 0.09 * Math.sin(x * 1.3) * Math.sin(z * 1.9));
  for (const [cx, cz, r, deep] of [[60, 90, 34, 2.6], [60, -90, 30, 0.75]]) {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) / lakeEdge(Math.atan2(dz, dx), r);
    if (d < 1.4) h = h * smooth(0.95, 1.4, d) + (1 - smooth(0.95, 1.4, d)) * (0.18 - deep * (1 - smooth(0.2, 1.05, d)) + 0.05 * Math.sin(x * 1.1) * Math.sin(z * 1.4));
  }
  const shore = -95 + 8 * Math.sin(z / 30);
  if (x < shore + 30) h = Math.min(h, h * smooth(shore - 5, shore + 30, x) + (1 - smooth(shore - 5, shore + 30, x)) * Math.max(-9, (x - shore) * 0.055));
  return h;
};

export async function waterPage() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const r = new Renderer(canvas), Q = new URLSearchParams(location.search);
  assets.maxAnisotropy = Math.min(16, r.maxAnisotropy);
  assets.strips = new Strips(r.renderer);
  await assets.init();
  const atmo = new Atmosphere(r.renderer, r.scene, r.camera);
  atmo.gases = [];
  await atmo.init();
  const N = (HALF * 2) / CELL + 1, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), index: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = MX - HALF + i * CELL, z = MZ - HALF + j * CELL;
    pos.set([x, pageGround(x, z), z], (j * N + i) * 3);
    uv.set([x / 3, z / 3], (j * N + i) * 2);
    if (i < N - 1 && j < N - 1) { const a = j * N + i; index.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const t = assets.pbr(COAST ? 'coast_sand_01' : 'rocks_ground_02');
  const earth = new THREE.Mesh(geo, atmo.register(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, roughness: 1, color: 0xcfc2a4 })));
  earth.receiveShadow = true;
  r.scene.add(earth);
  // (what stands in the water and by it: stones, a post, a survivor's height)
  const stone = await assets.model('boulder_01').catch(() => null);
  for (const [x, z, s] of COAST ? [[-3714, 408, 0.7], [-3719, 440, 0.9]] : [[6, bend(6) + 1.4, 0.35], [-3, bend(-3) - 2.2, 0.5], [12, bend(12) + 4.6, 0.6], [44, 62, 0.6], [40, 64, 0.4], [-96, 6, 0.8], [-100, -8, 1], [60, -66, 0.5]]) {
    if (!stone) break;
    const g = new THREE.Group();
    g.add(stone.clone());
    g.scale.setScalar(s);
    g.rotation.y = x * 7;
    g.position.set(x, pageGround(x, z) - 0.15 * s, z);
    g.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = o.receiveShadow = true)));
    atmo.registerObject(g);
    r.scene.add(g);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 12), atmo.register(new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 0.9 })));
  post.position.set(1.5, 0, bend(1.5) + 2.6);
  post.castShadow = true;
  if (!COAST) r.scene.add(post);

  const pts: Waters['rivers'][0]['pts'] = [];
  for (let x = -92; x <= 190; x += 4) pts.push([x, bend(x), 0.012 * (x + 92) * 0.12, 9.5]);
  const water: Waters = COAST ? { lakes: [], rivers: [] } : {
    lakes: [{ name: 'lake', level: 0, outline: ring(60, 90, 34) }, { name: 'swamp', level: 0, outline: ring(60, -90, 30), swamp: true }],
    rivers: [{ pts: pts.reverse() }],
  };
  const ways = new Waterways(r.scene, atmo, water, pageGround, { seaLevel: -0.02 });
  const sea = new Ocean(r.scene, atmo, { seaLevel: SEA, x0: MX - HALF - 300, x1: COAST ? -3560 : -70, z0: MZ - HALF, z1: MZ + HALF, beyond: { west: 6000, north: 3000, south: 3000 }, depthAt: (x, z) => SEA - pageGround(Math.max(x, MX - HALF), z) });
  behind.on = !Q.has('nograb');
  const ripples = new Ripples();
  const cam = r.camera, eye = new THREE.Vector3();
  const draw = (dt: number) => {
    eye.copy(cam.position);
    behind.next();
    ripples.update(r.renderer, dt, eye);
    ways.update(dt, eye, cam);
    sea.update(dt, eye, cam);
    atmo.update();
    r.render(dt);
  };
  const W = {
    r, atmo, ways, sea, ripples, water, THREE, bend, ground: pageGround,
    cam(e: number[], at: number[], fov = 70) {
      cam.position.set(e[0], e[1], e[2]);
      cam.fov = fov;
      cam.updateProjectionMatrix();
      cam.lookAt(at[0], at[1], at[2]);
      cam.updateMatrixWorld();
    },
    hour: (light: number, low = 0) => atmo.setHour(light, low),
    stir: (x: number, z: number, rad = 0.15, h = 0.03) => ripples.stir(x, z, rad, h),
    over: (x: number, z: number) => waterAt(water, x, z, pageGround),
    frame(n = 1, dt = 1 / 60) { for (let k = 0; k < n; k++) draw(dt); },
    /** (the water's clock and rings go on every frame, the picture is drawn only at the end) */
    run(secs: number, each?: (t: number) => void) {
      for (let k = 0; k * (1 / 60) < secs; k++) {
        each?.(k / 60);
        eye.copy(cam.position);
        ripples.update(r.renderer, 1 / 60, eye);
        ways.update(1 / 60, eye, cam);
        sea.update(1 / 60, eye, cam);
      }
      draw(1 / 60);
    },
  };
  (window as unknown as { W: typeof W }).W = W;
  W.cam([0, 1.7, bend(0) + 7], [2, 0, bend(2)]);
  document.getElementById('loading')?.remove();
  await assets.idle();
  draw(1 / 60);
  (window as unknown as { staged: boolean }).staged = true;
}
