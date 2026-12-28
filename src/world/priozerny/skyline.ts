// PRIOZERNY from over the lake (2026-12-28; "a far version for the towers so the skyline is seen from afar and nothing
// pops"): past the player's draw distance a house is let go of whole, and a nine-storey one went out of a clear sky.
// Each of the tall ones has a plain block here, its windows a picture, drawn from where the house itself stops: all of
// them one thing to draw, and nothing at all while the eye is in the city.

import * as THREE from 'three';
import { CITY } from '../../sim/priozerny';
import type { Atmosphere } from '../atmosphere';
import type { Buildings } from '../buildings';
import { BUILDING_FOOTPRINT, heightAt, type World } from '../worldgen';
import { Laid, die, frame } from './mesher';

/** which have one: how many floors, how high one is, their colour as it is through a kilometre of air */
const TALL: Partial<Record<string, [number, number, number]>> = {
  tower_block: [9, 2.9, 0xa89a86], tower_core: [9, 2.9, 0xa89a86], tower_fallen: [3, 2.9, 0xa89a86], brick_block: [5, 2.9, 0x8d7468], brick_corner: [5, 2.9, 0x8d7468], brick_shop: [5, 2.9, 0xa39f98],
  culture_front: [2, 3.95, 0xc0a272], culture_hall: [1, 7.4, 0xc0a272], school: [3, 3.3, 0xa39f98], plant_hall: [2, 4.2, 0x86604f],
};

/** a bay of a house's face, 3 m by a floor: a window in it, darker than the wall, a sill; its lowest strip plain, for roofs */
function face() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64, y = j * 64, r = die(i, j);
    g.fillStyle = r < 0.2 ? '#c9c4ba' : r < 0.5 ? '#3b4148' : '#59626b'; g.fillRect(x + 16, y + 14, 32, 30);
    g.fillStyle = '#e9e5da'; g.fillRect(x + 31, y + 14, 2, 30); g.fillStyle = 'rgba(40,34,28,0.35)'; g.fillRect(x + 14, y + 44, 36, 3); g.fillRect(x, y + 62, 64, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** a hill between: how many places on the way are asked, and how far the eye goes before it is asked again */
const ASKED = 40, MOVED = 8;

export function skyline(atmo: Atmosphere, scene: THREE.Object3D, buildings: Buildings, world: World) {
  const list = CITY.filter((b) => TALL[b.type]), mat = new THREE.MeshStandardMaterial({ map: face(), roughness: 0.95, metalness: 0 });
  // (past the camera's far, where nothing is drawn, and the sky itself stands at 0.97 of the way there with the land beyond
  // painted on it (sky.ts): their depth is held just this side of that, so that these are seen before it.
  // The painted land hides nothing, so a hill between the eye and a house is looked for below)
  atmo.register(mat, (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nif ( projectionMatrix[ 3 ][ 3 ] < 0.5 ) gl_Position.z = min( gl_Position.z, gl_Position.w * ( ( projectionMatrix[ 2 ][ 2 ] + 1.0 ) / 0.965 - projectionMatrix[ 2 ][ 2 ] ) );'); }, 'skyline');
  const mesh = new THREE.BatchedMesh(list.length, list.length * 24, list.length * 36, mat);
  mesh.name = 'priozerny skyline'; mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.perObjectFrustumCulled = false; mesh.frustumCulled = false;
  // (all of them at the one depth: the nearest drawn last)
  mesh.setCustomSort((l) => l.sort((a, b) => b.z - a.z));
  const far = list.map(() => false), tops: THREE.Vector3[] = [];
  list.forEach((b, n) => {
    const [floors, h, colour] = TALL[b.type]!, [w, d] = BUILDING_FOOTPRINT[b.type], H = floors * h + 0.7, l = new Laid(1), off = 0.25;
    // (told by the bay and the floor, not by the metre; a hand inside the walls it stands in for, while both are there)
    l.box(w / 2 - off, H / 2, d / 2 - off, frame(0, H / 2, 0), '-y');
    const g = l.made(), P = g.getAttribute('position'), N = g.getAttribute('normal'), U = g.getAttribute('uv');
    for (let i = 0; i < P.count; i++) { if (N.getY(i) > 0.5) U.setXY(i, 0.02, 0.02); else U.setXY(i, (Math.abs(N.getX(i)) > 0.5 ? P.getZ(i) : P.getX(i)) / 12 + n * 0.25, P.getY(i) / h / 4); }
    const id = mesh.addInstance(mesh.addGeometry(g));
    g.dispose();
    mesh.setMatrixAt(id, frame(b.x, b.floor, b.z, b.rot)); mesh.setColorAt(id, new THREE.Color(colour)); mesh.setVisibleAt(id, false);
    // (from a few metres before the house itself is let go of)
    tops[id] = new THREE.Vector3(b.x, b.floor + H * 0.85, b.z);
    buildings.keepFar((on) => { far[id] = !on; asked.x = Infinity; }, b.x, b.z, Math.hypot(w, d) / 2 - 8, Infinity);
  });
  const asked = new THREE.Vector3(Infinity), draw = mesh.onBeforeRender.bind(mesh);
  const seen = (e: THREE.Vector3, t: THREE.Vector3) => {
    for (let k = 1; k < ASKED; k++) { const u = k / ASKED; if (heightAt(world.heights, e.x + (t.x - e.x) * u, e.z + (t.z - e.z) * u) > e.y + (t.y - e.y) * u) return false; }
    return true;
  };
  mesh.onBeforeRender = (...way) => {
    const e = way[2].position;
    if (!(asked.distanceToSquared(e) < MOVED * MOVED)) { asked.copy(e); tops.forEach((t, id) => mesh.setVisibleAt(id, far[id] && seen(e, t))); }
    draw(...way);
  };
  scene.add(mesh);
}
