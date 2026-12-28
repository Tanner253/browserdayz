// The sky as it is kept (scripts/sky.mjs): a small smooth picture of its light, a sheet of detail over it, and the far
// country standing on the horizon; under half a megabyte where the photograph itself was 22. Looked at straight from those:
// a box about the eye, drawn last of all that is solid, so that only what no hill or wall hides is painted. (It was put
// together at the start into a box of six pictures: 50 MB of the card, and half as sharp.) What everything is lit by is
// made from the same, once, without the sun: the sun is a light of its own, and would shine twice.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { TOUCH } from '../core/device';
import { FAR_GLSL } from './far-land';
import { KIND_AT } from './ground';
import { BOLT, GREY_AIR_GLSL, weatherUniforms } from './weather-paint';
import { NIGHT_GLSL } from './night-sky';

/** the air's tint away from the sun, over its own colour. Near white, as haze is: at 0.77 0.96 1.13 the far mesas stood on a band of hard blue (2026-12-28) */
export const HAZE_TINT = 'vec3(0.95, 1.01, 1.07)';

export interface SkyFiles {
  base: string;
  detail: string;
  /** the far country (scripts/far-range.mjs), and the degrees over the horizon its picture begins at and is tall */
  range: string;
  rangeFrom: number;
  rangeTall: number;
  /** which way the sun is, its height with it */
  sun: [number, number, number];
  /** the mean light of the low sky */
  horizon: [number, number, number];
}
/** the sky of a grey day (scripts/sky-grey.mjs), read as the other is */
export interface GreyFiles { base: string; detail: string }
const BASE_W = 256, BASE_H = 128;

const LOOK = /* glsl */ `
uniform sampler2D tBase;
uniform sampler2D tDetail;
uniform sampler2D tRange;
uniform vec2 uRange;
uniform vec3 uSun;
uniform vec3 uAir;
uniform vec3 uAirSun;
uniform float uDisc;
uniform float uGain;
uniform sampler2D tGreyBase;
uniform sampler2D tGrey;
uniform float uGrey;
vec3 skyAt(vec3 d) {
  float u = atan(d.z, d.x) * RECIPROCAL_PI2 + 0.5, down = acos(clamp(d.y, -1.0, 1.0));
  // (read by hand between its points, no lower than the horizon's own row where the sheet lies over it, as it was made)
  float v = down * RECIPROCAL_PI;
  vec3 low = textureLod(tBase, vec2(u, d.y > -0.0872 ? min(v, 0.5 - 0.5 / ${BASE_H}.0) : v), 0.0).rgb;
  vec3 c = low;
  if (d.y > -0.0872) { vec3 r = textureLod(tDetail, vec2(u, down / (PI * 95.0 / 180.0)), 0.0).rgb; c *= r / max(1.0 - r, 0.02); }
  // (the clear sky as the eye has it: the photograph was exposed for its clouds, and its blue came out slate, 72 90 107
  // where the desert the owner set as the standard has 106 140 191; its clouds want half as much again too, or they are
  // dingy beside it. What lights the ground takes a third of it)
  float clear = smoothstep(0.12, 0.5, (c.b - c.r) / max(c.b, 1e-4));
  c *= mix(vec3(1.0), mix(vec3(1.7), vec3(1.95, 2.22, 2.45), clear), uDisc > 0.5 ? 1.0 : 0.3);
  // (a grey day: a photograph of its own over this one. It is as bright as the other where it lights the world, and what
  // is left of the day under it is said in one place: Atmosphere.applyLight)
  if (uGrey > 0.0) {
    vec3 g = textureLod(tGreyBase, vec2(u, d.y > -0.0872 ? min(v, 0.5 - 0.5 / ${BASE_H}.0) : v), 0.0).rgb;
    if (d.y > -0.0872) { vec3 r = textureLod(tGrey, vec2(u, down / (PI * 95.0 / 180.0)), 0.0).rgb; g *= r / max(1.0 - r, 0.02); }
    g = mix(vec3(dot(g, vec3(0.2126, 0.7152, 0.0722))), g, 0.55);
    c = mix(c, g * (uDisc > 0.5 ? 1.35 : 1.3), uGrey);
  }
  float mu = dot(d, uSun);
  // (the low air warm on the sun's side, as the photograph's noon was not)
  float low1 = 1.0 - smoothstep(0.0, 0.42, abs(d.y)), near = max(mu, 0.0);
  c *= mix(vec3(1.0), vec3(1.13, 1.0, 0.8), low1 * (0.25 + 0.75 * near * near) * (1.0 - uGrey));
  // (and thick with haze down at the hills, clouds and all: the photograph is from a high clear place, and a wood going off
  // into our air stood pale against its deep blue as if cut out of paper)
  vec3 haze = mix(uAir * mix(${HAZE_TINT}, uAirSun, near * near), ${GREY_AIR_GLSL}, uGrey);
  // (and nothing but haze under the horizon, which is what is seen past the last of the land: the photograph's own ground
  // showed through it there, with an edge round it five degrees down)
  c = mix(c, haze, uDisc > 0.5 ? mix(0.84 * exp(-max(d.y, 0.0) * 10.0), 1.0, smoothstep(0.0, -0.05, d.y)) : 0.84 * exp(-max(d.y, 0.0) * 10.0));
  // the far country: its own light, and over it the air there is between (the colour the near ground goes into as well)
  float up = (PI_HALF - down - uRange.x) / uRange.y;
  if (up > 0.0 && up < 1.0) {
    vec4 far = textureLod(tRange, vec2(u, 1.0 - up), 0.0);
    // (its colour from just under its skyline, and how much of it there is from the skyline itself: read together they
    // gave a dark line round every table-top, the colour running out before the cover did)
    float whole = far.a;
    far = textureLod(tRange, vec2(u, 1.0 - up + 2.5 / 256.0), 0.0);
    // (it stands in its own haze: from a hill or the air its foot was a ruled line all the way round, 2026-12-28)
    float foot = smoothstep(0.0, 0.34, up);
    // (and none of it out over the sea, where its last mesas hung on the horizon as big from the shore as from the canyon)
    foot *= foot * smoothstep(-0.72, -0.4, d.x) * (1.0 - uGrey);
    // (a clearer day than it was baked for: thinner air, and so much more of the rock's own light through it)
    c = mix(c, far.rgb * far.rgb * 1.5 + mix(haze, c, 0.35) * far.a * 0.76, min(1.04 * whole / max(far.a, 0.02), 1.0) * smoothstep(0.02, 0.08, far.a) * foot);
  }
  // the sun: its disc, and the glare of the air about it
  float away = acos(clamp(mu, -1.0, 1.0));
  float bare = 1.0 - uGrey;
  c += bare * bare * bare * max(2.0 * uDisc - 1.0, 0.0) * (vec3(60.0, 54.0, 44.0) * (1.0 - smoothstep(0.0052, 0.0068, away)) + vec3(1.5, 1.3, 1.02) * exp(-away * 34.0));
  return c * uGain;
}`;

