// Only plain world data crosses the worker boundary; its typed-array storage is transferred once.
import { generateWorld } from './worldgen';
import type { World } from './worldgen';
import { cachedWorld } from './world-cache';
import { withCaves } from './caves-carved';
import { looksWhole, unpackWorld } from './world-file';

const endpoint = globalThis as unknown as {
  onmessage: ((e: MessageEvent<{ port?: MessagePort } | null>) => void) | null;
  postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void;
};

// (`port`: to whoever reckons the ground from the map, ground.worker.ts)
endpoint.onmessage = (e) => { void make(e.data?.port); };

/**
 * The map as the site was built with it: the file beside this worker, named after it (vite.config.ts `worldFile`), so
 * never the map of another build; a development page asks its own server for it, which keeps one for the generator as it
 * is now. Null where it cannot be had (an old browser, no network): the map is then made here, as it always was.
 */
async function fetched(file: string): Promise<World | null> {
  try {
    if (typeof DecompressionStream !== 'function') return null;
    const res = await fetch(file);
    if (!res.ok) return null;
    let bytes = new Uint8Array(await res.arrayBuffer());
    // (the line is free for the start's other files: Assets.ahead)
    endpoint.postMessage({ came: true });
    // (gzipped as it is kept; a host that unpacked it on the way has sent it plain)
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const world = unpackWorld(bytes);
    return looksWhole(world) ? world : null;
  } catch {
    return null;
  }
}

async function make(port?: MessagePort) {
  try {
    // Vite's content-hashed worker URL changes with the generator and its dependencies. Development never caches.
    const key = import.meta.env.PROD && typeof location !== 'undefined' ? location.href : undefined;
    // (and how it was had, for the start's report: the built file, kept in this browser, or made here)
    let how = 'file';
    let world = key ? await fetched(key.replace(/\.js(\?.*)?$/, '.bin')) : typeof location !== 'undefined' ? await fetched('/world-file.bin') : null;
    if (!world) {
      how = 'kept';
      world = await cachedWorld(key, () => {
        how = 'made';
        return withCaves(generateWorld());
      });
    }
    port?.postMessage(world);
    const buffers = new Set<ArrayBuffer>();
    const seen = new Set<object>();
    const collect = (value: unknown) => {
      if (!value || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);
      if (ArrayBuffer.isView(value)) buffers.add(value.buffer as ArrayBuffer);
      else for (const child of Object.values(value)) collect(child);
    };
    collect(world);
    endpoint.postMessage({ world, how }, [...buffers]);
  } catch (error) {
    endpoint.postMessage({ error: String(error) });
  }
}
