// The mat a helicopter is set down on in a field: steel planks punched with holes and hooked one into the next, laid
// straight on the earth, each lying as the ground under it has let it sink; a few torn out, the edges turned up, an H
// painted across them. And the soot about a tent that burnt.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Atmosphere } from '../atmosphere';
import { ARMY } from '../../sim/camps';

type Ground = (x: number, z: number) => number;
const rand = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** a plank: how long, how wide, how much of its edge stands proud, how thick */
const PLANK = { long: 3, wide: 0.38, thick: 0.035 };

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w, c.height = h;
  draw(c.getContext('2d')!);
  return c;
}
const texture = (c: HTMLCanvasElement, colour: boolean) => {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
/** a plank's face: three rows of holes, their pressed rims, two ribs, its zinc gone to rust from the holes out */
function face() {
  const W = 1024, H = 128, holes: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 16; k++) holes.push([(k + (r === 1 ? 0.5 : 0) + 0.5) * (W / 16.5), H * (0.2 + 0.3 * r)]);
  const map = canvas(W, H, (g) => {
    g.fillStyle = '#77736a', g.fillRect(0, 0, W, H);
    for (let k = 0; k < 1500; k++) {
      const x = rand(k, 1) * W, y = rand(k, 2) * H, r = 2 + 15 * rand(k, 3) ** 3;
      g.fillStyle = rand(k, 4) < 0.5 ? `rgba(98,62,38,${0.08 + 0.12 * rand(k, 5)})` : rand(k, 6) < 0.5 ? `rgba(140,136,126,${0.07 + 0.08 * rand(k, 5)})` : `rgba(48,42,36,${0.07 + 0.1 * rand(k, 5)})`;
      g.beginPath(), g.ellipse(x, y, r * 1.8, r, 0, 0, 7), g.fill();
    }
    for (const [x, y] of holes) {
      const rust = g.createRadialGradient(x, y, 9, x, y, 24);
      rust.addColorStop(0, 'rgba(84,48,28,0.75)'), rust.addColorStop(1, 'rgba(84,48,28,0)');
      g.fillStyle = rust, g.fillRect(x - 24, y - 24, 48, 48);
      g.fillStyle = '#17130e', g.beginPath(), g.arc(x, y, 11.5, 0, 7), g.fill();
    }
    // (the hooked edges, dark with what lies in them)
    g.fillStyle = 'rgba(20,16,12,0.7)', g.fillRect(0, 0, W, 5), g.fillRect(0, H - 4, W, 4), g.fillRect(0, 0, 5, H), g.fillRect(W - 5, 0, 5, H);
  });
  // (its height, for the light: the rims stand up, the ribs between the rows stand down)
  const bump = canvas(W, H, (g) => {
    g.fillStyle = '#808080', g.fillRect(0, 0, W, H);
    for (const y of [0.35, 0.65]) { const b = g.createLinearGradient(0, H * (y - 0.08), 0, H * (y + 0.08)); b.addColorStop(0, 'rgba(40,40,40,0)'), b.addColorStop(0.5, 'rgba(40,40,40,0.9)'), b.addColorStop(1, 'rgba(40,40,40,0)'); g.fillStyle = b, g.fillRect(0, H * (y - 0.08), W, H * 0.16); }
    for (const [x, y] of holes) { g.strokeStyle = '#e0e0e0', g.lineWidth = 5, g.beginPath(), g.arc(x, y, 14, 0, 7), g.stroke(), (g.fillStyle = '#101010'), g.beginPath(), g.arc(x, y, 11.5, 0, 7), g.fill(); }
  });
  return { map: texture(map, true), bump: texture(bump, false) };
}

