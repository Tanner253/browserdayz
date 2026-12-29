// The loading screen's picture, drawn by a thread of its own so that it keeps moving while the page builds the world:
// the mark, a helmet on a grave with ZONA on its board, in the dark (scripts/brand/grave.py and grave.mjs make its picture
// and which way each point of it faces), and the day coming up behind it as the game loads, its light round the cross and
// through every hole shot in it. The pointer is a torch on its wood; a click is a shot. When all is loaded one last round
// goes through the O, and the view goes after it: the menu is on the other side. The owner, 2026-12-27: "a cool loading animation
// with the logo like we do with our gas mask ... really put some thought into it".
// Every length here is in the picture's own units, 300 to its side, x and y from its top left corner.

export interface SignSay {
  canvas?: OffscreenCanvas; paint?: ImageBitmap; relief?: ImageBitmap; w?: number; h?: number; dpr?: number;
  /** how much is loaded, 0 to 1 */
  at?: number;
  /** the pointer, and a shot at it, in page pixels; null: the pointer has gone */
  torch?: [number, number] | null; shot?: [number, number];
  /** loaded: the last shot, and through it */
  end?: boolean;
  on?: boolean; calm?: boolean;
  /** a picture of one moment (tools/loading.html): seconds since the start, drawn once; and since the last shot */
  still?: number; ended?: number;
}
export type SignSaid = 'ready' | 'through' | 'hit' | 'missed';
/** how long the last shot takes to be followed through, s; where the grave stands on the page (share of its height) and how large
 * at the most: shares of the page's height and width, and pixels (`.load-word` in loading.css says the same) */
export const THROUGH = 1.25;
export const PLACE = { y: 0.41, high: 0.76, wide: 0.86, most: 900 };

