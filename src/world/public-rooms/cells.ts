// Where each thing lies on the public rooms' picture (scripts/public-rooms.mjs lays it; the two are changed together).
import type { Cell } from './laid';

export const WOOD: Cell = [0, 0, 512, 512], RUG: Cell = [512, 0, 448, 1024], NOTICES: Cell = [1024, 0, 1024, 640], TIMES: Cell = [0, 1024, 1024, 640], BANNER: Cell = [0, 1664, 1024, 224];
/** letters standing in a pigeonhole, and the dark of an empty one */
export const POST: Cell = [0, 512, 256, 128], DARK: Cell = [270, 530, 100, 80], LINEN: Cell = [1280, 1536, 512, 384], RED: Cell = [1792, 1152, 256, 384], GREEN: Cell = [1024, 1536, 256, 384];
/** the brass tag of a room's key, by its place in the row */
export const tag = (k: number): Cell => [(k % 8) * 64 + 8, 640, 48, 64];
export const SIGN = { till1: 0, till2: 1, ask: 2, luggage: 3, meat: 4, fish: 5, greens: 6, dairy: 7 } as const;
export const sign = (n: number): Cell => [1024 + (n % 2) * 512, 640 + (n >> 1) * 96, 512, 96];
/** the desk's name, and what it says to whoever asks for a room */
export const DESK: Cell = [0, 1888, 512, 96], FULL: Cell = [512, 1888, 512, 96];
export const price = (n: number): Cell => [1024 + n * 170, 1024, 170, 128];
/** a workshop's rules: the load, the petrol, the chocks */
export const rule = (n: number): Cell => [1024 + n * 256, 1152, 256, 384];
/** the board the garage's tools hung on: the painted place of each, and none of them there */
export const TOOLS: Cell = [0, 704, 512, 320];
/** boards run along the first way of the picture's wood when `n` of them are wanted from board `k` */
export const boards = (k: number, n = 1): Cell => [Math.round((k % 6) * 85.3), 0, Math.round(85.3 * n), 512];