export function landingMat(atmo: Atmosphere, ground: Ground): THREE.Group {
  const M = ARMY.mat, c = Math.cos(M.rot), s = Math.sin(M.rot), group = new THREE.Group(), all: THREE.BufferGeometry[] = [], half = 7.2;
  const world = (lx: number, lz: number): [number, number] => [M.x + lx * c + lz * s, M.z - lx * s + lz * c];
  const rows = Math.round((half * 2) / PLANK.wide), across = 5;
  for (let r = 0; r < rows; r++) for (let k = -1; k < across; k++) {
    const lz = -half + (r + 0.5) * PLANK.wide, lx = -half + (k + 0.5) * PLANK.long + (r % 2 ? PLANK.long / 2 : 0), edge = Math.max(Math.abs(lx) / half, Math.abs(lz) / half), h = (i: number) => rand(r * 31 + k, i);
    // (some gone from its edges, two from its middle; its corners never were square)
    if (Math.abs(lx) > half || (edge > 0.82 && h(1) < 0.2) || h(2) < 0.012 || Math.hypot(lx, lz) > half * 1.28) continue;
    const g = new THREE.BoxGeometry(PLANK.long - 0.02, PLANK.thick, PLANK.wide - 0.012, 4, 1, 1), pos = g.getAttribute('position'), uv = g.getAttribute('uv'), [x0, z0] = world(lx, lz);
    const turn = M.rot + (edge > 0.82 ? (h(3) - 0.5) * 0.12 : (h(3) - 0.5) * 0.006), cc = Math.cos(turn), ss = Math.sin(turn), curl = edge > 0.8 && h(4) < 0.45 ? 0.05 + 0.13 * h(5) : 0, sink = (h(6) - 0.5) * 0.02, from = h(7);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), x = x0 + px * cc + pz * ss, z = z0 - px * ss + pz * cc, u = px / PLANK.long + 0.5;
      pos.setXYZ(i, x, ground(x, z) + 0.05 + py + sink + curl * (lx > 0 ? u : 1 - u) ** 2, z);
      uv.setXY(i, u + Math.floor(from * 16) / 16.5, pz / PLANK.wide + 0.5);
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(0.74 + 0.36 * h(8)), 3));
    all.push(g);
  }
  const { map, bump } = face(), steel = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, vertexColors: true, roughness: 0.78, metalness: 0.35 });
  atmo.register(steel);
  const geo = mergeGeometries(all, false)!;
  geo.computeVertexNormals();
  const planks = new THREE.Mesh(geo, steel);
  planks.castShadow = false, planks.receiveShadow = true, planks.name = 'landing mat';
  // the H and its ring, in white that boots and skids have worn through
  const paint = texture(canvas(512, 512, (g) => {
    g.strokeStyle = g.fillStyle = 'rgba(214,210,196,0.8)', g.lineWidth = 20, g.beginPath(), g.arc(256, 256, 196, 0, 7), g.stroke();
    g.fillRect(170, 146, 38, 220), g.fillRect(304, 146, 38, 220), g.fillRect(170, 238, 172, 36);
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 1500; k++) { g.fillStyle = `rgba(0,0,0,${0.2 + 0.7 * rand(k, 21)})`, g.beginPath(), g.ellipse(rand(k, 22) * 512, rand(k, 23) * 512, 1 + 9 * rand(k, 24) ** 2, 1 + 4 * rand(k, 25) ** 2, M.rot, 0, 7), g.fill(); }
  }), true), white = new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  atmo.register(white);
  group.add(planks, new THREE.Mesh(draped(ground, M.x, M.z, 5.6, 22, M.rot, 0.085), white));
  group.name = 'landing mat';
  return group;
}

/** a square of cloth laid on the ground, `r` to its side, so high over it */
function draped(ground: Ground, x0: number, z0: number, r: number, cells: number, rot: number, lift: number) {
  const g = new THREE.PlaneGeometry(r * 2, r * 2, cells, cells).rotateX(-Math.PI / 2), pos = g.getAttribute('position'), c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < pos.count; i++) { const lx = pos.getX(i), lz = pos.getZ(i), x = x0 + lx * c + lz * s, z = z0 - lx * s + lz * c; pos.setXYZ(i, x, ground(x, z) + lift, z); }
  g.computeVertexNormals();
  return g;
}

/** ground a fire has gone over: black in the middle, ash in it, thinning out in tongues */
export function soot(atmo: Atmosphere, ground: Ground, x: number, z: number, r: number): THREE.Mesh {
  const map = texture(canvas(512, 512, (g) => {
    for (let k = 0; k < 900; k++) {
      const a = rand(k, 31) * 6.283, reach = 0.72 + 0.28 * Math.sin(a * 3 + 1) * Math.sin(a * 5), d = rand(k, 32) ** 0.7 * 200 * reach, q = 12 + 46 * rand(k, 33) * (1 - d / 260), px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d;
      const ash = rand(k, 34) < 0.1, b = g.createRadialGradient(px, py, 0, px, py, q);
      b.addColorStop(0, ash ? 'rgba(120,116,108,0.16)' : `rgba(16,14,12,${0.26 + 0.18 * rand(k, 35)})`), b.addColorStop(1, ash ? 'rgba(120,116,108,0)' : 'rgba(16,14,12,0)');
      g.fillStyle = b, g.fillRect(px - q, py - q, q * 2, q * 2);
    }
  }), true), mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  atmo.register(mat);
  const mesh = new THREE.Mesh(draped(ground, x, z, r, 14, 0.4, 0.035), mat);
  mesh.receiveShadow = true, mesh.name = 'soot';
  return mesh;
}
