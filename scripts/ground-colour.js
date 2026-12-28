// The page's half of scripts/ground-colour.mjs: the computer's ground in one small picture, a point to every two metres.
const g = window.__game, W = g.s.world, t = g.s.terrain;
const { layGround, KIND_NAMES } = await import('/src/world/ground.ts');
const { WORLD_NX: NX, WORLD_NZ: NZ } = await import('/src/world/worldgen.ts');
for (let k = 0; k < 200 && !t.means.length; k++) await new Promise((r) => setTimeout(r, 100));
const { weights } = layGround(W, true), M = t.means, c = document.createElement('canvas'); c.width = NX; c.height = NZ;
const x = c.getContext('2d'), im = x.createImageData(NX, NZ), enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), snow = KIND_NAMES.map((n) => /snow/.test(n));
const seen = KIND_NAMES.map(() => 0);
for (let i = 0; i < NX * NZ; i++) {
  let s = 0, r = 0, gr = 0, b = 0;
  for (let k = 0; k < KIND_NAMES.length; k++) { if (snow[k]) continue; const w = weights[k >> 2][i * 4 + (k & 3)]; if (!w) continue; seen[k] += w; s += w; r += w * M[k * 3]; gr += w * M[k * 3 + 1]; b += w * M[k * 3 + 2]; }
  if (!s) { s = 1; r = M[15]; gr = M[16]; b = M[17]; }
  im.data.set([enc(r / s), enc(gr / s), enc(b / s), 255], i * 4);
}
x.putImageData(im, 0, 0);
return JSON.stringify({ kinds: KIND_NAMES.map((n, k) => `${n} ${[0, 1, 2].map((q) => M[k * 3 + q].toFixed(3))} ${(seen[k] / 2.55 / NX / NZ).toFixed(1)}%`), png: c.toDataURL('image/png') });
