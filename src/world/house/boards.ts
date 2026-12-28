// The boards over the shops and offices. Each was a mesh with a picture of its own, a megabyte and a third for every one,
// the same МАГАЗИН seven times over: nothing while there were a dozen, and a hundred megabytes of a phone's card with three
// towns more (2026-12-28). Now each kind of board is painted once into a page with its neighbours, and all of them are
// one thing to draw for a page and one for their edges.
import * as THREE from 'three';
import { TOUCH } from '../../core/device';
import { pen } from '../../core/pen';
import { cullBatch } from '../batch-cull';

export interface SignBoard { m: THREE.Matrix4; text: string; sub: string; board?: string; ink?: string; size?: number }

/** a board's share of its page, pixels (half as fine on a phone), and how many rows of two a page has */
const K = TOUCH ? 0.5 : 1, W = 1024 * K, H = 256 * K, ROWS = 8;

function paint(g: CanvasRenderingContext2D, s: SignBoard) {
  g.fillStyle = s.board ?? '#16305c';
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = s.ink ?? '#d9dde4';
  g.lineWidth = 10;
  g.strokeRect(14, 14, 996, 228);
  g.fillStyle = s.ink ?? '#e8ebf0';
  g.textAlign = 'center';
  g.font = '700 132px "Arial Narrow", Arial, sans-serif';
  g.fillText(s.text, 512, 150, 960);
  g.font = '600 50px Arial, sans-serif';
  g.fillText(s.sub, 512, 214, 960);
  // weathering: streaks and chips
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${(40 + Math.random() * 60) | 0}, ${(36 + Math.random() * 40) | 0}, 30, ${Math.random() * 0.16})`;
    const w = 2 + Math.random() * 10;
    g.fillRect(Math.random() * 1024, Math.random() * 256, w, w * (1 + Math.random() * 14));
  }
}

/**
 * All the boards hung.
 * @param trim what their edges are painted @param register the world's light and fog for a paint
 * @param keep told of each: how it is shown and hidden, where it is and how big
 */
export function hangBoards(scene: THREE.Object3D, boards: SignBoard[], trim: THREE.Material, register: (m: THREE.Material) => void, keep: (show: (on: boolean) => void, x: number, z: number, r: number) => void) {
  if (!boards.length) return;
  const kind = (s: SignBoard) => `${s.text}|${s.sub}|${s.board}|${s.ink}`, kinds = [...new Map(boards.map((s) => [kind(s), s])).values()], of = new Map(kinds.map((s, i) => [kind(s), i]));
  const batch = (name: string, n: number, shapes: THREE.BufferGeometry[], mat: THREE.Material) => {
    const mesh = new THREE.BatchedMesh(n, shapes.reduce((a, g) => a + g.getAttribute('position').count, 0), shapes.reduce((a, g) => a + g.index!.count, 0), mat);
    mesh.sortObjects = mesh.perObjectFrustumCulled = mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.name = name;
    return { mesh, ids: shapes.map((g) => (g.computeBoundingSphere(), mesh.addGeometry(g))) };
  };
  // (the slab without its face, which is the picture's: it throws the board's shade by itself)
  const slab = new THREE.BoxGeometry(2.6, 0.65, 0.04), ix = [...slab.index!.array];
  slab.setIndex([...ix.slice(0, 24), ...ix.slice(30)]);
  const edges = batch('sign edges', boards.length, [slab], trim);
  edges.mesh.castShadow = true;
  const pages = Array.from({ length: Math.ceil(kinds.length / (ROWS * 2)) }, (_, p) => {
    const mine = kinds.slice(p * ROWS * 2, (p + 1) * ROWS * 2), c = document.createElement('canvas'), rows = Math.ceil(mine.length / 2);
    c.width = W * 2;
    c.height = H * rows;
    const g = pen(c);
    const faces = mine.map((s, i) => {
      const col = i % 2, row = i >> 1;
      g.save();
      g.beginPath();
      g.rect(col * W, row * H, W, H);
      g.clip();
      g.translate(col * W, row * H);
      g.scale(K, K);
      paint(g, s);
      g.restore();
      const face = new THREE.PlaneGeometry(2.6, 0.65).translate(0, 0, 0.02), uv = face.getAttribute('uv');
      for (let k = 0; k < 4; k++) uv.setXY(k, (col + uv.getX(k)) / 2, 1 - (row + 1 - uv.getY(k)) / rows);
      return face;
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    // (a phone lets go of the page's copy once the card has it)
    if (TOUCH) map.onUpdate = () => (c.width = c.height = 0);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.25 });
    register(mat);
    return batch(`sign faces ${p}`, boards.filter((s) => (of.get(kind(s))! / (ROWS * 2) | 0) === p).length, faces, mat);
  });
  const at = new THREE.Matrix4(), size = new THREE.Vector3();
  for (const s of boards) {
    const k = s.size ?? 1, i = of.get(kind(s))!, page = pages[(i / (ROWS * 2)) | 0];
    // (wider and higher by its size, as thick as ever)
    at.copy(s.m).scale(size.set(k, k, 1));
    const e = edges.mesh.addInstance(edges.ids[0]), f = page.mesh.addInstance(page.ids[i % (ROWS * 2)]);
    edges.mesh.setMatrixAt(e, at);
    page.mesh.setMatrixAt(f, at);
    keep((on) => { edges.mesh.setVisibleAt(e, on); page.mesh.setVisibleAt(f, on); }, at.elements[12], at.elements[14], 2 * k);
  }
  for (const { mesh } of [edges, ...pages]) {
    cullBatch(mesh);
    scene.add(mesh);
  }
}
