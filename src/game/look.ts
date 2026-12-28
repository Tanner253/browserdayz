// What a survivor looks like: jacket and trouser colours, skin, hair. Everything is derived
// from the player's name, so every client draws the same person without the server having
// to say anything about it.
//
// The character's texture has its clothes painted in neutral grey. A second texture marks
// which texels are jacket (red), trousers (green) and boots (blue); the body material
// multiplies the grey by this player's colours there, and the skin tone everywhere else.

import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assets } from '../core/assets';
import { BODY_BUMP, BODY_DECL, BODY_GRAIN, BODY_LIGHT } from './body-look';

const MASK_URL = 'assets/characters/survivor_mask.webp';

/** the bodies there are: a survivor (every player), and the infected's (BODIES in src/game/infected-kinds.ts, scripts/infected.mjs) */
export type BodyFile = 'survivor' | `zombie_${string}`;

const characters = new Map<BodyFile, Promise<GLTF>>();

/**
 * A character file, parsed once and kept for good: every body in the world is a copy of
 * one, sharing its geometry and textures, however late it walks in.
 */
export function loadCharacter(file: BodyFile = 'survivor'): Promise<GLTF> {
  let c = characters.get(file);
  if (!c) characters.set(file, (c = assets.loadGLTF(`assets/characters/${file}.glb`)));
  return c;
}

export const HAIR_STYLES = ['hair_buzzed', 'hair_parted', 'hair_long'] as const;
export const BEARD = 'hair_beard';

export interface Look {
  jacket: THREE.Color;
  trousers: THREE.Color;
  /** multiplied into the skin */
  skin: THREE.Color;
  hairColor: THREE.Color;
  /** index into HAIR_STYLES, or -1 for a shaved head */
  hair: number;
  beard: boolean;
}

// Field clothing: olive, coyote, ranger green, field grey, khaki, black. (There were a rust,
// a maroon, a teal and two blues among these when the body wore a civilian's jacket. On a
// soldier's suit they were a tracksuit. There are as many colours as there were, so nobody's
// other looks change with it.)
const JACKETS = [0x4b5235, 0x5a4a36, 0x3a3f45, 0x4d4f4c, 0x5c4a34, 0x33452f, 0x232527, 0x7a6a4c, 0x54563c, 0x454a3a, 0x6a6048, 0x2b3327];
const TROUSERS = [0x3a3d38, 0x6b5f47, 0x3d4430, 0x2a2b2d, 0x4a3b2c, 0x555a5c, 0x343d33];
const SKIN = [0xffffff, 0xfff1e6, 0xe2cdbf, 0xb9957f, 0x8a6a57, 0x5e4538];
const HAIR = [0x17120e, 0x2b1d14, 0x4a3221, 0x6e5235, 0x8d7448, 0x7c7a76, 0x5c2a17];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // a few rounds more: names that differ in one letter should not look alike
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

export function lookFor(seed: string): Look {
  let h = hash(seed || 'survivor');
  const pick = (n: number) => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return Math.floor((h / 4294967296) * n);
  };
  const jacket = pick(JACKETS.length);
  const trousers = pick(TROUSERS.length);
  const skin = pick(SKIN.length);
  const hairColor = pick(HAIR.length);
  const style = pick(HAIR_STYLES.length + 1);
  const beard = pick(5) < 2;
  return {
    jacket: new THREE.Color(JACKETS[jacket]),
    trousers: new THREE.Color(TROUSERS[trousers]),
    skin: new THREE.Color(SKIN[skin]),
    hairColor: new THREE.Color(HAIR[hairColor]),
    hair: style < HAIR_STYLES.length ? style : -1,
    beard,
  };
}

/** the painted cloth is a mid grey: this brings a colour multiplied into it back up to itself */
const CLOTH_GAIN = 1.85;

/** how many bloodstains one body can carry at once (the oldest is painted over) */
export const MAX_WOUNDS = 8;

