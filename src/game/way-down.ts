// The way down and what stands along it: the Old Mine's drifts, the floors under the bunker, the Kupol, Bolotnaya's
// works, the train and its tunnel, the goods lift, and the hatches between them. Built once, as the game is; carried a
// step at a time with the player on it (`step`, `placed`), drawn (`draw`), and lit (`light`).

import * as THREE from 'three';
import { ESCAPE, levelY } from '../sim/bunker';
import { DOOR, STATIONS, inTunnel, stationAt } from '../sim/train-line';
import type { Atmosphere } from '../world/atmosphere';
import type { BunkerSite } from '../world/bunker';
import { KupolInside } from '../world/kupol';
import { MineSite, TORCH_LIGHT } from '../world/mine';
import { PumpWorks, pumpGround } from '../world/pump-works';
import { StationHall } from '../world/station';
import type { Terrain } from '../world/terrain';
import { Tunnel } from '../world/tunnel';
import type { Vegetation } from '../world/vegetation';
import { BoltHole } from './bolt';
import type { Flames } from './flames';
import { GoodsLift } from './lift';
import type { Sites } from './sites';
import { TrainCar } from './train';
import { Underground, type UndergroundHost } from './underground';

export interface WayDownHost {
  scene: THREE.Scene;
  atmo: Atmosphere;
  terrain: Terrain;
  veg: Vegetation;
  bunker: BunkerSite;
  /** the ground as it is walked on, and as it was before the roads were laid */
  ground(x: number, z: number): number;
  bare(x: number, z: number): number;
  /** the server's clock, seconds: the train and the lift keep to it, the same for everybody */
  now(): number;
  sites(): Sites;
  flames(): Flames;
  /** a lamp of this colour burning at a place, reaching so far */
  glow(at: THREE.Vector3, colour: THREE.Color, burn: number, far: number): void;
  /** told which floors the eye is among, underground (null: under the sky) */
  told: UndergroundHost['told'];
}

/** the colour of a bunker's lamp (an old bulb in a cage) */
export const BUNKER_LAMP = new THREE.Color(1, 0.84, 0.58);

const steel = () => new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.55, metalness: 0.6 });
const off = (p: { x: number; y: number; z: number }, q: readonly number[]) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]);

export class WayDown {
  /** the Old Mine's drifts (src/world/mine.ts) */
  readonly oldMine: MineSite;
  readonly underground: Underground;
  /** inside the Kupol's dome (src/world/kupol.ts) */
  readonly kupol: KupolInside;
  /** Bolotnaya's valves and settling tank (src/world/pump-works.ts) */
  readonly pumps: PumpWorks;
  readonly tunnel: Tunnel;
  /** the car on the line (src/game/train.ts) */
  readonly trainCar: TrainCar;
  readonly lift: GoodsLift | null = null;
  readonly bolt: BoltHole | null = null;
  /** the hatch of Level 3's way out, in the generator hall's floor */
  readonly escape: BoltHole | null = null;
  readonly halls: StationHall[];
  /** the door at the foot of the Kupol's stair, opened by the purple card */
  stationGate = false;

  constructor(private h: WayDownHost) {
    const { scene, atmo, terrain, veg, bunker, now } = h, place = bunker.place;
    this.oldMine = new MineSite(atmo, scene);
    this.underground = new Underground({ place: () => bunker.place, floors: (eye) => bunker.floorsAt(eye), scene, terrain, veg, atmo, told: h.told });
    this.kupol = new KupolInside(atmo, scene);
    pumpGround(h.bare);
    this.pumps = new PumpWorks(atmo, scene);
    this.tunnel = new Tunnel(atmo, scene);
    this.trainCar = new TrainCar(scene, now);
    if (place) {
      this.lift = new GoodsLift(scene, place, now, atmo.register(steel()), (m) => atmo.register(m) as typeof m);
      this.bolt = new BoltHole(scene, place, atmo.register(steel()));
      this.escape = new BoltHole(scene, place, atmo.register(steel()), ESCAPE, levelY(2), false);
    }
    this.halls = [new StationHall(atmo, scene, STATIONS[0], null, h.ground), new StationHall(atmo, scene, STATIONS[1], 25)];
  }

  /** how dark it is at a place along the line, 0 to 1 (the mine's and the bunker's dark are said where the light is worked out) */
  readonly dark = (x: number, y: number, z: number) => (stationAt(x, y, z) ? 0.6 : inTunnel(x, y, z) ? 0.8 : 0);

  /** what the floor under a body moves it by in this step, on the train or in the lift */
  carry(next: Parameters<TrainCar['carry']>[0]) {
    return this.trainCar.carry(next) + (this.lift?.carry(next) ?? 0);
  }

  /** before the player's own step, and after it */
  step(h: number) {
    this.trainCar.step(h);
    this.lift?.step(h);
  }
  placed() {
    this.trainCar.placed();
    this.lift?.placed();
  }

  draw(dt: number, alpha: number, eye: THREE.Vector3) {
    this.trainCar.draw(alpha, eye);
    this.trainCar.feel(dt, eye);
    this.lift?.draw(dt, alpha, eye);
  }

  /** the lamps, doors and hatches of all of it, for where the eye and the player's feet are */
  light(dt: number, eye: THREE.Vector3, feet: THREE.Vector3) {
    const h = this.h, sites = h.sites();
    // (a bar on the inside of the station's door, from the platform: nobody is shut in. To a hand from inside only:
    // nearer the inside of it than the outside, however near it)
    const inside = off(feet, DOOR.inside);
    this.halls[0].doorOpen = this.stationGate || (inside < 2.8 && inside < off(feet, DOOR.outside));
    // (the lamp in the goods lift's cab, wherever the cab has got to)
    if (this.lift && this.lift.lamp.distanceTo(eye) < 16) h.glow(this.lift.lamp, BUNKER_LAMP, 1.6, 9);
    this.pumps.update(dt, eye, sites.turned('bolotnaya'), sites.spent('bolotnaya'));
    this.kupol.update(dt, eye, sites.turned('kupol'), sites.spent('kupol'), (pos, burn, far) => h.glow(pos, BUNKER_LAMP, burn * 1.6, far));
    this.oldMine.update(dt, eye, (pos, burn) => h.glow(pos, TORCH_LIGHT, burn * 0.8, 8), h.flames(), sites.gateOpen('mine'));
    // the train's line: its tunnel, and the halls at its two ends, drawn from either
    const onTrack = stationAt(eye.x, eye.y, eye.z) !== null || inTunnel(eye.x, eye.y, eye.z), train = this.trainCar.state();
    const stops = (at: THREE.Vector3, burn: number) => h.glow(at, BUNKER_LAMP, burn * 1.2, 15);
    this.tunnel.update(eye, onTrack, stops);
    this.bolt?.update(dt, h.bunker.open || sites.gateOpen('bolt'), eye);
    this.escape?.update(dt, sites.gateOpen('escape'), eye);
    for (const hall of this.halls) hall.update(dt, eye, onTrack, train.stop === hall.stop && train.left > 4, stops);
  }
}
