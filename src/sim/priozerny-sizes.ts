// How much ground each of PRIOZERNY's own buildings takes (metres: along its front, front to back). Beside the layout
// that stands them (src/sim/priozerny.ts) and the plans that draw them (src/world/priozerny/), so that all three agree.

export const CITY_SIZE = {
  /** the House of Culture: its foyer behind the columns, its hall behind that */
  culture_front: [34, 10], culture_hall: [22, 16],
  post_office: [18, 10], militia: [12, 9],
  /** the nine-storey block; the same one's standing half, and what is left of its other */
  tower_block: [21, 15], tower_core: [10.5, 15], tower_fallen: [10.5, 15],
  /** brick five-storey blocks: of two stairs, of one, and one with a shop along its foot */
  brick_block: [36, 11], brick_corner: [24, 11], brick_shop: [30, 11],
  boat_station: [12, 8], market_hall: [26, 15], bus_station: [22, 9], city_clinic: [24, 11],
  school: [36, 12], school_gym: [20, 13],
  plant_hall: [39, 18], boiler_house: [12, 9], garage_row: [24, 6.4],
} as const satisfies Record<string, readonly [number, number]>;
export type CityType = keyof typeof CITY_SIZE;
export const isCity = (type: string): type is CityType => type in CITY_SIZE;
