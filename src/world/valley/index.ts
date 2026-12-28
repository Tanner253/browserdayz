// The empty valley's places as they are seen and walked into, over what the map lays by itself (their buildings, their
// props, their water and their ground: src/sim/valley.ts, src/world/worldgen/valley.ts): the mine's rock, the
// waterfall, the fire tower, the bridges and the graves, the plane. Built once the ground is up; told each frame where
// the eye is.

import * as THREE from 'three';
import type { Atmosphere } from '../atmosphere';
import type { Carved } from '../cave-carve';
import { RockField } from '../rock-field';
import { shtolnyaDark } from '../../sim/valley';
import { Fall } from './fall';
import { LYING, layLying } from './lying';
import { mineRock } from './mine-rock';
import { layCrossings, layGraves, layYard } from './plain';
import { valleyRocks } from './rocks';
import { layTower } from './tower';

/** a wash over the desert's scans: the scarp's rock is grey and damp */
const GREY: [number, number, number] = [0.62, 0.66, 0.68];

export class Valley {
  readonly group = new THREE.Group();
  readonly rocks: RockField;
  private fall: Fall;

  constructor(scene: THREE.Scene, atmo: Atmosphere, ground: (x: number, z: number) => number, carved: Carved[] | undefined, ready: (o: THREE.Object3D) => Promise<unknown>) {
    this.group.name = 'valley';
    this.fall = new Fall(atmo);
    this.group.add(this.fall.group);
    if (carved) this.group.add(mineRock(atmo, carved));
    this.group.add(layTower(ground).build(atmo, 'fire tower'), layCrossings(ground).build(atmo, 'crossings'), layYard(ground).build(atmo, 'cabin yard'), layGraves(ground).build(atmo, 'graves'));
    scene.add(this.group);
    this.rocks = new RockField(scene, atmo, valleyRocks(ground), { name: 'valley rocks', near: 45, solid: 55, seen: 60, smallReach: 110, tint: GREY });
    void this.rocks.build().then(() => ready(this.rocks.group));
    void layLying(LYING, ground, ready).then((g) => this.group.add(g));
  }

  dark(x: number, y: number, z: number) {
    return shtolnyaDark(x, y, z);
  }

  update(dt: number, eye: THREE.Vector3) {
    this.fall.update(dt, eye);
    this.rocks.update(eye);
  }
}