const SIGN = { w: 300, h: 300, pad: 0 }, O = { x: 139.2, y: 112.3 }; // (O: not in whole units, as the shaders write it)
/** where the helmet ends and the wood begins, where the earth begins, which takes no holes */
const WOOD = 68, EARTH = 214;
const SHOT_HOLE = 'M15.57 0.05L14.45 4.73L13.02 7.46L11.65 8.79L8.06 12.95L5.22 14.54L2.11 15.19L-2.45 14.99L-6.02 13.01L-9.50 12.08L-11.57 9.45L-12.49 7.03L-14.34 3.19L-14.59 0.71L-14.14 -2.32L-13.63 -7.77L-11.01 -9.15L-7.97 -12.96L-5.09 -14.02L-0.63 -15.15L2.12 -15.40L4.50 -13.56L9.49 -11.78L11.47 -9.72L12.74 -8.08L14.67 -4.15Z';
const SHOT_CHIP = 'M30.03 -1.04L28.94 1.40L27.87 4.87L21.40 8.00L18.77 6.32L15.18 5.06L11.41 -0.73L12.19 -6.10L13.39 -9.17L16.43 -11.57L22.70 -12.06L27.16 -10.12L29.54 -7.19ZM27.52 5.84L25.82 13.10L22.17 15.45L17.88 19.40L12.18 17.96L6.76 15.71L3.75 9.00L4.09 1.63L6.24 -2.69L11.77 -6.76L15.05 -7.05L22.51 -4.44L25.65 -1.68ZM24.80 17.46L23.38 20.52L18.33 25.27L14.31 25.98L8.78 25.49L4.87 21.10L3.74 16.69L2.94 13.00L5.33 7.55L9.54 5.07L13.70 4.16L18.44 6.11L23.19 11.51ZM14.98 20.22L11.97 24.78L10.44 27.22L5.59 30.01L1.91 29.03L-2.59 25.29L-2.95 21.50L-3.57 17.11L-0.66 13.76L1.90 11.75L7.78 11.62L9.72 12.91L13.57 16.43ZM3.63 9.46L2.94 16.01L1.52 17.12L-4.65 19.21L-8.25 18.27L-11.42 16.84L-13.71 12.08L-12.72 10.05L-12.41 5.17L-7.97 1.81L-3.77 1.32L0.80 3.91L4.80 7.18ZM-4.43 7.71L-4.81 11.23L-7.20 12.93L-8.29 13.21L-11.43 13.16L-14.38 11.24L-15.59 8.34L-15.70 7.08L-14.05 4.65L-11.26 1.80L-8.95 1.60L-6.28 3.79L-4.62 4.75ZM-4.67 -0.12L-3.97 2.83L-7.02 5.54L-10.54 6.53L-12.74 6.42L-14.24 5.00L-16.45 2.61L-15.89 -0.37L-14.92 -3.74L-12.89 -4.88L-9.20 -5.63L-7.01 -4.43L-4.41 -1.28ZM-7.89 -1.81L-8.45 1.10L-9.83 3.08L-13.18 5.08L-16.14 4.49L-18.69 2.79L-20.61 -0.95L-20.91 -3.95L-20.64 -6.22L-17.40 -8.92L-14.03 -8.92L-10.10 -7.30L-8.18 -4.36ZM-1.11 -8.36L-1.70 -5.18L-2.83 -3.94L-6.44 -2.03L-8.87 -2.73L-10.20 -5.08L-11.13 -6.70L-11.34 -9.62L-9.38 -11.21L-7.64 -13.17L-6.02 -13.37L-3.87 -12.40L-1.83 -9.55ZM3.47 -10.29L3.13 -8.24L1.60 -4.31L-3.50 -3.16L-5.84 -3.83L-9.60 -6.11L-10.28 -8.15L-11.12 -13.10L-9.33 -15.18L-6.35 -18.08L-3.05 -17.48L0.83 -16.38L2.70 -13.75ZM7.06 -15.08L7.03 -11.98L5.04 -8.96L1.51 -8.61L-1.89 -7.90L-4.75 -10.73L-5.15 -12.31L-5.88 -15.27L-3.83 -19.56L-0.95 -20.33L1.20 -20.88L4.64 -18.51L5.95 -17.80ZM20.07 -9.66L20.14 -5.12L17.28 -2.51L10.23 -0.39L5.37 -0.67L3.06 -3.11L1.00 -6.40L1.05 -13.14L1.93 -16.28L7.49 -20.93L11.11 -21.57L17.95 -18.96L20.34 -16.12ZM22.53 -11.80L22.10 -6.34L19.70 -4.68L14.80 -2.64L13.32 -3.27L8.75 -6.77L6.91 -10.10L6.32 -13.43L8.10 -16.75L11.19 -18.81L16.62 -19.28L18.80 -17.22L22.14 -13.50ZM18.86 -1.71L17.00 7.63L16.65 10.53L9.50 16.39L4.29 18.59L1.54 20.19L-4.02 19.23L-10.16 17.74L-15.43 10.37L-18.77 7.96L-19.52 1.40L-19.72 -5.19L-17.23 -10.78L-12.64 -14.35L-5.47 -18.57L0.84 -19.09L5.87 -17.68L13.25 -14.60L15.91 -9.84L17.91 -4.94Z';
/** the mask of what has been shot: points to a unit */
const FINE = 4;
const MW = (SIGN.w + SIGN.pad * 2) * FINE, MH = (SIGN.h + SIGN.pad * 2) * FINE;
/** the rounds that come in by themselves while it loads, by the share loaded */
const ROUNDS = [0.05, 0.12, 0.17, 0.18, 0.19, 0.3, 0.42, 0.47, 0.48, 0.6, 0.7, 0.78, 0.785, 0.79, 0.86, 0.92];
/** and the last ones kept hot, sparking and smoking */
const HOT = 4;

const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<SignSay>) => void) | null; postMessage(m: SignSaid): void; requestAnimationFrame(f: (t: number) => void): number };

