// The way down and what stands along it: the Old Mine's drifts, the floors under the bunker, the Kupol, Bolotnaya's
// works, the train and its tunnel, the lift, and the hatches between them.

import type { MineSite } from '../world/mine';
import type { KupolInside } from '../world/kupol';
import type { PumpWorks } from '../world/pump-works';
import type { StationHall } from '../world/station';
import type { Tunnel } from '../world/tunnel';
import type { BoltHole } from './bolt';
import type { GoodsLift } from './lift';
import type { TrainCar } from './train';
import type { Underground } from './underground';

export class WayDown {
  /** the Old Mine's drifts (src/world/mine.ts) */
  oldMine!: MineSite;
  underground!: Underground;
  /** inside the Kupol's dome (src/world/kupol.ts) */
  kupol!: KupolInside;
  /** Bolotnaya's valves and settling tank (src/world/pump-works.ts) */
  pumps!: PumpWorks;
  /** the car on the line (src/game/train.ts) */
  trainCar!: TrainCar;
  tunnel!: Tunnel;
  lift: GoodsLift | null = null;
  bolt: BoltHole | null = null;
  /** the door at the foot of the Kupol's stair, opened by the purple card */
  stationGate = false;
  /** the hatch of Level 3's way out, in the generator hall's floor */
  escape: BoltHole | null = null;
  halls!: StationHall[];
}
