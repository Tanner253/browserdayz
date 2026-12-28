// Every building of PRIOZERNY's own by its type, for `blueprint` (src/world/blueprints/index.ts); and which wear a
// facade kit (src/world/zavod-plans.ts FACADES).

import type { CityType } from '../../sim/priozerny-sizes';
import type { Blueprint } from '../buildings';
import type { FacadeSpec } from '../facade';
import { blockPlan } from './blocks';
import { clinicPlan, cultureHallPlan, culturePlan, gymPlan, militiaPlan, postPlan, schoolPlan } from './public';
import { shift } from './rooms';
import { towerCorePlan, towerFallenPlan, towerPlan } from './tower';
import { PLANT, boatPlan, boilerPlan, busPlan, garagesPlan, marketPlan, plantPlan } from './works';

export const CITY_FACADES: Partial<Record<CityType, FacadeSpec>> = { plant_hall: PLANT };

/** `seed`: the building's own number (the three long blocks are three houses, not one three times) */
export function cityPlan(type: CityType, seed: number): Blueprint {
  switch (type) {
    case 'tower_block': return towerPlan();
    case 'tower_core': return towerCorePlan();
    case 'tower_fallen': return towerFallenPlan();
    case 'brick_block': { const k = seed % 3; return blockPlan({ stairs: 3, section: 12, deep: 11, floors: 5, ext: k === 1 ? 'brick_white' : 'brick_red', trim: k === 1 ? 'trim' : 'trim_white', rail: k === 0 ? 'boards_green' : k === 1 ? 'boards_blue' : 'boards_pale', seed: 100 + seed }); }
    case 'brick_corner': return blockPlan({ stairs: 2, section: 12, deep: 11, floors: seed % 2 ? 5 : 4, ext: seed % 2 ? 'brick_white' : 'brick_red', trim: seed % 2 ? 'trim' : 'trim_white', rail: seed % 2 ? 'boards_green' : 'boards_blue', seed: 200 + seed });
    case 'brick_shop': {
      const b = blockPlan({ stairs: 2, section: 15, deep: 11, floors: 5, ext: 'brick_white', trim: 'trim', rail: 'boards_blue', seed: 300, shops: { text: 'ГАСТРОНОМ', sub: 'FOOD STORE' } });
      shift(b, [-14.45, -4.07], [-14.45, -3.67]);
      shift(b, [-4.26, -2.35], [-4.16, -2.35]);
      return b;
    }
    case 'culture_front': return culturePlan();
    case 'culture_hall': return cultureHallPlan();
    case 'post_office': return postPlan();
    case 'militia': return militiaPlan();
    case 'city_clinic': return clinicPlan();
    case 'school': return schoolPlan();
    case 'school_gym': return gymPlan();
    case 'market_hall': return marketPlan();
    case 'bus_station': return busPlan();
    case 'boat_station': return boatPlan();
    case 'plant_hall': return plantPlan();
    case 'boiler_house': return boilerPlan();
    case 'garage_row': return garagesPlan();
  }
}
