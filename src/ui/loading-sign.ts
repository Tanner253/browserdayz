// The loading screen's sign as the page sees it (src/ui/loading-sign.worker.ts draws it): it is handed a canvas, told
// how much is loaded, where the torch points and where it is shot at. Where a thread cannot draw (a phone, an old
// browser, no WebGL) the page shows the word as a picture instead, which index.html holds from the first moment.
import { TOUCH } from '../core/device';
import type { SignSaid, SignSay } from './loading-sign.worker';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Sign {
  at(share: number): void;
  /** the last shot, and in through the hole: kept when the menu may be seen */
  end(): Promise<void>;
  say(m: SignSay): void;
  close(): void;
}

const picture = async (url: string) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none' });

/** steel struck: a few of its own notes ringing off, and the crack before them. Only ever after a click. */
let ctx: AudioContext | null = null;
function ring(hit: boolean) {
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime, out = ctx.createGain(), n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate), d = b.getChannelData(0), f = ctx.createBiquadFilter();
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
    out.gain.value = 0.16, out.connect(ctx.destination), (n.buffer = b), (f.type = 'highpass'), (f.frequency.value = 900), n.connect(f).connect(out), n.start(t);
    if (hit) for (const [k, g, s] of [[1, 0.5, 0.5], [2.76, 0.34, 0.32], [5.4, 0.2, 0.2], [8.9, 0.1, 0.1]]) {
      const o: OscillatorNode = ctx.createOscillator(), a = ctx.createGain();
      (o.frequency.value = (410 + Math.random() * 60) * k), a.gain.setValueAtTime(g, t), a.gain.exponentialRampToValueAtTime(0.0005, t + s), o.connect(a).connect(out), o.start(t), o.stop(t + s);
    }
  } catch { /* (a browser that gives no sound has none) */ }
}

/** hang the sign in `root`; nothing where it cannot be drawn. `still`: one moment of it, for a picture of it */
export async function hangSign(root: HTMLElement, still?: { t: number; ended?: number }): Promise<Sign | null> {
  if (TOUCH || typeof OffscreenCanvas === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return null;
  try {
    const worker = new Worker(new URL('./loading-sign.worker.ts', import.meta.url), { type: 'module' });
    const [paint, relief] = await Promise.all([picture('/brand/sign.webp'), picture('/brand/sign-relief.webp')]);
    const el = document.createElement('canvas'), canvas = el.transferControlToOffscreen(), say = (m: SignSay, over: Transferable[] = []) => worker.postMessage(m, over);
    el.className = 'load-sign';
    const page = () => ({ w: innerWidth, h: innerHeight, dpr: Math.min(2, devicePixelRatio || 1) });
    let through: (() => void) | null = null;
    const ready = new Promise<boolean>((done) => {
      worker.onmessage = ({ data }: MessageEvent<SignSaid>) => {
        if (data === 'ready') done(true);
        else if (data === 'through') through?.();
        else ring(data === 'hit');
      };
      worker.onerror = () => (done(false), through?.());
      setTimeout(() => done(false), 8000);
    });
    say({ canvas, paint, relief, ...page(), calm: REDUCED, ...(still ? { still: still.t, ...(still.ended !== undefined && { ended: still.ended }) } : {}) }, [canvas, paint, relief]);
    if (!(await ready) || root.classList.contains('done')) return worker.terminate(), null;
    root.prepend(el);
    requestAnimationFrame(() => root.classList.add('hung'));
    const move = (e: PointerEvent) => say({ torch: [e.clientX, e.clientY] }), gone = () => say({ torch: null }), sized = () => say(page());
    const shoot = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('button, a')) say({ torch: [e.clientX, e.clientY], shot: [e.clientX, e.clientY] });
    };
    root.addEventListener('pointermove', move), root.addEventListener('pointerleave', gone), root.addEventListener('pointerdown', shoot), addEventListener('resize', sized);
    return {
      at: (at) => say({ at }),
      say,
      end: () => new Promise((done) => {
        (through = done), root.classList.add('through'), say({ end: true });
        setTimeout(done, 2600);
      }),
      close: () => { removeEventListener('resize', sized), worker.terminate(), el.remove(), void ctx?.close(); },
    };
  } catch {
    return null;
  }
}
