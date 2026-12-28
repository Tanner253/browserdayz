// How big each of KAMENKA's houses is, along its street and into its yard. By itself, so that the world's list of building
// types (src/world/worldgen/layout.ts) can read it and nothing else of the town's. No two are one house: each stands once.
export const KAM_SIZE = {
  // the road's west side, from the valley down
  kam_tailor: [10, 9], kam_lodging: [8.6, 9.4], kam_baker: [10.4, 9],
  kam_grocer: [10.6, 9.4], kam_arch: [11.6, 9], kam_yellow: [9.2, 8.8], kam_flat: [11, 9.2],
  kam_teacher: [9.6, 8.4], kam_burnt: [9, 8.2],
  // and its east side
  kam_works: [12.4, 9], kam_smith: [9.4, 9], kam_brick: [9.4, 9], kam_chemist: [10, 9.2], kam_corner: [10.6, 9],
  kam_photo: [10.2, 9], kam_canteen: [13, 9.6], kam_police: [13, 10], kam_long: [11, 8.6],
  // over it
  kam_gate: [16.4, 7.6],
  // the upper street's, their backs down in the yards
  kam_step_a: [9.8, 9], kam_step_b: [11, 9], kam_step_c: [10.6, 9], kam_step_d: [9, 9], kam_wedge: [9.6, 8.2],
  // and those with the hill behind them
  kam_miner: [10, 9], kam_widow: [9, 8.4], kam_hotel: [20, 10.4], kam_hall: [21, 12], kam_reading: [10.4, 9],
  kam_nave: [12.4, 10], kam_belfry: [5.6, 5.6],
} as const satisfies Record<string, readonly [number, number]>;
export type KamType = keyof typeof KAM_SIZE;
export const isKam = (type: string): type is KamType => type in KAM_SIZE;
