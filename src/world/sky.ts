// The sky as it is kept (scripts/sky.mjs): a small smooth picture of its light and a sheet of detail over it, 230 KB
// where the photograph itself was 22 MB. Put together here on the card, once: the box of six sides that is looked at,
// with the sun's disc drawn in it and a few high clouds, and the sky without its sun that everything is lit by.

import * as THREE from 'three';
import { assets } from '../core/assets';

export interface SkyFiles {
  base: string;
  detail: string;
  /** which way the sun is, its height with it */
  sun: [number, number, number];
  /** the mean light of the low sky */
  horizon: [number, number, number];
}
const BASE_W = 256, BASE_H = 128;

const LOOK = /* glsl */ `
uniform sampler2D tBase;
uniform sampler2D tDetail;
uniform vec3 uSun;
uniform float uDisc;
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n31(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n31(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
vec3 skyAt(vec3 d) {
  float u = atan(d.z, d.x) * RECIPROCAL_PI2 + 0.5, down = acos(clamp(d.y, -1.0, 1.0));
  // (read by hand between its points, no lower than the horizon's own row where the sheet lies over it, as it was made)
  float v = down * RECIPROCAL_PI;
  vec3 low = textureLod(tBase, vec2(u, d.y > -0.0872 ? min(v, 0.5 - 0.5 / ${BASE_H}.0) : v), 0.0).rgb;
  vec3 fine = d.y > -0.0872 ? textureLod(tDetail, vec2(u, down / (PI * 95.0 / 180.0)), 0.0).rgb * 2.0 : vec3(1.0);
  vec3 c = low * fine;
  float mu = dot(d, uSun);
  // High ice cloud, drawn out along the wind: a slow mass says where, and finer threads tear it.
  if (d.y > 0.02) {
    vec2 q = d.xz / (d.y + 0.35);
    vec2 w = vec2(q.x * 0.91 - q.y * 0.41, q.x * 0.41 + q.y * 0.91);
    float mass = fbm(vec3(w * vec2(0.9, 1.7), 3.1));
    vec2 bent = w + (vec2(fbm(vec3(w * 2.1, 7.7)), fbm(vec3(w * 2.1, 19.3))) - 0.5) * 0.7;
    float thread = fbm(vec3(bent * vec2(2.2, 11.0), 1.3)), tuft = fbm(vec3(bent * vec2(7.0, 17.0), 5.9));
    float body = smoothstep(0.5, 0.78, mass * 0.72 + thread * 0.38 + tuft * 0.14);
    float veil = body * smoothstep(0.03, 0.24, d.y) * (0.45 + 0.55 * tuft);
    c = mix(c, c * 0.55 + vec3(1.0, 0.97, 0.93) * (0.62 + 0.9 * pow(max(mu, 0.0), 5.0)), veil * 0.62);
  }
  // the sun: its disc, and the glare of the air about it
  float away = acos(clamp(mu, -1.0, 1.0));
  c += uDisc * (vec3(60.0, 54.0, 44.0) * (1.0 - smoothstep(0.0052, 0.0068, away)) + vec3(1.5, 1.3, 1.02) * exp(-away * 34.0));
  return c;
}`;

/** @returns the sky to look at, and the sky to be lit by (still flat: the light's own softening is made from it) */
export async function putSkyTogether(renderer: THREE.WebGLRenderer, f: SkyFiles, side: number) {
  const [raw, sheet] = await Promise.all([assets.raw(f.base), assets.image(f.detail)]);
  const rgb = new Uint16Array(raw), rgba = new Uint16Array(BASE_W * BASE_H * 4);
  for (let i = 0, one = THREE.DataUtils.toHalfFloat(1); i < BASE_W * BASE_H; i++) {
    rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = one;
  }
  const base = new THREE.DataTexture(rgba, BASE_W, BASE_H, THREE.RGBAFormat, THREE.HalfFloatType);
  base.wrapS = THREE.RepeatWrapping;
  base.minFilter = base.magFilter = THREE.LinearFilter;
  base.needsUpdate = true;
  const detail = new THREE.Texture(sheet);
  detail.flipY = false;
  detail.wrapS = THREE.RepeatWrapping;
  detail.minFilter = detail.magFilter = THREE.LinearFilter;
  detail.generateMipmaps = false;
  detail.needsUpdate = true;
  const uniforms = { tBase: { value: base }, tDetail: { value: detail }, uSun: { value: new THREE.Vector3(...f.sun) }, uDisc: { value: 1 } };
  const material = (body: string, vertex: string, face: THREE.Side) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: `varying vec3 vWay;\n#include <common>\n${LOOK}\nvoid main() { ${body} }`, side: face, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
  const was = renderer.getRenderTarget(), wasFace = renderer.getActiveCubeFace(), wasLevel = renderer.getActiveMipmapLevel();

  const seen = new THREE.WebGLCubeRenderTarget(side, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
  seen.texture.minFilter = THREE.LinearFilter;
  seen.texture.generateMipmaps = false;
  const box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), material('gl_FragColor = vec4( skyAt( normalize( vWay ) ), 1.0 );', 'varying vec3 vWay;\nvoid main() { vWay = ( modelMatrix * vec4( position, 0.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', THREE.BackSide));
  new THREE.CubeCamera(1, 10, seen).update(renderer, box as unknown as THREE.Scene);

  // (laid flat as such a photograph is, and without the disc: the sun is a light of its own, and would shine twice)
  uniforms.uDisc.value = 0;
  const flat = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const sheetOf = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    material('float a = ( vWay.x - 0.5 ) * PI2, e = ( vWay.y - 0.5 ) * PI; gl_FragColor = vec4( skyAt( vec3( cos( a ) * cos( e ), sin( e ), sin( a ) * cos( e ) ) ), 1.0 );', 'varying vec3 vWay;\nvoid main() { vWay = vec3( uv, 0.0 ); gl_Position = vec4( position.xy, 0.0, 1.0 ); }', THREE.FrontSide),
  );
  sheetOf.frustumCulled = false;
  renderer.setRenderTarget(flat);
  renderer.render(sheetOf as unknown as THREE.Scene, new THREE.Camera());
  renderer.setRenderTarget(was, wasFace, wasLevel);
  flat.texture.mapping = THREE.EquirectangularReflectionMapping;
  for (const m of [box, sheetOf]) { m.geometry.dispose(); m.material.dispose(); }
  base.dispose();
  detail.dispose();
  return { seen: seen.texture, light: flat };
}