const QUAD = `#version 300 es
out vec2 uv; void main(){ uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
const COMMON = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec2 uRes, uMid; uniform float uPer, uTime, uDay, uZoom; uniform vec2 uSun;
uniform sampler2D uPaint, uShot;
const vec2 SIZE = vec2(${SIGN.w + SIGN.pad * 2}., ${SIGN.h + SIGN.pad * 2}.);
const vec2 HOLE = vec2(${O.x}, ${O.y});
// page to the letters' own units, the view gone in toward the hole
vec2 there() { vec2 p = (vec2(uv.x, 1. - uv.y) * uRes - uMid) / uPer; return HOLE + (p - HOLE) / uZoom; }
vec2 on(vec2 p) { return (p + ${SIGN.pad}.) / SIZE; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// smoke: four sizes of it, each turned against the last so that no grid shows
float smoke(vec2 p) { float a = .5, v = 0.; for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return v; }
float solid(vec2 p) { vec2 q = on(p); vec2 e = step(vec2(0.), q) * step(q, vec2(1.)); return texture(uPaint, q).a * (1. - texture(uShot, q).r) * e.x * e.y; }
// the light behind: a low sun in mist
float behind(vec2 p) { vec2 d = (p - uSun) * vec2(1., 1.25); float r = length(d); return exp(-r / 50.) * 1.25 + exp(-r / 120.) * .26; }
`;
/** the light that comes round the letters and through the holes, half the size: walked from each point toward the sun */
const RAYS = `${COMMON}
void main() {
  vec2 p = there(), to = uSun - p; float far = length(to); vec2 st = to / 40.;
  float a = 0., w = 1., sum = 0.; vec2 q = p + st * hash(gl_FragCoord.xy + fract(uTime) * 61.);
  for (int i = 0; i < 40; i++) { a += (1. - solid(q)) * behind(q) * w; sum += w; w *= .955; q += st; }
  float mist = .45 + 1.1 * smoke(p * .012 + vec2(uTime * .045, -uTime * .02));
  o = vec4(a / sum * mist);
}`;
const FACE = `${COMMON}
uniform sampler2D uRelief, uRays; uniform vec3 uTorch; uniform vec4 uHot[${HOT}]; uniform float uOpen, uGone;
float high(vec2 p) { return -texture(uShot, on(p)).b * 1.5; }
void main() {
  vec2 p = there(), q = on(p), px = 1. / (uPer * uZoom) * vec2(1.); float e = max(.32, px.x);
  float s = solid(p), rays = texture(uRays, uv).r, day = uDay;
  vec3 cold = vec3(.46, .56, .68), warm = mix(vec3(1., .36, .1), vec3(1., .47, .17), day), sky = mix(cold * .22, warm * 1.35, smoothstep(.0, .6, day));
  // the mist behind the sign, and the light in it
  float glow = behind(p); vec3 c = vec3(.0045, .0058, .007) + sky * glow * (.05 + day * .34) * (.55 + .9 * smoke(p * .01 + uTime * .02));
  if (s > .003) {
    vec4 paint = texture(uPaint, q); vec3 shot = texture(uShot, q).rgb, al = paint.rgb * paint.rgb;
    // where it is struck the wood is split and pale, and the helmet's steel bare
    float wood = step(${WOOD}., p.y);
    al = mix(al, mix(vec3(.055, .05, .047), vec3(.3, .19, .1), wood) * (.6 + .8 * noise(p * vec2(1.1, 3.))), clamp(shot.g, 0., 1.));
    vec3 way = texture(uRelief, q).rgb * 2. - 1.;
    vec3 n = normalize(vec3(way.x, -way.y, max(way.z, .05)) + vec3(high(p - vec2(e, 0.)) - high(p + vec2(e, 0.)), high(p - vec2(0., e)) - high(p + vec2(0., e)), 0.) / (2. * e * .9));
    // the torch, held a little off to the side of the eye
    vec3 l = vec3(uTorch.xy - p, 70.); float d = length(l); l /= d; float spot = uTorch.z * exp(-dot(uTorch.xy - p, uTorch.xy - p) / 9500.) * 1.5;
    float hz = max(0., dot(n, normalize(l + vec3(0., 0., 1.)))), gloss = mix(.05, .3, shot.g * (1. - wood)) * pow(hz, 34.);
    vec3 f = al * (cold * (.09 + .1 * day) + vec3(1., .93, .82) * spot * 1.25 * max(0., dot(n, l) * 1.15 - .1)) + vec3(1., .93, .82) * gloss * spot;
    // the day round its edges
    float rim = clamp(1. - solid(p + normalize(uSun - p + .001) * 1.7), 0., 1.) + .5 * clamp(1. - solid(p + normalize(uSun - p + .001) * 4.), 0., 1.);
    f += sky * rim * (.03 + day * .5) * glow * (al * 2.2 + .1);
    // steel just shot glows, and goes out
    for (int i = 0; i < ${HOT}; i++) { vec4 h = uHot[i]; float r = length(p - h.xy) / h.w, hot = exp(-h.z * 2.6) * smoothstep(1.7, .9, r) * step(0., h.z); f += vec3(2.6, .72, .12) * hot * hot * mix(1.6, .5, wood); }
    c = mix(c, f, s);
  }
  // (little of it lies over what stands there: there is far more open sky about a cross than there was about a word)
  c += sky * rays * (.05 + day * .34) * mix(1., .3, s);
  // the torch's own beam in the damp air
  c += vec3(.9, .95, 1.) * uTorch.z * .012 * exp(-length(uTorch.xy - p) / 60.);
  for (int i = 0; i < ${HOT}; i++) { vec4 h = uHot[i]; float r = length(p - h.xy), t = h.z; if (t >= 0. && t < 1.4) { c += vec3(1., .72, .4) * exp(-t * 26.) * exp(-r / (7. * h.w * .3 + 3.)) * 1.6; float puff = 3. + 24. * (1. - exp(-t * 2.6)); c += (cold * .05 + sky * .2) * smoothstep(puff, 0., length(p - h.xy + vec2(0., t * 7.))) * exp(-t * 2.4) * (.4 + noise(p * .22 + t)); } }
  // gone through: the light takes the edges, and the hole is open on what is behind
  float hole = texture(uShot, q).r * uOpen; vec2 v = uv - .5; c *= 1. - dot(v, v) * .75;
  c = c / (1. + c * .5); c = pow(max(c, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .55); c += (hash(gl_FragCoord.xy + fract(uTime * 7.)) - .5) * .014;
  float a = (1. - hole * step(-${SIGN.pad}., p.x)) * (1. - uGone); o = vec4(c * a, a);
}`;
/** the sparks a round throws off the steel */
const SPARKS_V = `#version 300 es
precision highp float; uniform vec2 uRes, uMid; uniform float uPer, uZoom, uDpr; uniform vec4 uHot[${HOT}]; out float heat;
float h1(float n) { return fract(sin(n * 91.17) * 4373.13); }
void main() {
  int i = gl_VertexID / 26, k = gl_VertexID % 26; vec4 h = uHot[i]; float n = float(k) + floor(h.x * 13.) + h.y * 7., t = h.z, a = h1(n) * 6.283, v = (24. + 120. * h1(n + 3.) * h1(n + 5.)), life = .22 + .7 * h1(n + 9.);
  vec2 p = h.xy + vec2(cos(a), sin(a) - .35) * v * (1. - exp(-t * 3.4)) / 3.4 + vec2(0., 78. * t * t); heat = t < 0. || t > life ? 0. : 1. - t / life;
  vec2 g = (${`vec2(${O.x}, ${O.y})`} + (p - ${`vec2(${O.x}, ${O.y})`}) * uZoom) * uPer + uMid; g = g / uRes * 2. - 1.; gl_Position = vec4(g.x, -g.y, 0., heat > 0. ? 1. : 0.); gl_PointSize = (1.2 + 2. * h1(n + 1.)) * uDpr * min(uZoom, 3.);
}`;
const SPARKS_F = `#version 300 es
precision highp float; in float heat; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .2, r) * heat; o = vec4(vec3(1., .3 + .55 * heat, .06 + .6 * heat * heat) * a, 0.); }`;

