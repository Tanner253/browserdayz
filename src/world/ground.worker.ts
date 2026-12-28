// The ground reckoned while the page makes the sky and plans the houses (ground-work.ts says what). The map comes straight
// from the worker that has it (world.worker.ts), a copy of its own: the page has the other, and nobody waits for this one.
import { groundWork } from './ground-work';
import type { World } from './worldgen';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<{ port: MessagePort }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };

endpoint.onmessage = ({ data }) => {
  data.port.onmessage = (e: MessageEvent<World>) => {
    try {
      const work = groundWork(e.data, true);
      const { ground, snow } = work;
      endpoint.postMessage({ work }, [work.pos, work.nrm, work.lean, work.index, work.grass, ground.top, ground.underfoot, ...ground.weights, ...(snow ? [snow.data] : [])].map((a) => a.buffer as ArrayBuffer));
    } catch (error) {
      endpoint.postMessage({ error: String(error) });
    }
  };
};
