// The start's files sent for while the page is building: a page that is busy asks for nothing and takes nothing in
// (Assets.ahead says what is asked for, and when).
const endpoint = globalThis as unknown as { onmessage: ((e: MessageEvent<{ files?: [rel: string, url: string][]; want?: string }>) => void) | null; postMessage: (value: unknown, transfer?: ArrayBuffer[]) => void };
/** so many at once: enough to fill a line, and few enough that what is wanted first comes first */
const AT_ONCE = 6;
const line: [rel: string, url: string][] = [];
let going = 0;

async function get([rel, url]: [rel: string, url: string]) {
  going++;
  let data: ArrayBuffer | null = null;
  try {
    const res = await fetch(url, { priority: 'low', signal: AbortSignal.timeout(60_000) });
    if (res.ok) data = await res.arrayBuffer();
  } catch {
    /* (not had: whoever wants it asks for it itself, and again if it must) */
  }
  going--;
  endpoint.postMessage({ rel, data }, data ? [data] : []);
  more();
}

function more() {
  while (going < AT_ONCE && line.length) void get(line.shift()!);
}

endpoint.onmessage = ({ data: { files, want } }) => {
  if (files) line.push(...files);
  const at = want ? line.findIndex(([rel]) => rel === want) : -1;
  if (at >= 0) void get(line.splice(at, 1)[0]);
  more();
};
