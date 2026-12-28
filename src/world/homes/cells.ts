// Where each thing lies on the homes' picture (scripts/homes-sheet.mjs lays it; the two are changed together).

/** a piece of the picture: left, top, wide and high in its points */
export type Cell = readonly [number, number, number, number];

export const SIDE = 2048;
export const DEER: Cell = [0, 0, 768, 512], CARPET: Cell = [768, 0, 768, 512], RUNNER: Cell = [0, 1600, 1024, 448], RAG: Cell = [512, 512, 512, 512], LACE: Cell = [1024, 512, 512, 512], OILCLOTH: Cell = [0, 512, 512, 512];
/** what curtains are cut from: red and blue flowers, washed-out blue, plain linen */
export const CLOTHS: Cell[] = [[1536, 0, 512, 512], [1536, 512, 512, 512], [1536, 1280, 512, 512]];
export const photo = (k: number): Cell => [(k % 4) * 192, 1024 + (k >> 2) * 288, 192, 288];
export const YEAR: Cell = [768, 1024, 384, 576], LEAF: Cell = [1152, 1280, 160, 208], TOWEL: Cell = [1344, 1280, 192, 512];
/** the Mother of God, the Saviour, Nicholas */
export const icon = (k: number): Cell => [1152 + k * 256, 1024, 256, 256];
export const WOOD: Cell = [1536, 1792, 256, 256], FRAMES: Cell[] = [[1540, 1796, 60, 240], [1796, 1796, 120, 240], [1924, 1796, 120, 240]];
