// RUDNOGORSK'S STONE, TIMBER AND IRON (the kit: timber.ts), put up once when the world is, and drawn as a mesh for each
// stuff in each part of it. The small things of a part go when nobody is near enough to tell them.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { isRudnik } from '../../sim/rudnogorsk';
import { TOWNS } from '../../sim/towns';
import type { Atmosphere } from '../atmosphere';
import { blendPatch } from '../rock-blend';
import type { Terrain } from '../terrain';
import { weathered } from '../weathered';
import { heightAt, type World } from '../worldgen';
import { signPicture } from './signs';
import { buildTerraces } from './terraces';
import { Kit, type Stuff } from './timber';
import { drifts, townBits } from './town-bits';

/** from how far off a part's small things are drawn (m): past it a board of a deck is less than a dot */
const NEAR = 120;
/** each stuff's photographs, its colour over them, and the word its weather goes by (weathering.ts reads wood, iron, roof) */
const LOOK: Record<Exclude<Stuff, 'sign'>, { tex: string; color?: number; /** its picture lightened so many times */ gain?: number; wear: string; metal?: number }> = {
  timber: { tex: 'weathered_planks', color: 0xb09a80, wear: 'timber' },
  plank: { tex: 'weathered_planks', color: 0xd0c3ad, wear: 'planks' },
  red: { tex: 'weathered_brown_planks', color: 0xc4705a, wear: 'planks' },
  char: { tex: 'weathered_planks', color: 0x37322e, wear: 'timber' },
  steel: { tex: 'rusty_painted_metal', color: 0xb9b2a6, wear: 'iron', metal: 0.2 },
  rust: { tex: 'rusty_painted_metal', color: 0xa07a62, wear: 'iron', metal: 0.2 },
  tin: { tex: 'rusty_corrugated_iron', wear: 'iron roof', metal: 0.2 },
  rail: { tex: 'metal_plate_02', color: 0x6c625a, wear: 'iron', metal: 0.5 },
  stone: { tex: 'rock_wall_10', color: 0xe6bd9c, gain: 2.4, wear: 'stone' },
  flag: { tex: 'castle_wall_slates', color: 0xcdaa90, wear: 'stone' },
  concrete: { tex: 'dirty_concrete', color: 0xcabdb0, wear: 'concrete' },
  brick: { tex: 'red_brick_03', color: 0xb7a79c, wear: 'brick' },
  kerb: { tex: 'dirty_concrete', color: 0xf4efe4, gain: 1.9, wear: 'concrete' },
  linen: { tex: 'floral_jacquard', color: 0xe8e2d4, gain: 6, wear: 'cloth' },
  earth: { tex: 'rocky_trail', color: 0xe0b295, wear: '' },
  sand: { tex: 'sandy_gravel_02', color: 0xe0a987, wear: '' },
};

export class RudnikWorks {
  private small: { mesh: THREE.Mesh; box: THREE.Box3 }[] = [];

  constructor(world: World, terrain: Terrain, atmo: Atmosphere, group: THREE.Group) {
    const ground = (x: number, z: number) => heightAt(world.heights, x, z), k = new Kit(6120);
    const names = TOWNS.filter(isRudnik).map((t) => `${t.name.toLowerCase()}_`), plots = world.buildings.filter((b) => names.some((n) => b.id.startsWith(n)));
    if (!plots.length) return;
    buildTerraces(k, ground, plots);
    townBits(k, ground);
    drifts(k, ground, plots);

    const mats = new Map<Stuff, THREE.Material>();
    const material = (stuff: Stuff) => {
      let m = mats.get(stuff) as THREE.MeshStandardMaterial | undefined;
      if (m) return m;
      if (stuff === 'sign') m = weathered(atmo, new THREE.MeshStandardMaterial({ map: signPicture(), roughness: 0.75, metalness: 0.1 }), 'metal sign');
      else {
        const L = LOOK[stuff], t = assets.pbr(L.tex);
        m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, aoMap: t.armMap, metalness: L.metal ?? 0, roughness: 1, color: L.color ?? 0xffffff });
        if (L.gain) m.color.multiplyScalar(L.gain);
        if (L.wear) weathered(atmo, m, L.wear);
        else { const b = blendPatch(terrain.heightTex, 'dune'); atmo.register(m, b.patch, b.key); }
      }
      m.name = `rudnik:${stuff}`;
      mats.set(stuff, m);
      return m;
    };
    for (const [key, s] of k.shapes) {
      if (!s.triangles) continue;
      const [, stuff, fine] = key.split('|'), g = s.made();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material(stuff as Stuff));
      mesh.name = `rudnik:${key}`;
      mesh.castShadow = stuff !== 'earth' && stuff !== 'sand' && stuff !== 'sign';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      if (fine === '1') this.small.push({ mesh, box: g.boundingBox! });
    }
  }

  update(eye: THREE.Vector3) {
    for (const { mesh, box } of this.small) mesh.visible = box.distanceToPoint(eye) < NEAR;
  }
}
