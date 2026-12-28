// The map is the same deterministic data on a worker; older browsers retain the staged path.
import type { World } from './worldgen';
import type { GroundWork } from './ground-work';
import type { Marks } from '../game/marks';
import type { Waves } from './ocean-waves';
import { generateWorldSoftly } from './worldgen/generate';
import { withCaves } from './caves-carved';

/** how the map was had (the built file, kept in this browser, made by the worker or by the page) and in how many seconds: said in the start's report */
export const mapFrom = { how: '', secs: 0 };

export interface Art { waves: Waves; marks: Marks }

/**
 * The map; and with `ground`, what the ground is reckoned to be of it (ground-work.ts) from a worker of its own that is
 * handed the map as soon as there is one: null where that cannot be, and whoever asked reckons it.
 * @param art given what the same worker makes while it waits for the map: the picture the water's waves are drawn from, and those of a round's and a wound's marks
 */
export function loadWorldAndGround(came?: () => void, art?: (a: Art) => void): { world: Promise<World>; ground: Promise<GroundWork | null> } {
  let port: MessagePort | undefined, worker: Worker | undefined;
  const ground = new Promise<GroundWork | null>((resolve) => {
    try {
      const between = new MessageChannel();
      worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Partial<Art> & { work?: GroundWork; error?: string }>) => {
        if (e.data.waves) return art?.(e.data as Art);
        if (!e.data.work) console.warn('the ground reckoned on the page:', e.data.error);
        resolve(e.data.work ?? null);
      };
      worker.onerror = (e) => (e.preventDefault(), resolve(null));
      worker.onmessageerror = () => resolve(null);
      worker.postMessage({ port: between.port1 }, [between.port1]);
      port = between.port2;
    } catch {
      resolve(null);
    }
  });
  // (a map the page had to make itself went past that worker: it is let go, and says nothing)
  let none = () => {};
  const world = loadWorld(port, came).then((w) => (mapFrom.how === 'page' && none(), w));
  return { world, ground: Promise.race([ground, new Promise<null>((r) => (none = () => r(null)))]).finally(() => worker?.terminate()) };
}

/** @param came told when the map's file is down, a second or two before it is unpacked */
export async function loadWorld(port?: MessagePort, came?: () => void): Promise<World> {
  let worker: Worker | undefined;
  const t0 = performance.now();
  const done = (how: string) => Object.assign(mapFrom, { how, secs: Math.round((performance.now() - t0) / 100) / 10 });
  try {
    worker = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' });
    return await new Promise<World>((resolve, reject) => {
      worker!.onmessage = (event: MessageEvent<{ came?: true; world?: World; how?: string; error?: string }>) => {
        if (event.data.came) return came?.();
        if (event.data.world) resolve((done(event.data.how ?? ''), event.data.world));
        else reject(new Error(event.data.error ?? 'world worker failed'));
      };
      worker!.onerror = (event) => { event.preventDefault(); reject(new Error(event.message)); };
      worker!.onmessageerror = () => reject(new Error('world data could not be transferred'));
      worker!.postMessage(port ? { port } : null, port ? [port] : []);
    });
  } catch (error) {
    console.warn('world worker unavailable; using staged generation', error);
    const world = withCaves(await generateWorldSoftly(() => new Promise((resolve) => setTimeout(resolve, 0))));
    done('page');
    return world;
  } finally {
    worker?.terminate();
  }
}
