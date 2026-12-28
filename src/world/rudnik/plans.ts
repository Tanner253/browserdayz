// The mining town's buildings by kind (src/world/blueprints/index.ts asks here for every kind it has none of its own for).
import { barnStablePlan, barracksMinePlan, clubMinePlan, houseBankCartPlan, houseBankPlan, housePlankPlan, houseStonePlan, merchantMinePlan, tavernRoadPlan } from './home-plans';
import { powderStorePlan, winchHousePlan, worksBinsPlan, worksCrusherPlan, worksMillPlan, worksOfficePlan, worksWindingPlan } from './works-plans';
import type { Blueprint } from '../blueprints/types';
import type { RudnikType } from '../../sim/rudnogorsk-sizes';

const PLANS: Record<RudnikType, () => Blueprint> = {
  house_plank: housePlankPlan, house_stone: houseStonePlan, house_bank: houseBankPlan, house_bank_cart: houseBankCartPlan, merchant_mine: merchantMinePlan, club_mine: clubMinePlan,
  tavern_road: tavernRoadPlan, barn_stable: barnStablePlan, barracks_mine: barracksMinePlan,
  works_winding: worksWindingPlan, works_crusher: worksCrusherPlan, works_mill: worksMillPlan, works_bins: worksBinsPlan, works_lamproom: worksOfficePlan, powder_store: powderStorePlan, winch_house: winchHousePlan,
};
export const rudnikPlan = (type: RudnikType) => PLANS[type]();
