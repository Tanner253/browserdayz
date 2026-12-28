// The world drawn a little smaller than the screen and brought up to it (2026-12-27; the owner: "performance we need
// super smooth gameplay", with the picture no softer for it). Drawn at 0.77 of the screen each way, a frame has six
// pixels in ten to work out. Brought up by the browser it would be a blur; this is AMD's FidelityFX Super Resolution 1
// (its EASU pass, MIT licence): for each point of the screen it looks at the twelve drawn points about it, finds which
// way the edge there runs, and stretches along the edge and never across it. Its own sharpening pass is folded in here
// as one term, held between the four nearest points so that no edge rings.
import { Uniform, ShaderMaterial, Vector2, NoBlending, type WebGLRenderer, type WebGLRenderTarget, type Texture } from 'three';
import { Pass } from 'postprocessing';

const EASU = /* glsl */ `
uniform sampler2D tDrawn;
uniform vec2 uDrawn;
uniform vec2 uScreen;
// (worked on as the eye sees it: the root of the light)
vec3 at(ivec2 p) { return sqrt(max(texelFetch(tDrawn, clamp(p, ivec2(0), ivec2(uDrawn) - 1), 0).rgb, 0.0)); }
float luma(vec3 c) { return 0.5 * (c.r + c.b) + c.g; }
void lean(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) {
  float x = d - b, y = e - a;
  dir += vec2(x, y) * w;
  float lx = clamp(abs(x) / max(max(abs(d - c), abs(c - b)), 1e-5), 0.0, 1.0), ly = clamp(abs(y) / max(max(abs(e - c), abs(c - a)), 1e-5), 0.0, 1.0);
  len += (lx * lx + ly * ly) * w;
}
void tap(inout vec3 sum, inout float all, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len;
  float d2 = min(dot(v, v), clp), wb = 0.4 * d2 - 1.0, wa = lob * d2 - 1.0;
  float w = (1.5625 * wb * wb - 0.5625) * wa * wa;
  sum += c * w;
  all += w;
}
void main() {
  vec2 pp = gl_FragCoord.xy * uDrawn / uScreen - 0.5, fp = floor(pp);
  pp -= fp;
  ivec2 o = ivec2(fp);
  vec3 b = at(o + ivec2(0, -1)), c = at(o + ivec2(1, -1)), e = at(o + ivec2(-1, 0)), f = at(o), g = at(o + ivec2(1, 0)), h = at(o + ivec2(2, 0));
  vec3 i = at(o + ivec2(-1, 1)), j = at(o + ivec2(0, 1)), k = at(o + ivec2(1, 1)), l = at(o + ivec2(2, 1)), n = at(o + ivec2(0, 2)), q = at(o + ivec2(1, 2));
  float bL = luma(b), cL = luma(c), eL = luma(e), fL = luma(f), gL = luma(g), hL = luma(h), iL = luma(i), jL = luma(j), kL = luma(k), lL = luma(l), nL = luma(n), qL = luma(q);
  vec2 dir = vec2(0.0);
  float len = 0.0;
  lean(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
  lean(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
  lean(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
  lean(dir, len, pp.x * pp.y, gL, jL, kL, lL, qL);
  float r = dot(dir, dir);
  dir = r < 3e-5 ? vec2(1.0, 0.0) : dir * inversesqrt(r);
  len = len * 0.5;
  len *= len;
  float stretch = 1.0 / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  float lob = 0.5 - 0.29 * len, clp = 1.0 / lob, all = 0.0;
  vec3 lo = min(min(f, g), min(j, k)), hi = max(max(f, g), max(j, k)), sum = vec3(0.0);
  tap(sum, all, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, b);
  tap(sum, all, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, c);
  tap(sum, all, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, i);
  tap(sum, all, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, j);
  tap(sum, all, -pp, dir, len2, lob, clp, f);
  tap(sum, all, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, e);
  tap(sum, all, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, k);
  tap(sum, all, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, l);
  tap(sum, all, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, h);
  tap(sum, all, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, g);
  tap(sum, all, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, q);
  tap(sum, all, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, n);
  vec3 up = sum / all, soft = (b + c + e + f + g + h + i + j + k + l + n + q) / 12.0;
  up = clamp(up + (up - soft) * 0.22, lo, hi);
  gl_FragColor = vec4(up * up, 1.0);
  #include <colorspace_fragment>
}`;

export class Upscale extends Pass {
  private drawn = new Vector2();
  // (not `screen`: the library keeps a pass's own triangle under that name, and a size there instead of it meant nothing was
  // ever drawn: at any scale under 1 the last picture stood still on the screen)
  private target = new Vector2();
  constructor() {
    super('Upscale');
    this.needsSwap = false;
    this.fullscreenMaterial = new ShaderMaterial({
      name: 'Upscale',
      uniforms: { tDrawn: new Uniform<Texture | null>(null), uDrawn: new Uniform(this.drawn), uScreen: new Uniform(this.target) },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: EASU,
      blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
    });
  }
  override render(renderer: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget) {
    (this.fullscreenMaterial as ShaderMaterial).uniforms.tDrawn.value = input.texture;
    this.drawn.set(input.width, input.height);
    if (this.renderToScreen) renderer.getDrawingBufferSize(this.target);
    else this.target.set(output.width, output.height);
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
  }
}