let gl: WebGL2RenderingContext | null = null, canvas: OffscreenCanvas;
let w = 1, h = 1, dpr = 1, on = true, calm = false, began = 0, still: number | null = null;
let at = 0, day = 0, endAt = -1, told = false, fired = 0;
const torch = { x: 90, y: 40, to: null as [number, number] | null, on: 0 }, hot: { x: number; y: number; t: number; r: number }[] = [];
let progs: Record<string, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }> = {};
let paintT: WebGLTexture, reliefT: WebGLTexture, shotT: WebGLTexture, raysT: WebGLTexture, raysF: WebGLFramebuffer, rw = 0, rh = 0;
let mask: OffscreenCanvasRenderingContext2D, alpha: Uint8ClampedArray, dirty = false;
const AW = 300, AH = 300;
const rnd = (() => { let s = 7; return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); })();

function program(vs: string, fs: string) {
  const g = gl!, p = g.createProgram()!;
  for (const [kind, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getAttachedShaders(p)!.map((s) => g.getShaderInfoLog(s)).join('\n'));
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i)!.name; u[n.replace('[0]', '')] = g.getUniformLocation(p, n); }
  return { p, u };
}
function texture(img: ImageBitmap | null, tw = 0, th = 0) {
  const g = gl!, t = g.createTexture()!;
  g.bindTexture(g.TEXTURE_2D, t);
  if (img) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img), g.generateMipmap(g.TEXTURE_2D);
  else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, tw, th, 0, g.RGBA, g.UNSIGNED_BYTE, null);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, img ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE), g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  return t;
}

