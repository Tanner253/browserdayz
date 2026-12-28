// The mining town's buildings by kind (src/world/blueprints/index.ts asks here for every kind it has none of its own for).
import { barnStablePlan, barracksMinePlan, clubMinePlan, houseBankCartPlan, houseBanyaPlan, officeMinePlan, houseBankPlan, housePlankPlan, houseStonePlan, merchantMinePlan, tavernRoadPlan } from './home-plans';
import { powderStorePlan, winchHousePlan, worksBinsPlan, worksCrusherPlan, worksGaragePlan, worksMillPlan, worksOfficePlan, worksWashPlan, worksWindingPlan } from './works-plans';
import type { Blueprint, MatKey, WallDef } from '../blueprints/types';
import type { RudnikType } from '../../sim/rudnogorsk-sizes';

const PLANS: Record<RudnikType, () => Blueprint> = {
  house_plank: housePlankPlan, house_stone: houseStonePlan, house_bank: houseBankPlan, house_bank_cart: houseBankCartPlan, merchant_mine: merchantMinePlan, club_mine: clubMinePlan,
  tavern_road: tavernRoadPlan, barn_stable: barnStablePlan, barracks_mine: barracksMinePlan,
  house_banya: houseBanyaPlan, office_mine: officeMinePlan, works_garage: worksGaragePlan, works_wash: worksWashPlan,
  works_winding: worksWindingPlan, works_crusher: worksCrusherPlan, works_mill: worksMillPlan, works_bins: worksBinsPlan, works_lamproom: worksOfficePlan, powder_store: powderStorePlan, winch_house: winchHousePlan,
};

/**
 * What each kind may be faced and roofed with: its boards or plaster, then its roof. A mining town was put up in five
 * hands over fifty years: iron where the works had it to spare, tar paper where not, slate on what was built to last.
 */
const LOOKS: Partial<Record<RudnikType, [MatKey, MatKey][]>> = {
  house_plank: [['planks_green', 'roof_shifer'], ['boards_pale', 'roof_tar'], ['planks_blue', 'roof_tin']],
  house_stone: [['stone_ext', 'roof_shifer'], ['stone_ext', 'roof_tin'], ['stone_ext', 'roof_tiles']],
  house_bank: [['planks_ext', 'roof_shifer'], ['planks_green', 'roof_tin'], ['boards_red', 'roof_tar'], ['limewash', 'roof_iron_red']],
  house_bank_cart: [['planks_brown', 'roof_tar'], ['boards_pale', 'roof_iron'], ['plaster_yellow', 'roof_shifer'], ['planks_blue', 'roof_tin']],
};
/** @param pick the building's own dice (0 to 1): without them the first look */
export function rudnikPlan(type: RudnikType, pick?: () => number): Blueprint {
  const bp = PLANS[type](), looks = LOOKS[type];
  if (!looks) return bp;
  const [ext, roof] = looks[pick ? Math.floor(pick() * looks.length) % looks.length : 0], was = bp.ext;
  const faced = (walls: WallDef[]) => walls.map((w) => (w.side !== 'inner' && w.ext === was ? { ...w, ext } : w));
  // (`dress`, so that what is chosen here is not chosen again: reskin in buildings.ts)
  return { ...bp, ext, roof, dress: bp.dress ?? { trim: 'trim' }, walls: faced(bp.walls), ...(bp.upper ? { upper: { ...bp.upper, walls: faced(bp.upper.walls) } } : {}) };
}