export interface FarUniforms { tLand: { value: THREE.Texture | null }; tTops: { value: THREE.Texture | null }; tRock: { value: THREE.Texture | null }; uLandBox: { value: THREE.Vector4 }; uLandTop: { value: number }; uLandSun: { value: THREE.Color }; uLandSky: { value: THREE.Color } }

export interface Sky {
  /** what is looked at (in the scene as it is); how bright it is drawn is `gain` */
  dome: THREE.Mesh;
  gain: { value: number };
  /** the country past the draw distance, painted by the sky (far-land.ts): its picture and its light; none of it while `uLandTop` is 0 */
  land: FarUniforms;
  /** the same laid flat, to be lit by: its owner lets it go once the light is made of it */
  light: THREE.WebGLRenderTarget;
  /** the night: the sun's disc goes out as the stars and the moon come (night-sky.ts) */
  night(much: number): void;
  /** the bolt in it now: `BOLT` */
  bolt: THREE.Vector3;
  /** how much of it is the grey day's (its files must be here: `greyFiles`) */
  grey: { value: number };
  /** the grey day's own files, asked for when the first cloud comes */
  greyFiles(f: GreyFiles): Promise<void>;
  /** lays it flat again as it is now, to be lit by; null where it was let go after the start (a phone) */
  again: (() => void) | null;
}

/** the sky laid flat, this many points across and up, and what it is drawn on for a lamp of the world */
const FLAT = [1024, 512] as const;

/** what the sky is drawn with, filled in when its files are here */
const blank = () => ({
  tBase: { value: null as THREE.Texture | null }, tDetail: { value: null as THREE.Texture | null }, tRange: { value: null as THREE.Texture | null }, uRange: { value: new THREE.Vector2() },
  uWeather: weatherUniforms.uWeather,
  tGreyBase: { value: null as THREE.Texture | null }, tGrey: { value: null as THREE.Texture | null }, uGrey: { value: 0 },
  uSun: { value: new THREE.Vector3() }, uAir: { value: new THREE.Color() }, uAirSun: { value: new THREE.Vector3() },
});
type Sheet = ReturnType<typeof blank>;

