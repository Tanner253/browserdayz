/**
 * The colour of what is seen carried out over what is not, so that no small copy of a picture takes the black or white it
 * was cut from into a leaf's edge. `px` RGBA, square, `w` a power of two; a pixel at least `solid` opaque is a leaf's own.
 */
export function bleed(px, w, solid = 100) {
  const levels = [{ w, c: Float32Array.from({ length: w * w * 4 }, (_, i) => ((i & 3) === 3 ? (px[i] >= solid ? 1 : 0) : px[i] * (px[i | 3] >= solid ? 1 : 0))) }];
  while (levels.at(-1).w > 1) {
    const { w: W, c } = levels.at(-1), h = W >> 1, d = new Float32Array(h * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) d[(y * h + x) * 4 + k] = c[(2 * y * W + 2 * x) * 4 + k] + c[(2 * y * W + 2 * x + 1) * 4 + k] + c[((2 * y + 1) * W + 2 * x) * 4 + k] + c[((2 * y + 1) * W + 2 * x + 1) * 4 + k];
    levels.push({ w: h, c: d });
  }
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (px[o + 3] >= solid) continue;
    for (let l = 1; l < levels.length; l++) {
      const L = levels[l], i = ((y >> l) * L.w + (x >> l)) * 4;
      if (L.c[i + 3] > 0) { for (let k = 0; k < 3; k++) px[o + k] = L.c[i + k] / L.c[i + 3]; break; }
    }
  }
}