/** a hole punched in the plate: red what is open, green what is bare of paint, blue how far the steel is pushed in */
function punch(x: number, y: number, r: number) {
  const g = mask, k = FINE, X = (x + SIGN.pad) * k, Y = (y + SIGN.pad) * k, s = (r / 15) * k, turn = r > 4 ? 0 : rnd() * 6.283;
  g.globalCompositeOperation = 'lighter';
  const dent = g.createRadialGradient(X, Y, r * k * 0.8, X, Y, r * k * 2.5);
  dent.addColorStop(0, 'rgb(0,0,235)'), dent.addColorStop(0.3, 'rgb(0,0,120)'), dent.addColorStop(1, 'rgb(0,0,0)');
  g.fillStyle = dent, g.fillRect(X - r * k * 3, Y - r * k * 3, r * k * 6, r * k * 6);
  g.save(), g.translate(X, Y), g.rotate(turn), g.scale(s, s);
  g.fillStyle = 'rgb(0,255,0)', g.fill(new Path2D(SHOT_CHIP));
  g.fillStyle = 'rgb(255,0,0)', g.fill(new Path2D(SHOT_HOLE));
  g.restore();
  dirty = true;
}
const steelAt = (x: number, y: number) => {
  const i = Math.round(((x + SIGN.pad) / (SIGN.w + SIGN.pad * 2)) * AW), j = Math.round(((y + SIGN.pad) / (SIGN.h + SIGN.pad * 2)) * AH);
  return i >= 0 && j >= 0 && i < AW && j < AH && y < EARTH && alpha[(j * AW + i) * 4 + 3] > 200;
};
function round(x: number, y: number, r: number, t: number) {
  punch(x, y, r);
  hot.unshift({ x, y, t, r });
  hot.length = Math.min(hot.length, HOT);
}
/** one that comes in by itself: on the cross or the helmet, clear of their edges and of where the last one will go */
function stray(t: number) {
  for (let i = 0; i < 40; i++) {
    const x = 80 + rnd() * 155, y = 18 + rnd() * (EARTH - 18), r = 1.5 + rnd() * 0.7;
    if (Math.hypot(x - O.x, y - O.y) > 14 && [[-4, 0], [4, 0], [0, -4], [0, 4]].every(([a, b]) => steelAt(x + a, y + b))) return round(x, y, r, t);
  }
}

