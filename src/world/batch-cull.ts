import * as THREE from 'three';
import { TOUCH } from '../core/device';
import { castsInto } from './atmosphere';

/**
 * On a phone, the page's copy of the buildings' shapes is let go of once the card has it, as the ground's is (2026-10-23,
 * iPhones closing the page in the game): the walls' batches were 82 MB of it, and nothing reads them again (their bounds
 * are taken before they are first drawn, here or by cullBatch, and nothing is added to them after). Points and the rest,
 * not the order they are drawn in: cullBatch asks a batch's for its size every drawing. A computer keeps them.
 */
export function letGoOnPhone(mesh: THREE.Mesh | THREE.BatchedMesh) {
  if (!TOUCH) return;
  const geo = mesh.geometry;
  if (mesh instanceof THREE.BatchedMesh) {
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  } else {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingBox) geo.computeBoundingBox();
  }
  for (const a of Object.values(geo.attributes)) (a as THREE.BufferAttribute).onUpload(letGo);
}
function letGo(this: THREE.BufferAttribute) {
  (this as unknown as { array: unknown }).array = null;
}

/**
 * A BatchedMesh whose copies stand still, culled a copy at a time in every drawing of it (the view and each of the
 * sun's shadow maps) without anything sent to the graphics card for it (2026-10-20, found playing the game through:
 * the owner, "get in to the game and find out when lags spikes happen and why").
 *
 * three's own culling (`perObjectFrustumCulled`) makes a new list of what is drawn for every drawing, and with it a new
 * picture telling the card which copy each range is: a call to the card each time, about a sixth of a millisecond, some
 * twenty of them a frame for the furniture alone. Without it every copy within the draw distance went into every
 * drawing, the buildings' walls and roofs into all three shadow maps. Here the list is one range for each copy, in its
 * own place, always: that picture is sent once, and a copy out of a drawing is a range of nothing.
 * @param shadowOnly drawn into the shadow maps alone (the buildings' one shape for them on a phone): no view to be culled for
 * @param inView of the copies in the view, only those this takes, by the ball about each (`wallsFirst`)
 */
export function cullBatch(mesh: THREE.BatchedMesh, shadowOnly = false, inView?: (ball: THREE.Sphere, eye: THREE.Vector3) => boolean) {
  type Inner = {
    _multiDrawStarts: Int32Array;
    _multiDrawCounts: Int32Array;
    _multiDrawCount: number;
    _multiDrawBytesPerElement: number;
    _geometryInfo: { start: number; count: number }[];
    _instanceInfo: { visible: boolean; active: boolean; geometryIndex: number }[];
    _indirectTexture: THREE.DataTexture;
  };
  const m = mesh as unknown as Inner, n = m._instanceInfo.length;
  mesh.updateMatrixWorld(true);
  const at = new THREE.Matrix4();
  const balls = m._instanceInfo.map((it, i) => {
    const s = mesh.getBoundingSphereAt(it.geometryIndex, new THREE.Sphere()) ?? new THREE.Sphere(new THREE.Vector3(), Infinity);
    mesh.getMatrixAt(i, at);
    return s.applyMatrix4(at).applyMatrix4(mesh.matrixWorld);
  });
  const which = m._indirectTexture.image.data as unknown as Uint32Array;
  for (let k = 0; k < n; k++) which[k] = k;
  m._indirectTexture.needsUpdate = true;
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const fill = (camera: THREE.Camera, geometry: THREE.BufferGeometry, takes?: typeof inView) => {
    const index = geometry.getIndex(), step = index ? index.array.BYTES_PER_ELEMENT : 1;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem);
    // (development: every copy in every drawing, as before, to measure the difference)
    const all = !!(globalThis as { __batchAll?: boolean }).__batchAll;
    if (takes) eye.setFromMatrixPosition(camera.matrixWorld);
    for (let k = 0; k < n; k++) {
      const it = m._instanceInfo[k], g = m._geometryInfo[it.geometryIndex];
      m._multiDrawStarts[k] = g.start * step;
      m._multiDrawCounts[k] = it.visible && it.active && (all || frustum.intersectsSphere(balls[k])) && (!takes || takes(balls[k], eye)) ? g.count : 0;
    }
    m._multiDrawCount = n;
    m._multiDrawBytesPerElement = step;
  };
  // (and a drawing with none of its copies in it is not drawn at all: its one call with every range empty was still a
  // call, the batches' twelve of them in the nearest shadow map every frame, found counting its draws in the game)
  const base = mesh.intersectsFrustum;
  mesh.intersectsFrustum = function (this: THREE.BatchedMesh, f: THREE.Frustum) {
    if (!base.call(this, f)) return false;
    if ((globalThis as { __batchAll?: boolean }).__batchAll) return true;
    for (let k = 0; k < n; k++) {
      const it = m._instanceInfo[k];
      if (it.visible && it.active && f.intersectsSphere(balls[k]) && castsInto(f, balls[k].center, balls[k].radius)) return true;
    }
    return false;
  };
  mesh.onBeforeRender = (_renderer, _scene, camera, geometry) => {
    if (!shadowOnly) fill(camera, geometry, inView);
  };
  mesh.onBeforeShadow = (_renderer, _object, _camera, shadowCamera, geometry) => fill(shadowCamera, geometry);
}

