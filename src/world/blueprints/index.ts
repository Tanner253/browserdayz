// Every type of building's plan, by its type (`blueprint`). The plans themselves: homes, yards, public, army here; the big ones,
// the towns', the works' and the river's in files of their own beside buildings.ts.
import type { RNG } from '../../core/noise';
import { SUNK_DEPTH, WET_DEPTH } from '../../sim/mokroye';
import { flatsPlan, hospitalLobbyPlan, hospitalPlan, hospitalWingPlan, policeCellsPlan, policeGaragePlan, policeHqPlan } from '../big-buildings';
import { flooded, painted } from '../mokroye-plans';
import { rudnikPlan } from '../rudnik/plans';
import * as ozerki from '../ozerki-plans';
import { isKam } from '../../sim/kamenka-sizes';
import { kamPlan } from '../kamenka/plans';
import { isCity } from '../../sim/priozerny-sizes';
import { cityPlan } from '../priozerny/plans';
import * as town from '../town-plans';
import type { BuildingPlot } from '../worldgen';
import * as zavod from '../zavod-plans';
import { tentPlan, hutPlan, barracksPlan, blockhousePlan, guardpostPlan } from './army';
import { houseSmallPlan, houseBrickPlan, townhousePlan, shantyPlan, cabinPlan, houseTwoPlan } from './homes';
import { policePlan, clinicPlan, storePlan } from './public';
import type { Blueprint } from './types';
import { barnPlan, shedPlan, garagePlan } from './yards';

export function blueprint(type: BuildingPlot['type'], rng: RNG): Blueprint {
  // (Kamenka's own: src/world/kamenka/plans.ts)
  if (isKam(type)) return kamPlan(type);
  // (the city's own, each by its number: src/world/priozerny/plans.ts)
  if (isCity(type)) return cityPlan(type, Math.floor(rng.next() * 1e4));
  const ext = rng.chance(0.5) ? 'plaster_ext' : 'brick_ext';
  switch (type) {
    // (the new towns', each drawn up for its place: see src/world/town-plans.ts)
    case 'cathedral': return town.cathedralPlan();
    case 'cathedral_arm': return town.cathedralArmPlan();
    case 'cathedral_apse': return town.cathedralApsePlan();
    case 'belfry': return town.belfryPlan();
    case 'cells': return town.cellsPlan();
    case 'refectory': return town.refectoryPlan();
    case 'abbot': return town.abbotPlan();
    case 'tavern': return town.tavernPlan();
    case 'merchant': return town.merchantPlan();
    case 'smithy': return town.smithyPlan();
    case 'izba': return town.izbaPlan(rng);
    case 'izba_two': return town.izbaTwoPlan(rng);
    case 'chapel': return town.chapelPlan();
    case 'sawmill': return town.sawmillPlan();
    case 'izba_wet': return flooded(town.izbaPlan(rng), WET_DEPTH);
    case 'barn_sunk': return painted(flooded(blueprint('barn', rng), SUNK_DEPTH), 'boards_pale');
    case 'boathouse': return ozerki.boathousePlan();
    case 'smokehouse': return ozerki.smokehousePlan();
    case 'works_hall': return zavod.hallPlan();
    case 'works_office': return zavod.officePlan();
    case 'zavod_flats': return zavod.flatsPlan();
    case 'house_small': return houseSmallPlan(ext, rng);
    case 'house_brick': return houseBrickPlan();
    case 'barn': return barnPlan(rng);
    case 'townhouse': return townhousePlan();
    case 'shanty': return shantyPlan();
    case 'tent': return tentPlan();
    case 'hut': return hutPlan();
    case 'shed': return shedPlan();
    case 'cabin': return cabinPlan();
    case 'flats':
      // (a block of four flats: see flatsPlan)
      return flatsPlan(ext, rng.chance(0.6) ? 'roof_tiles' : 'roof_iron', rng.chance(0.5) ? 'floor_wood' : 'floor_lino');
    case 'hospital':
      return hospitalPlan();
    case 'hospital_wing':
      return hospitalWingPlan();
    case 'hospital_lobby':
      return hospitalLobbyPlan();
    case 'police_hq':
      return policeHqPlan();
    case 'police_cells':
      return policeCellsPlan();
    case 'police_garage':
      return policeGaragePlan();
    case 'police': return policePlan();
    case 'clinic': return clinicPlan();
    case 'store': return storePlan(ext);
    case 'barracks': return barracksPlan();
    case 'garage': return garagePlan(rng);
    case 'house_two': return houseTwoPlan(ext, rng);
    case 'blockhouse': return blockhousePlan();
    case 'tower':
    case 'guardpost':
      return guardpostPlan();
    default:
      // (the mining town's: src/world/rudnik/)
      return rudnikPlan(type, () => rng.next());
  }
}
