// The ground's layers made of their pictures while the page gets on with the houses (ground-layer.ts says how).
import { layerOf, type Asked } from './ground-layer';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<Asked & { id: number }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };
const canvases = new Map<number, OffscreenCanvasRenderingContext2D>();
const canvas = (side: number) => {
  let c = canvases.get(side);
  if (!c) canvases.set(side, (c = new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true })!));
  return c;
};
// (one at a time: a canvas of each size is all there is)
let last: Promise<unknown> = Promise.resolve();
endpoint.onmessage = ({ data }) => {
  last = last.then(() => layerOf(data, canvas)).then(
    (layer) => endpoint.postMessage({ id: data.id, layer }, [layer.colour.buffer as ArrayBuffer, layer.relief.buffer as ArrayBuffer]),
    (error) => endpoint.postMessage({ id: data.id, error: String(error) }),
  );
};