/**
 * One mesh made of the same small thing at places all over the map (the wells: eight paints, each drawn in every view and
 * again in each of the sun's maps wherever anybody stood, 17 of the meadow's 325 draws, 2026-12-27): left out of a drawing
 * that has none of the places in it.
 * @param spots a ball about each place @param far in the view, none further off than this counts, metres
 */
export function cullSpots(mesh: THREE.Mesh, spots: THREE.Sphere[], far: number, shadow: { has(f: THREE.Frustum): boolean }) {
  mesh.intersectsFrustum = (f: THREE.Frustum) => {
    // (how deep in the view a place is, by the frustum's near face; a shadow map's own faces are bound enough)
    const deep = shadow.has(f) ? Infinity : far, near = f.planes[5];
    for (const s of spots) if (f.intersectsSphere(s) && near.distanceToPoint(s.center) - s.radius < deep && castsInto(f, s.center, s.radius)) return true;
    return false;
  };
}

/**
 * The shadows of a place built as a mesh for each stuff in each part of it, thrown by one shape: a shadow map takes no
 * notice of paint, and Rudnogorsk's timber and iron were 138 of its street's 420 draws into the sun's maps (2026-12-28).
 * The very triangles, only where their points are; each part still left out of a map it does not reach (cullBatch).
 * @returns to show or hide the shadow of one of them, as the mesh itself is
 */
export function shadowOnce(meshes: THREE.Mesh[], into: THREE.Object3D, name: string, shadow: { has(f: THREE.Frustum | THREE.FrustumArray): boolean }): (mesh: THREE.Mesh, on: boolean) => void {
  const alike = new Map<string, THREE.Mesh[]>(), show = new Map<THREE.Mesh, (on: boolean) => void>();
  for (const m of meshes) {
    const mat = m.material as THREE.Material;
    if (!m.castShadow || mat.transparent || mat.alphaTest > 0) continue;
    const k = `${mat.side}|${mat.shadowSide}|${!!m.geometry.index}`;
    if (!alike.has(k)) alike.set(k, []);
    alike.get(k)!.push(m);
  }
  for (const of of alike.values()) {
    if (of.length < 2) continue;
    const { side, shadowSide } = of[0].material as THREE.Material, sum = (n: (g: THREE.BufferGeometry) => number) => of.reduce((t, m) => t + n(m.geometry), 0);
    const paint = new THREE.MeshBasicMaterial({ side });
    paint.shadowSide = shadowSide;
    const one = new THREE.BatchedMesh(of.length, sum((g) => g.getAttribute('position').count), sum((g) => g.index?.count ?? 0), paint);
    for (const m of of) {
      const bare = new THREE.BufferGeometry().setAttribute('position', m.geometry.getAttribute('position')).setIndex(m.geometry.index);
      const id = one.addInstance(one.addGeometry(bare));
      show.set(m, (on) => void one.setVisibleAt(id, on));
      m.castShadow = false;
    }
    one.sortObjects = one.perObjectFrustumCulled = one.matrixAutoUpdate = one.receiveShadow = false;
    one.castShadow = true;
    one.name = name;
    cullBatch(one, true);
    const parts = one.intersectsFrustum;
    one.intersectsFrustum = function (this: THREE.BatchedMesh, f: THREE.Frustum) { return shadow.has(f) && parts.call(this, f); };
    letGoOnPhone(one);
    into.add(one);
  }
  return (mesh, on) => show.get(mesh)?.(on);
}

/**
 * WALLS ARE LAID INTO THE DEPTH BEFORE ANYTHING IS PAINTED (2026-12-28). A town is drawn a paint at a time, wherever each
 * is used, so a room behind a house was painted, lit and then painted over by the house. The one bare shape the buildings
 * have for the sun's maps is drawn into the view too, first of all and without a colour: what a wall hides is thrown out
 * before it is painted. It lies a hair behind the walls themselves, so that each is still painted by its own paint, and
 * nothing but what is hidden is left out (the same picture to the dot). It saves 2 to 5% of the card's frame in a town.
 */
export function wallsFirst(side: THREE.Side, shadowSide: THREE.Side): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: 'walls first',
    vertexShader: `#include <common>
#include <batching_pars_vertex>
void main() {
#include <batching_vertex>
  vec4 mvPosition = vec4( position, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }',
    side,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  m.shadowSide = shadowSide;
  return m;
}
