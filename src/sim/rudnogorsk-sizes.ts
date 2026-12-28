// The mining town's own kinds of building, and how big each is on the ground, wall to wall (their plans:
// src/world/rudnik/). A file of its own because the world's list takes them in (src/world/worldgen/layout.ts), and the
// town's data, src/sim/rudnogorsk.ts, reads that list.
export const RUDNIK_FOOTPRINT = {
  house_plank: [10, 8], house_stone: [9, 7], house_bank: [9, 7], house_bank_cart: [10, 7.2],
  merchant_mine: [12, 8], club_mine: [16, 10], tavern_road: [13, 7], barn_stable: [11, 6.4], barracks_mine: [18, 8],
  house_banya: [9, 6], office_mine: [11, 8], works_garage: [17, 9],
  works_winding: [11, 8], works_crusher: [14, 10], works_wash: [18, 9], works_mill: [18, 9], works_bins: [18, 7.6], works_lamproom: [12, 7],
  powder_store: [5.8, 4.8], winch_house: [5.6, 4.8],
} satisfies Record<string, [number, number]>;
export type RudnikType = keyof typeof RUDNIK_FOOTPRINT;
/** what each is called on the map */
export const RUDNIK_CALLED: Record<RudnikType, string> = {
  house_plank: 'Plank house', house_stone: 'Stone house', house_bank: 'House on the bank', house_bank_cart: 'House on the bank',
  merchant_mine: 'Company shop', club_mine: "Miners' club", tavern_road: 'Roadside canteen', barn_stable: 'Stable', barracks_mine: "Miners' barracks",
  house_banya: 'Bath house', office_mine: 'Town office', works_garage: 'Truck garage', works_wash: 'Washing plant',
  works_winding: 'Winding house', works_crusher: 'Crusher house', works_mill: 'Ore mill', works_bins: 'Ore bins', works_lamproom: 'Mine office',
  powder_store: 'Powder store', winch_house: 'Winch house',
};
