// The ground reckoned while the page makes the sky and plans the houses (ground-work.ts says what). The map comes straight
// from the worker that has it (world.worker.ts), a copy of its own: the page has the other, and nobody waits for this one.
import { groundWork, type GroundMore } from './ground-work';
import { waveMap } from './ocean-waves';
import { outcropPieces } from './outcrops';
import { densities } from './strewn-map';
import { passPlan, type World } from './worldgen';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<{ port: MessagePort }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };

endpoint.onmessage = ({ data }) => {
  // (the picture the water's waves are drawn from wants no map: made while there is none yet)
  const waves = waveMap();
  endpoint.postMessage({ waves }, [waves.data.buffer as ArrayBuffer]);
  data.port.onmessage = (e: MessageEvent<World>) => {
    try {
      const work = groundWork(e.data, true);
      const { ground, snow } = work;
      let more: GroundMore | undefined;
      try {
        more = { strewn: densities(e.data, ground.weights), outcrops: outcropPieces(e.data, passPlan) };
      } catch (error) {
        console.warn('left to the page:', error);
      }
      work.more = more;
      endpoint.postMessage({ work }, [work.pos, work.nrm, work.lean, work.index, work.grass, ground.top, ground.underfoot, ...ground.weights, ...(snow ? [snow.data] : []), ...(more ? [more.strewn] : [])].map((a) => a.buffer as ArrayBuffer));
    } catch (error) {
      endpoint.postMessage({ error: String(error) });
    }
  };
};