const paint = (shared: Sheet, uniforms: Record<string, THREE.IUniform>, body: string, vertex: string, more: THREE.ShaderMaterialParameters, pars = '') =>
  new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader: vertex, fragmentShader: `varying vec3 vWay;\n#include <common>\n${LOOK}\n${pars}\nvoid main() { ${body} }`, blending: THREE.NoBlending, depthWrite: false, fog: false, toneMapped: false, ...more });

/** the sky laid flat, its shader and those that make a light of it asked for: see `askSky` */
export interface AskedSky { shared: Sheet; flat: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; light: THREE.WebGLRenderTarget; pmrem: THREE.PMREMGenerator; /** where the light is to be, if room could be made for it ahead */ room: THREE.WebGLRenderTarget | null }

/**
 * The shaders the world's light is made with, asked for as soon as there is a renderer and drawn with a second or two
 * later, when the sky's files are here. Each was asked for and drawn with in one breath, the page standing still until
 * the card had made it: 0.6 to 1 s of every start (2026-12-27).
 */
export function askSky(renderer: THREE.WebGLRenderer): AskedSky {
  const shared = blank(), was = renderer.getRenderTarget();
  const light = new THREE.WebGLRenderTarget(...FLAT, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const flat = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    paint(shared, { uDisc: { value: 0 }, uGain: { value: 1 } }, 'float a = ( vWay.x - 0.5 ) * PI2, e = ( vWay.y - 0.5 ) * PI; gl_FragColor = vec4( skyAt( vec3( cos( a ) * cos( e ), sin( e ), sin( a ) * cos( e ) ) ), 1.0 );',
      'varying vec3 vWay;\nvoid main() { vWay = vec3( uv, 0.0 ); gl_Position = vec4( position.xy, 0.0, 1.0 ); }', { depthTest: false }),
  );
  flat.frustumCulled = false;
  renderer.setRenderTarget(light);
  renderer.compile(flat, new THREE.Camera());
  // (three's own maker of light keeps the shader it blurs with until it is given a picture, and has no way to ask for it:
  // given the picture's size here, it makes the room and the shader it would then. And they are asked for on a shape it
  // draws with: its own way of asking has one with no points, which is part of what a shader is known by, so that what
  // it asked for was never what it drew with, and that was made at the first drawing with the page stood waiting.)
  type Own = { _setSize?(n: number): void; _allocateTargets?(): THREE.WebGLRenderTarget; _ggxMaterial?: THREE.Material; _equirectMaterial?: THREE.Material; _lodMeshes?: THREE.Mesh[] };
  const pmrem = new THREE.PMREMGenerator(renderer), own = pmrem as unknown as Own;
  let room: THREE.WebGLRenderTarget | null = null;
  if (own._setSize && own._allocateTargets) {
    own._setSize(FLAT[0] / 4);
    room = own._allocateTargets();
    renderer.setRenderTarget(room);
    pmrem.compileEquirectangularShader();
    const shape = own._lodMeshes?.[0]?.geometry;
    if (shape) for (const m of [own._equirectMaterial, own._ggxMaterial]) if (m) renderer.compile(new THREE.Mesh(shape, m), new THREE.Camera());
  }
  renderer.setRenderTarget(was);
  return { shared, flat, light, pmrem, room };
}

