// The ground reckoned while the page makes the sky and plans the houses (ground-work.ts says what). The map comes straight
// from the worker that has it (world.worker.ts), a copy of its own: the page has the other, and nobody waits for this one.
import { groundWork, type GroundMore } from './ground-work';
import { makeMarks } from '../game/marks';
import { waveMap } from './ocean-waves';
import { outcropPieces } from './outcrops';
import { densities } from './strewn-map';
import { passPlan, type World } from './worldgen';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<{ port: MessagePort }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };

endpoint.onmessage = ({ data }) => {
  // (these want no map, and are made while there is none yet: the picture the water's waves are drawn from, and those of the marks a round and a wound leave)
  const waves = waveMap(), marks = makeMarks();
  endpoint.postMessage({ waves, marks }, [waves.data.buffer as ArrayBuffer, ...[marks.blood, ...Object.values(marks.holes)].flatMap((p) => [p.col.buffer, p.nor.buffer])]);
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
