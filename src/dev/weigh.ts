import type * as THREE from 'three';

// What a frame's triangles are spent on, by name: `const { weigh } = await import('/src/dev/weigh.ts')` on a dev page, then
// weigh(renderer, () => draw one frame). Every draw is counted as the renderer makes it, so what was culled is not in it and
// what is drawn again for the sun's maps is (its own column). `&tris` on progress/up/look.sh prints it for each view.
export interface Weight { name: string; tris: number; shade: number; calls: number }

const nameOf = (o: THREE.Object3D | null): string => {
  for (let p = o; p; p = p.parent) if (p.name) return p === o ? p.name : `${p.name} >`;
  return '(no name)';
};

export function weigh(renderer: THREE.WebGLRenderer, frame: () => void, most = 14): { all: number; shade: number; calls: number; top: Weight[] } {
  const by = new Map<string, Weight>(), real = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const o = object as THREE.Mesh & { count?: number; isInstancedMesh?: boolean; isPoints?: boolean; isLine?: boolean };
    if (!o.isPoints && !o.isLine) {
      const has = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0, d = geometry.drawRange, g = group as { start: number; count: number } | null;
      const from = Math.max(d.start, g ? g.start : 0), to = Math.min(has, d.start + d.count, g ? g.start + g.count : Infinity);
      const copies = o.isInstancedMesh ? o.count ?? 1 : (geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? Math.min((geometry as THREE.InstancedBufferGeometry).instanceCount, 1e7) : 1;
      // (a batch draws the ranges it has just been told to, not all it holds: counted whole, every building on the map stood in every view)
      const b = object as unknown as { isBatchedMesh?: boolean; _multiDrawCounts: Int32Array; _multiDrawCount: number };
      let some = 0;
      if (b.isBatchedMesh) for (let i = 0; i < b._multiDrawCount; i++) some += b._multiDrawCounts[i];
      const n = ((b.isBatchedMesh ? some : Math.max(0, to - from)) / 3) * copies, name = nameOf(object), w = by.get(name) ?? { name, tris: 0, shade: 0, calls: 0 };
      if ((material as THREE.MeshDepthMaterial).isMeshDepthMaterial) w.shade += n; else w.tris += n;
      w.calls++;
      by.set(name, w);
    }
    return real.call(this, camera, scene, geometry, material, object, group);
  };
  try { frame(); } finally { renderer.renderBufferDirect = real; }
  const all = [...by.values()], sum = (k: 'tris' | 'shade' | 'calls') => Math.round(all.reduce((a, w) => a + w[k], 0));
  return { all: sum('tris'), shade: sum('shade'), calls: sum('calls'), top: all.sort((a, b) => b.tris + b.shade - a.tris - a.shade).slice(0, most).map((w) => ({ ...w, tris: Math.round(w.tris), shade: Math.round(w.shade) })) };
}