export interface LookUniforms {
  /** bloodstains: where on the body at rest (xyz) and how big (w: 0 none, under 0 as big as it says and old, gone brown) */
  uWounds: { value: THREE.Vector4[] };
  tLook: { value: THREE.Texture };
  uJacket: { value: THREE.Color };
  uTrousers: { value: THREE.Color };
  uSkin: { value: THREE.Color };
}

export function lookUniforms(): LookUniforms {
  const tLook = assets.texture(MASK_URL);
  // glTF texture coordinates: the image is not flipped
  tLook.flipY = false;
  return { uWounds: { value: Array.from({ length: MAX_WOUNDS }, () => new THREE.Vector4(0, 0, 0, 0)) }, tLook: { value: tLook }, uJacket: { value: new THREE.Color(1, 1, 1) }, uTrousers: { value: new THREE.Color(1, 1, 1) }, uSkin: { value: new THREE.Color(1, 1, 1) } };
}

/** one of the infected's: its look's clothes, skin and grime (src/game/infected-look.ts) */
export interface InfectedUniforms extends LookUniforms {
  /** what the colour of the clothes of the upper body and of the legs is turned by (hue, depth of colour, lightness) */
  uUpper: { value: THREE.Matrix3 };
  uLower: { value: THREE.Matrix3 };
  /** where the grime's blotches lie (xyz, an offset into them) and how thick it is (w); and its colour, mud or soot */
  uGrime: { value: THREE.Vector4 };
  uGrimeTint: { value: THREE.Color };
  /** the hair's colour (rgb) and how far it is taken there (w: 0 for a cap or a helmet); and how high on the head, as the body rests, the hair begins */
  uHair: { value: THREE.Vector4 };
  uHairFrom: { value: number };
  /** how much of the skin is blotched, the blood settled in it */
  uMottle: { value: number };
}

export function infectedUniforms(): InfectedUniforms {
  return {
    ...lookUniforms(),
    uUpper: { value: new THREE.Matrix3() },
    uLower: { value: new THREE.Matrix3() },
    uGrime: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGrimeTint: { value: new THREE.Color(0.52, 0.44, 0.34) },
    uHair: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHairFrom: { value: 99 },
    uMottle: { value: 0 },
  };
}

/** a look's paint put on another set of uniforms (a body's own once it is hurt: src/game/avatar/wounds.ts), its wounds left to it */
export function copyInfected(to: InfectedUniforms, from: InfectedUniforms) {
  to.uUpper.value.copy(from.uUpper.value);
  to.uLower.value.copy(from.uLower.value);
  to.uSkin.value.copy(from.uSkin.value);
  to.uGrime.value.copy(from.uGrime.value);
  to.uGrimeTint.value.copy(from.uGrimeTint.value);
  to.uHair.value.copy(from.uHair.value);
  to.uHairFrom.value = from.uHairFrom.value;
  to.uMottle.value = from.uMottle.value;
}

export function setLookUniforms(u: LookUniforms, look: Look) {
  u.uJacket.value.copy(look.jacket).multiplyScalar(CLOTH_GAIN);
  u.uTrousers.value.copy(look.trousers).multiplyScalar(CLOTH_GAIN);
  u.uSkin.value.copy(look.skin);
}