/** @param air the colour of the air by day over the gain the sky is drawn with, and of the air on the sun's side as a share of it */
export async function makeSky(renderer: THREE.WebGLRenderer, f: SkyFiles, air: THREE.Color, airSun: THREE.Vector3, asked = askSky(renderer), keep = false): Promise<Sky> {
  const [raw, sheet, range] = await Promise.all([assets.raw(f.base), assets.image(f.detail), assets.image(f.range)]);
  const baseOf = (file: ArrayBuffer) => {
    const rgb = new Uint16Array(file), rgba = new Uint16Array(BASE_W * BASE_H * 4);
    for (let i = 0, one = THREE.DataUtils.toHalfFloat(1); i < BASE_W * BASE_H; i++) {
      rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = one;
    }
    return new THREE.DataTexture(rgba, BASE_W, BASE_H, THREE.RGBAFormat, THREE.HalfFloatType);
  };
  const base = baseOf(raw);
  const picture = (image: ImageBitmap) => {
    const t = new THREE.Texture(image);
    t.flipY = false;
    t.generateMipmaps = false;
    // (24 MB of the page's own on a phone, once the card has them)
    if (TOUCH) t.onUpdate = () => image.close();
    return t;
  };
  const detail = picture(sheet), far = picture(range);
  for (const t of [base, detail, far]) {
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
  }
  const gain = { value: 1 }, D = Math.PI / 180;
  const { shared, flat, light } = asked;
  shared.tBase.value = base;
  shared.tDetail.value = detail;
  shared.tRange.value = far;
  shared.uRange.value.set(f.rangeFrom * D, f.rangeTall * D);
  shared.uSun.value.set(...f.sun);
  shared.uAir.value.copy(air);
  shared.uAirSun.value.copy(airSun);
  const land: FarUniforms = { tLand: { value: null }, tTops: { value: null }, tRock: { value: null }, uLandBox: { value: new THREE.Vector4() }, uLandTop: { value: 0 }, uLandSun: { value: new THREE.Color() }, uLandSky: { value: new THREE.Color() } };
  const uDisc = { value: 1 }, uStars = { value: 0 }, uBolt = { value: new THREE.Vector3() };
  const dome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 12),
    paint(shared, { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uDisc, uStars, uBolt, uGain: gain, ...land }, `vec3 d = normalize( vWay ), c;
  float px = length( fwidth( d ) ) * 0.7, land = 0.0;
  vec3 ground = vec3( 0.0 );
#ifdef USE_FOG
  if ( uLandTop > 0.0 && vReach > 10.0 ) land = landSeen( d, px, ground );
  if ( land > 0.99 ) { gl_FragColor = vec4( ground, 1.0 ); return; }
#endif
  c = skyAt( d );
  if ( uStars > 0.0 ) c = nightAt( d, c, px );
  if ( uBolt.y > 0.01 ) c += boltIn( d, px );
  gl_FragColor = vec4( mix( c, ground, land ), 1.0 );`,
      // It stands where the haze has closed (fog_fragment in atmosphere.ts), a little inside the camera's reach, and what is
      // past it goes behind it: a hill out there is all haze, and was a flat blue piece cut out of the mesas (2026-12-27).
      // (its depth is written nowhere: what asks how far off a thing is still finds the hill)
      `varying vec3 vWay;
varying float vReach;
void main() {
  vWay = position;
  float reach = projectionMatrix[ 3 ][ 3 ] < 0.5 ? projectionMatrix[ 3 ][ 2 ] / ( projectionMatrix[ 2 ][ 2 ] + 1.0 ) * 0.97 : 1.0;
  vReach = reach;
  gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position * reach, 1.0 );
  if ( projectionMatrix[ 3 ][ 3 ] >= 0.5 ) gl_Position.z = gl_Position.w;
}`, { side: THREE.BackSide, fog: true }, `${NIGHT_GLSL}\n${BOLT}\n#include <fog_pars_fragment>\n#ifdef USE_FOG\n#define ROCK_AT ${KIND_AT.crag}.0\n${FAR_GLSL}\n#endif`),
  );
  dome.name = 'sky';
  dome.frustumCulled = dome.matrixAutoUpdate = false;
  dome.renderOrder = 1e6;
  dome.raycast = () => {};

  const was = renderer.getRenderTarget(), wasFace = renderer.getActiveCubeFace(), wasLevel = renderer.getActiveMipmapLevel();
  renderer.setRenderTarget(light);
  renderer.render(flat as unknown as THREE.Scene, new THREE.Camera());
  renderer.setRenderTarget(was, wasFace, wasLevel);
  light.texture.mapping = THREE.EquirectangularReflectionMapping;
  if (!keep) { flat.geometry.dispose(); flat.material.dispose(); }
  // (over a half it is the sky that is looked at, not the one that lights: `skyAt`)
  const night = (much: number) => { uStars.value = much; uDisc.value = 1 - 0.499 * Math.min(1, much * 3); };
  const again = () => {
    const now = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    renderer.setRenderTarget(light);
    renderer.render(flat as unknown as THREE.Scene, new THREE.Camera());
    renderer.setRenderTarget(now, face, level);
  };
  const greyFiles = async (g: GreyFiles) => {
    const [gRaw, gSheet] = await Promise.all([assets.raw(g.base), assets.image(g.detail)]);
    const [b, s] = [baseOf(gRaw), picture(gSheet)];
    for (const t of [b, s]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
    shared.tGreyBase.value = b;
    shared.tGrey.value = s;
  };
  return { dome, gain, land, light, night, bolt: uBolt.value, grey: shared.uGrey, greyFiles, again: keep ? again : null };
}
