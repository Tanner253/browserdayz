// The loading screen's snow drawn on a thread of its own (src/ui/loading-fx.ts says what falls). Each flake was a small
// layer of the page's own, and the page looked every one of them over in every frame it had while it was building the
// world: two hundred and thirty movements, some nine milliseconds a frame (2026-12-27). Here nothing of the page is asked.
import type { Flake } from './loading-fx';

type Say = { canvas?: OffscreenCanvas; flakes?: Flake[]; w?: number; h?: number; dpr?: number; lean?: [number, number]; on?: boolean };
const self_ = globalThis as unknown as { onmessage: ((e: MessageEvent<Say>) => void) | null; requestAnimationFrame(f: () => void): number };
/** no more often than this, ms: sixty a second is smooth for what falls, whatever the screen shows */
const EVERY = 1000 / 60 - 2;

let canvas: OffscreenCanvas | null = null, ctx: OffscreenCanvasRenderingContext2D | null = null;
let flakes: Flake[] = [], w = 1, h = 1, dpr = 1, on = false, asked = false, last = 0;
const lean = { x: 0, y: 0, toX: 0, toY: 0 };

/** a flake as the page's style sheet painted it: a soft round, its middle nearly white, gone at 72% of its way out */
const soft = new Map<number, OffscreenCanvas>();
function round(blur: number) {
  let c = soft.get(blur);
  if (c) return c;
  // (64 points across the flake itself, and room round it for its blur)
  const side = blur ? 128 : 64, r = 32, g = (c = new OffscreenCanvas(side, side)).getContext('2d')!, m = side / 2;
  const paint = g.createRadialGradient(m, m, 0, m, m, r * Math.SQRT2);
  paint.addColorStop(0, 'rgba(240,246,252,0.95)');
  paint.addColorStop(0.45, 'rgba(240,246,252,0.5)');
  paint.addColorStop(0.72, 'rgba(240,246,252,0)');
  // (blurred by so many pixels on the page: on flakes ten pixels across, the mean of theirs)
  if (blur) g.filter = `blur(${(blur * 64) / 10}px)`;
  g.fillStyle = paint;
  g.beginPath();
  g.arc(m, m, r, 0, 7);
  g.fill();
  soft.set(blur, c);
  return c;
}

/** the style sheet's ease-in-out */
function eased(x: number) {
  let t = x;
  for (let i = 0; i < 4; i++) {
    const u = 1 - t, at = 3 * u * u * t * 0.42 + 3 * u * t * t * 0.58 + t * t * t, slope = 3 * u * u * 0.42 + 6 * u * t * 0.16 + 3 * t * t * 0.42;
    t -= (at - x) / slope;
  }
  return 3 * (1 - t) * t * t + t * t * t;
}

function draw() {
  asked = false;
  if (!on || !ctx || !canvas) return;
  asked = true;
  self_.requestAnimationFrame(draw);
  if (performance.now() - last >= EVERY) paint();
}

function paint() {
  if (!ctx || !canvas) return;
  const now = performance.now(), dt = now - last;
  last = now;
  // (it leans with the pointer as the mark does, six tenths of a second behind it)
  const k = 1 - Math.exp(-Math.min(dt, 100) / 140);
  lean.x += (lean.toX - lean.x) * k;
  lean.y += (lean.toY - lean.y) * k;
  const s = now / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const f of flakes) {
    const at = s - f.d, fall = (at / f.t) % 1, sway = at / f.w, turn = Math.floor(sway), part = sway - turn;
    const x = (f.left / 100) * w + f.x * fall + (eased(turn & 1 ? 1 - part : part) * 2 - 1) * f.s + lean.x * f.lean;
    const y = -14 + (h + 28) * fall + lean.y * f.lean * 0.5;
    const size = f.blur ? f.size * 2 : f.size, off = (size - f.size) / 2;
    ctx.globalAlpha = f.op;
    ctx.drawImage(round(f.blur), x - off, y - off, size, size);
  }
}

self_.onmessage = ({ data }) => {
  if (data.canvas) ctx = (canvas = data.canvas).getContext('2d');
  if (data.flakes) flakes = data.flakes;
  if (data.w && data.h && canvas && (data.w !== w || data.h !== h || data.dpr !== dpr)) {
    [w, h, dpr] = [data.w, data.h, data.dpr ?? 1];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // (its size changed is a canvas wiped: drawn again before it is shown)
    last = 0;
    if (on) paint();
  }
  if (data.lean) [lean.toX, lean.toY] = data.lean;
  if (data.on !== undefined) on = data.on;
  if (on && !asked) draw();
};