/** what every body's material is told about bloodstains: declared with the rest, worked out after the colour map */
const WOUND_DECL = `uniform vec4 uWounds[${MAX_WOUNDS}];
float woundK;
${BODY_DECL}
float woundHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
// (lumps of no shape in particular, a cell across: waves crossed with waves made a chequerboard of it)
float woundNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(woundHash(i), woundHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(woundHash(i + vec3(0.0, 1.0, 0.0)), woundHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(woundHash(i + vec3(0.0, 0.0, 1.0)), woundHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(woundHash(i + vec3(0.0, 1.0, 1.0)), woundHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`;
const WOUND_CODE = `
  woundK = 0.0;
  float woundNear = 9.0, woundOld = 0.0;
  for (int i = 0; i < ${MAX_WOUNDS}; i++) {
    vec4 wd = uWounds[i];
    if (wd.w == 0.0) continue;
    vec3 off = (vRest - wd.xyz) / abs(wd.w);
    // (it runs down: narrower and further below the hole than it spreads above it)
    if (off.y < 0.0) off = vec3(off.x * (1.0 - off.y * 0.35), off.y * 0.5, off.z * (1.0 - off.y * 0.35));
    float d = length(off);
    if (d < woundNear) { woundNear = d; woundOld = wd.w < 0.0 ? 1.0 : 0.0; }
  }
  // a ragged edge and runs down from it, so a stain is a soaking and not a disc; and a spatter round it (worked out only for what is near one)
  if (woundNear < 1.7) {
    float rag = (woundNoise(vRest * vec3(38.0, 13.0, 38.0)) - 0.5) * 0.75 + (woundNoise(vRest * 90.0) - 0.5) * 0.3;
    woundK = 1.0 - smoothstep(0.45, 1.0, woundNear + rag);
    woundK = max(woundK, smoothstep(0.74, 0.8, woundNoise(vRest * 74.0 + 9.0)) * (1.0 - smoothstep(1.0, 1.7, woundNear)) * 0.7);
  }
  // soaked through in the middle, thinner and brighter at the edge; dried, it is nearer brown than red, and what is under it shows
  vec3 wet = mix(vec3(0.15, 0.007, 0.005), vec3(0.045, 0.0022, 0.0018), smoothstep(0.3, 1.0, woundK)), dry = mix(vec3(0.11, 0.032, 0.018), vec3(0.036, 0.0095, 0.0065), smoothstep(0.3, 1.0, woundK));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(wet, dry, woundOld) * (0.8 + 0.4 * grainK), min(1.0, woundK * 1.25) * mix(0.94, 0.8, woundOld));
  woundK *= 1.0 - 0.85 * woundOld;`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

