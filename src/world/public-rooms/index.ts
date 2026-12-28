// The big rooms of the towns that everybody used and that stood bare (2026-12-28, the owner's word for all of it: "buildings
// need character"): what is drawn in them that no model is. One mesh a room and stuff, seen only from in it or just outside.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import type { Atmosphere } from '../atmosphere';
import type { Buildings } from '../buildings';
import type { BuildingPlot, World } from '../worldgen';
import { iconWall } from './icon-wall';
import { Laid } from './laid';

/** from how far off a room's own things are drawn: through its doors and windows, and no further */
const SEEN = 48;

/** the frame of a wall of a room: its middle at (x, z) and the floor's height in the building's measure, `turn` which way it faces (0 the front) */
function wall(plot: BuildingPlot, x: number, y: number, z: number, turn: number) {
  return new THREE.Matrix4().makeRotationY(plot.rot).setPosition(plot.x, plot.floorY, plot.z).multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
}

export function buildPublicRooms(world: World, atmo: Atmosphere, scene: THREE.Object3D, buildings: Buildings) {
  let gilt: THREE.MeshStandardMaterial | null = null;
  const icons = () => {
    if (gilt) return gilt;
    const map = assets.texture('assets/tex/icons_diff.webp', { srgb: true, whenDrawn: true }), nor = assets.texture('assets/tex/icons_nor.webp', { whenDrawn: true }), arm = assets.texture('assets/tex/icons_arm.webp', { whenDrawn: true });
    const m = (gilt = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, vertexColors: true }));
    m.onBeforeRender = () => { for (const t of [map, nor, arm]) assets.want(t); delete (m as { onBeforeRender?: unknown }).onBeforeRender; };
    atmo.register(m);
    return m;
  };
  const stand = (plot: BuildingPlot, name: string, laid: Laid, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(laid.made(), mat);
    mesh.name = name; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    buildings.keepFar((on) => (mesh.visible = on), plot.x, plot.z, 8, SEEN);
  };
  for (const plot of world.buildings) if (plot.type === 'kam_nave') {
    const s = new Laid();
    iconWall(s, wall(plot, -3.1, 0, 0, Math.PI / 2), { w: 9.6, h: 5.6, royal: [0.7, 2.5], deacon: [2.4, 3.3, 2.1] });
    stand(plot, 'icon wall', s, icons());
  }
}
