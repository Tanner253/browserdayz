// Lays the land of the paper maps off the page's own thread (map-land.ts says why).
import { cornerLand, sheetLand, type Job, type Lie } from './map-land';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<{ lie?: Lie; n: number; job: Job }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };
let lie: Lie;

endpoint.onmessage = ({ data }) => {
  if (data.lie) return void (lie = data.lie);
  const { n, job } = data;
  let w: number, h: number;
  if ('area' in job) {
    const { x0, x1, z0, z1, S } = job.area;
    [w, h] = [Math.round((x1 - x0) * S), Math.round((z1 - z0) * S)];
  } else [w, h] = job.corner;
  const land = new Uint8ClampedArray(w * h * 4), rows = 'area' in job ? sheetLand(job.area, lie, land) : cornerLand(w, h, lie, land);
  while (!rows.next().done);
  endpoint.postMessage({ n, land }, [land.buffer]);
};