// A stain is a small sphere fixed to the body as it stands at rest: whatever skin or cloth
// is inside it is soaked. The vertex position before skinning is that rest position, so a
// stain moves with the limb it is on at no cost. Each shape of a body is packed to a scale of
// its own, so its points are first put where the body shape's are (`rest`: see Avatar.load):
// a stain has to fall on the shirt where it falls on the skin under it.
/** heights read as they are packed (see uTall in body-look.ts) */
const AS_IT_IS = new THREE.Vector2(1, 0);
function stained(shader: Shader, rest: THREE.Matrix4, vertexDecl: string, vertexCode: string, fragmentDecl: string, tint: string, tall = AS_IT_IS) {
  shader.uniforms.uRest = { value: rest };
  shader.uniforms.uTall = { value: tall };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform mat4 uRest;\nvarying vec3 vRest;\n${vertexDecl}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = (uRest * vec4(position, 1.0)).xyz;\n${vertexCode}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${fragmentDecl}\n${WOUND_DECL}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, woundK);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BODY_BUMP}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${BODY_LIGHT}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n{\n${tint}\n${BODY_GRAIN}\n${WOUND_CODE}\n}`);
}

/** Shader patch for the body material of the plain body (it must have a colour map): clothes by the mask texture. */
export function lookPatch(shader: Shader, u: LookUniforms, rest = new THREE.Matrix4()) {
  Object.assign(shader.uniforms, u);
  stained(shader, rest, '', '', 'uniform sampler2D tLook;\nuniform vec3 uJacket;\nuniform vec3 uTrousers;\nuniform vec3 uSkin;', `
  vec3 lk = texture2D(tLook, vMapUv).rgb;
  vec3 tint = mix(uSkin, vec3(1.0), min(1.0, lk.r + lk.g + lk.b));
  fleshK = 1.0 - min(1.0, lk.r + lk.g + lk.b);
  tint = mix(tint, uJacket, lk.r);
  tint = mix(tint, uTrousers, lk.g);
  diffuseColor.rgb *= tint;`);
}

/**
 * Shader patch for the bodies of the infected: painted as they came, the clothes of the upper body, of the legs and the
 * skin each tinted by the look the body was given (`_tone` says which of it is which: scripts/infected.mjs; a body
 * without it is left as it came), grime laid on in blotches, and the blood of what is done to it.
 */
export function infectedPatch(shader: Shader, u: InfectedUniforms, rest = new THREE.Matrix4()) {
  Object.assign(shader.uniforms, { uWounds: u.uWounds, uUpper: u.uUpper, uLower: u.uLower, uSkin: u.uSkin, uGrime: u.uGrime, uGrimeTint: u.uGrimeTint, uHair: u.uHair, uHairFrom: u.uHairFrom, uMottle: u.uMottle });
  stained(shader, rest, 'attribute vec4 _tone;\nvarying vec3 vTone;', 'vTone = _tone.rgb;', 'uniform mat3 uUpper;\nuniform mat3 uLower;\nuniform vec3 uSkin;\nuniform vec4 uGrime;\nuniform vec3 uGrimeTint;\nuniform vec4 uHair;\nuniform float uHairFrom;\nuniform float uMottle;\nvarying vec3 vTone;', `
  // (cloth near white stays white, a coat or a clog that hangs over the legs as well: only what has colour takes dye)
  vec3 was = diffuseColor.rgb;
  float dyed = 1.0 - smoothstep(0.42, 0.72, dot(was, vec3(0.299, 0.587, 0.114)));
  vec3 upper = mix(was, max(uUpper * was, 0.0), dyed), lower = mix(was, max(uLower * was, 0.0), dyed);
  float lum = dot(was, vec3(0.299, 0.587, 0.114));
  // (Skin seen at an open collar or through a tear counts as the cloth about it, and turned with its dye was lilac: what
  // was warm and light is kept from going violet, and is ashen.)
  upper.g = max(upper.g, min(upper.r, upper.b) * 0.96 * smoothstep(1.1, 1.3, was.r / max(was.b, 0.01)) * smoothstep(0.06, 0.16, lum));
  // (Dead: most of the red gone out of the skin before its cast is laid on, blotched where the blood has settled in it,
  // each body's in places of its own, and the veins showing. It was one hue laid over living skin, and one in five of
  // them came out violet, 2026-12-27.)
  float mottle = smoothstep(0.5, 0.85, woundNoise(vRest * 9.0 + uGrime.zxy * 1.7)) * uMottle;
  vec3 skin = mix(was, vec3(lum), 0.45) * uSkin * mix(vec3(1.0), vec3(0.62, 0.47, 0.46), mottle);
  fleshK = vTone.b;
  deadK = 1.0;
  if (vTone.b > 0.01) {
    float vein = 1.0 - smoothstep(0.0, 0.055, abs(woundNoise(vRest * 21.0 + uGrime.yzx) - 0.5));
    skin *= mix(vec3(1.0), vec3(0.72, 0.76, 0.8), vein * (0.3 + 0.7 * uMottle) * 0.6);
  }
  // (its lit and its hollow parts further apart, as living faces on these cards have them: at 15 m the dead's was a blur)
  skin *= mix(0.7, 1.12, smoothstep(0.02, 0.3, lum));
  // (the hair: what is dark on the head above where the hair begins, or, of a kind whose hair is painted
  // white (its w over one: the old man), white and of no colour, taken to the look's colour, its strands' light and dark kept, and strands and locks laid in it: the nurse's is painted black, and made
  // grey it was one flat white, 2026-12-27)
  float above = smoothstep(uHairFrom - 0.03, uHairFrom + 0.03, vRest.y) * min(uHair.w, 0.9), vivid = (max3(was) + max3(-was)) / max(max3(was), 0.001);
  float white = smoothstep(0.26, 0.42, lum) * (1.0 - smoothstep(0.1, 0.2, vivid)) * step(1.5, uHair.w) * smoothstep(uHairFrom - 0.09, uHairFrom, vRest.y);
  float hair = max((1.0 - smoothstep(0.14, 0.3, lum)) * above, white);
  if (hair > 0.01) {
    float px = max(length(dFdx(vRest)), length(dFdy(vRest)));
    float locks = (woundNoise(vRest * vec3(92.0, 13.0, 78.0)) - 0.5) * (1.0 - smoothstep(0.005, 0.02, px)), fine = (woundNoise(vRest * vec3(440.0, 38.0, 390.0)) - 0.5) * (1.0 - smoothstep(0.001, 0.0042, px));
    vec3 strands = uHair.rgb * mix(0.2 + lum * 4.5, 0.12 + lum * 0.72, white) * (1.0 + locks * (1.15 + 0.6 * white) + fine * (0.95 + 0.45 * white));
    skin = mix(skin, strands, hair);
  }
  fleshK *= 1.0 - hair;
  diffuseColor.rgb = upper * vTone.r + lower * vTone.g + skin * vTone.b + was * (1.0 - min(1.0, vTone.r + vTone.g + vTone.b));
  // (blotches a hand or two across, thickest in their middles, mud or soot; thicker on the face and hands, which nothing covered)
  float grime = min(1.0, smoothstep(0.42, 0.9, woundNoise(vRest * 6.0 + uGrime.xyz) * 0.7 + woundNoise(vRest * 17.0 + uGrime.zxy) * 0.3) * uGrime.w * (1.0 + vTone.b * 0.6));
  diffuseColor.rgb *= mix(vec3(1.0), uGrimeTint, grime);`);
}

/**
 * Shader patch for a survivor's own body (src/game/survivors.ts) and for what they wear: painted as it came, and taking
 * nothing but the blood of what is done to it. `flesh`: a body, whose skin is told from its shirt and shorts by its colour.
 */
export function stainPatch(shader: Shader, u: LookUniforms, rest = new THREE.Matrix4(), flesh = false, tall?: THREE.Vector2) {
  Object.assign(shader.uniforms, { uWounds: u.uWounds });
  stained(shader, rest, '', '', '', flesh ? `
  float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  fleshK = smoothstep(0.3, 0.42, (most - least) / max(most, 0.001)) * smoothstep(0.02, 0.05, most);` : '', tall);
}

/**
 * What the suit's cloth is, on average, as light. A player's own colour is put in its place:
 * the weave, the seams and the wear stay, and the olive becomes that colour. (The uniforms
 * carry CLOTH_GAIN, which the painted grey of the plain body needed; it is taken off here.)
 */
const SUIT_CLOTH = [0.0818, 0.0744, 0.0435].map((v) => (1 / (v * CLOTH_GAIN)).toFixed(3)).join(', ');
/** how far toward the player's colour it goes: all the way looked dyed */
const SUIT_OWN = '0.7';

/**
 * Shader patch for every material of the suit (scripts/suit.mjs). Which of the body shape is
 * jacket and which trousers is said point by point (`_tone`: red, green); the other pieces
 * have no such thing and keep their own colour.
 */
export function suitPatch(shader: Shader, u: LookUniforms, rest = new THREE.Matrix4()) {
  Object.assign(shader.uniforms, { uWounds: u.uWounds, uJacket: u.uJacket, uTrousers: u.uTrousers });
  stained(shader, rest, 'attribute vec4 _tone;\nvarying vec3 vTone;', 'vTone = _tone.rgb;', 'uniform vec3 uJacket;\nuniform vec3 uTrousers;\nvarying vec3 vTone;', `
  vec3 own = mix(vec3(1.0), uJacket * vec3(${SUIT_CLOTH}), vTone.r * ${SUIT_OWN});
  own = mix(own, uTrousers * vec3(${SUIT_CLOTH}), vTone.g * ${SUIT_OWN});
  diffuseColor.rgb *= own;`);
}
