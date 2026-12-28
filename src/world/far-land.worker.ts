// Lays the picture of the country past the draw distance off the page's own thread (far-land.ts says what it is).
import { farLand, type FarFrom } from './far-land';

const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<FarFrom>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };
endpoint.onmessage = ({ data }) => {
  const made = farLand(data);
  endpoint.postMessage(made, [made.land.buffer, ...made.tops.map((t) => t.buffer)]);
};