const per = () => (Math.min(PLACE.most, w * PLACE.wide, h * PLACE.high) * dpr) / SIGN.w;
const middle = (k: number): [number, number] => [w * dpr * 0.5 - (SIGN.w / 2) * k, h * dpr * PLACE.y - (SIGN.h / 2) * k];

function draw(now: number) {
  const g = gl!, t = still ?? (now - began) / 1000;
  while (fired < ROUNDS.length && at >= ROUNDS[fired]) { if (!calm) stray(still === null ? t : t - (at - ROUNDS[fired]) * 20); fired++; }
  // (the day comes up after the bar, never in a jump)
  day = still !== null ? at : day + (at - day) * 0.03;
  let zoom = 1, open = 0, gone = 0;
  if (endAt >= 0) {
    const e = t - endAt, u = Math.max(0, (e - 0.3) / (THROUGH - 0.3));
    zoom = calm ? 1 : Math.exp(Math.pow(Math.min(1, u), 2.2) * 5.6), open = Math.min(1, u * 5), gone = calm ? Math.min(1, u * 1.6) : Math.max(0, (u - 0.72) / 0.28);
    if (u >= 1 && !told) (told = true), (on = still !== null), scope.postMessage('through');
  }
  const k = per(), mid = middle(k), wander: [number, number] = [SIGN.w * (0.47 + 0.26 * Math.sin(t * 0.42 - 1.2)), 104 + 52 * Math.sin(t * 0.77)], to = torch.to ?? wander, ease = still !== null ? 1 : torch.to ? 0.22 : 0.04;
  torch.x += (to[0] - torch.x) * ease, torch.y += (to[1] - torch.y) * ease, torch.on = still !== null ? 1 : Math.min(1, torch.on + 0.02);
  if (dirty) { g.bindTexture(g.TEXTURE_2D, shotT), g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, mask.canvas), g.generateMipmap(g.TEXTURE_2D), g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); dirty = false; }
  // (it stands behind the O from the first: the last shot lets it out)
  const sun: [number, number] = [O.x + 7 * Math.sin(t * 0.21), O.y + 5 * Math.sin(t * 0.13)], last = endAt >= 0 ? Math.min(1, (t - endAt) * 5) : 0;
  if (last) (sun[0] += (O.x - sun[0]) * last), (sun[1] += (O.y - sun[1]) * last);
  const hots = new Float32Array(HOT * 4).fill(-1);
  hot.forEach((q, i) => hots.set([q.x, q.y, t - q.t, q.r], i * 4));
  const use = (n: string) => {
    const { p, u } = progs[n];
    g.useProgram(p), g.uniform2f(u.uRes ?? null, w * dpr, h * dpr), g.uniform2f(u.uMid ?? null, ...mid), g.uniform1f(u.uPer ?? null, k), g.uniform1f(u.uZoom ?? null, zoom), g.uniform1f(u.uTime ?? null, t), g.uniform1f(u.uDay ?? null, day + last * 0.1), g.uniform2f(u.uSun ?? null, ...sun), g.uniform1f(u.uDpr ?? null, dpr);
    g.uniform4fv(u.uHot ?? null, hots), g.uniform3f(u.uTorch ?? null, torch.x, torch.y, torch.on * (1 - last * 0.5)), g.uniform1f(u.uOpen ?? null, open), g.uniform1f(u.uGone ?? null, gone);
    for (const [i, [name, tex]] of ([['uPaint', paintT], ['uShot', shotT], ['uRelief', reliefT], ['uRays', raysT]] as const).entries()) if (u[name] && !(n === 'rays' && name === 'uRays')) g.activeTexture(g.TEXTURE0 + i), g.bindTexture(g.TEXTURE_2D, tex), g.uniform1i(u[name], i);
    g.activeTexture(g.TEXTURE0);
  };
  g.disable(g.BLEND), g.bindFramebuffer(g.FRAMEBUFFER, raysF), g.viewport(0, 0, rw, rh), use('rays'), g.drawArrays(g.TRIANGLES, 0, 3);
  g.bindFramebuffer(g.FRAMEBUFFER, null), g.viewport(0, 0, canvas.width, canvas.height), use('face'), g.drawArrays(g.TRIANGLES, 0, 3);
  if (!calm && !open) g.enable(g.BLEND), g.blendFunc(g.ONE, g.ONE), use('sparks'), g.drawArrays(g.POINTS, 0, 26 * HOT);
}

