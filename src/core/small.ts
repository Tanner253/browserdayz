/**
 * A picture made smaller on a thread of its own (2026-12-27, a play session timed frame by frame). The browser cuts a
 * picture down as it is asked, on the thread that asks: 20 to 30 ms for one of 2048 a side, and a gun's nine, asked for
 * together as it is taken up, were a quarter of a second in which nothing moved. Handed over and back whole (moved, not
 * copied), and cut by the same call: the same picture.
 */
let worker: Promise<Worker | null> | null = null;
const waiting = new Map<number, (img: ImageBitmap) => void>();
let next = 0;

function start(): Promise<Worker | null> {
  return new Promise((done) => {
    try {
      const w = new Worker(new URL('./small.worker.ts', import.meta.url), { type: 'module' });
      // (nothing is handed to it until it has said it is there: a picture given to one that never starts would be lost)
      const late = setTimeout(() => done(null), 8000);
      w.onmessage = (e: MessageEvent<{ up?: true; n: number; img: ImageBitmap }>) => {
        if (e.data.up) {
          clearTimeout(late);
          return done(w);
        }
        const go = waiting.get(e.data.n);
        waiting.delete(e.data.n);
        go?.(e.data.img);
      };
      w.onerror = (e) => {
        e.preventDefault();
        done(null);
      };
    } catch {
      done(null);
    }
  });
}

/** `img` at this size, and `img` itself let go of. As it came, where the browser would not make it smaller; null where there is no thread to do it on (`img` is then as it was). */
export async function smaller(img: ImageBitmap, w: number, h: number): Promise<ImageBitmap | null> {
  const on = await (worker ??= start());
  if (!on) return null;
  return new Promise((go) => {
    const n = ++next;
    waiting.set(n, go);
    on.postMessage({ n, img, w, h }, [img]);
  });
}