let asked = false;
function next() {
  if (asked || !on || !gl) return;
  asked = true;
  scope.requestAnimationFrame((now) => {
    asked = false;
    if (!on || !gl) return;
    draw(now);
    if (still === null) next();
  });
}

function size() {
  if (!gl) return;
  // (no more points than a full high-definition picture has: it is mist and dark)
  const k = Math.min(1, Math.sqrt((1920 * 1080) / (w * h * dpr * dpr)));
  dpr *= k;
  canvas.width = Math.round(w * dpr), canvas.height = Math.round(h * dpr);
  rw = canvas.width >> 1, rh = canvas.height >> 1;
  raysT && gl.deleteTexture(raysT);
  raysT = texture(null, rw, rh);
  raysF ??= gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, raysF), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, raysT, 0);
}
const units = ([x, y]: [number, number]): [number, number] => { const k = per(), m = middle(k); return [(x * dpr - m[0]) / k, (y * dpr - m[1]) / k]; };

scope.onmessage = ({ data: d }) => {
  if (d.w) (w = d.w), (h = d.h!), (dpr = d.dpr!);
  if (d.canvas) {
    canvas = d.canvas;
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    progs = { rays: program(QUAD, RAYS), face: program(QUAD, FACE), sparks: program(SPARKS_V, SPARKS_F) };
    mask = new OffscreenCanvas(MW, MH).getContext('2d')!;
    mask.fillStyle = '#000', mask.fillRect(0, 0, MW, MH);
    const small = new OffscreenCanvas(AW, AH).getContext('2d')!;
    small.drawImage(d.paint!, 0, 0, AW, AH);
    alpha = small.getImageData(0, 0, AW, AH).data;
    paintT = texture(d.paint!), reliefT = texture(d.relief!), shotT = texture(null, MW, MH);
    dirty = true;
    size();
    began = performance.now();
    scope.postMessage('ready');
  } else if (d.w) size();
  if (d.calm !== undefined) calm = d.calm;
  if (d.still !== undefined) { still = d.still; began = 0; }
  if (d.at !== undefined) at = d.at;
  const now = still ?? (performance.now() - began) / 1000;
  if (d.torch !== undefined) torch.to = d.torch && units(d.torch);
  if (d.shot && gl && endAt < 0) {
    const [x, y] = units(d.shot), hit = steelAt(x, y);
    if (hit) round(x, y, 1.8 + rnd() * 0.5, now);
    scope.postMessage(hit ? 'hit' : 'missed');
  }
  if ((d.end || d.ended !== undefined) && gl && endAt < 0) (endAt = now - (d.ended ?? 0)), round(O.x, O.y, 4.8, endAt);
  if (d.on !== undefined) on = d.on;
  next();
};
