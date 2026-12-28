// The survivors a player can be, and what they wear over their own skin (the owner, 2026-10-24: "we should make a
// higher quality player model and perhaps even variations"; "those clothes items should be items we bring into the
// game"). Each body is its own file, on the game's skeleton (scripts/survivors.mjs), with no clips: it is put on a
// survivor's own bones by their names, under the suit the character file is drawn in, which is hidden while it is on.

import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assets } from '../core/assets';
import type { Atmosphere } from '../world/atmosphere';
import { stainPatch, type LookUniforms } from './look';
import { BODY_NAMES, REGION, VOICES, bodyFor, hides, pickOf, voiceFor, type Region } from '../sim/survivor';
import { ITEMS } from '../sim/items';

/** the survivors to be picked from, by the number a player's pick is sent as (as DayZ has a few faces to choose from) */
export const BODIES = BODY_NAMES.map((name, n) => ({ name, file: `body_${n}` }));
/** a pick as it may come from anybody: one of BODIES, or none (the suit the game had before them) */
export const bodyOf = (n: unknown): number | null => pickOf(n, BODIES.length);

const KEPT = 'zona.survivor';
/** what this browser keeps of the pick, read once */
let kept: { body?: unknown; voice?: unknown } | null = null;
/** this player's own pick, as this browser keeps it: until they pick, the body their name gives and its voice */
export function chosen(name: string): { body: number; voice: number } {
  if (!kept) {
    try {
      kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
    } catch {
      /* none kept, or not to be read */
    }
    kept ??= {};
  }
  const body = pickOf(kept.body, BODIES.length) ?? bodyFor(name);
  return { body, voice: pickOf(kept.voice, VOICES.length) ?? voiceFor(body) };
}
/** kept for the next time: a body or a voice picked */
export function choose(name: string, pick: { body?: number; voice?: number }) {
  const now = { ...chosen(name), ...pick };
  kept = now;
  try {
    localStorage.setItem(KEPT, JSON.stringify(now));
  } catch {
    /* not kept: it holds for this visit */
  }
  return now;
}

const files = new Map<string, Promise<GLTF>>();
/** a file read once and kept: every survivor that is that body, or wears that thing, draws the one shape and its pictures */
function load(url: string): Promise<GLTF> {
  let p = files.get(url);
  if (!p) files.set(url, (p = assets.loadGLTF(url)));
  return p;
}
const loadBody = (n: number) => load(`assets/characters/${BODIES[n].file}.glb`);

/**
 * A thing worn as it is drawn on the body (scripts/wear.mjs): its model, the parts of the body it hides (`hides` in
 * src/sim/survivor.ts), and the colour it is in: a colour laid on its cloth, or a camouflage (its tile, in
 * assets/tex/camo/), or neither, as it was drawn.
 */
export interface Worn {
  /** the item's, for what is hung over it (a hat over a balaclava: placeWorn in src/game/avatar/gear.ts) */
  id?: string;
  /** none: nothing drawn, the parts only hidden (see bareWorn) */
  model: string;
  /** made for each body apart: its model is `<model>_<body>` (see wornFile) */
  each?: boolean;
  /** cut twice, for the three men (who share one body below the neck) and for Anya: its model is `<model>_m`, `<model>_w` */
  cuts?: boolean;
  hides: number;
  /** the parts it is only partly over (a hip under a hem): drawn a little in from the skin, not hidden (see Hidden) */
  shrinks?: number;
  tint?: number;
  camo?: string;
  /** a shirt worn straight over the body's own, which is drawn under it in its colour (see Hidden.shirt) */
  shirt?: boolean;
  /** the parts of it that something worn over it lies on (a jacket's chest under a vest): drawn a little in, under it */
  under?: number;
  /** and how far, metres (UNDER unsaid) */
  underBy?: number;
  /** the parts of it not drawn at all under what is over it (a high waist under a jacket) */
  underHide?: number;
  /** a trouser leg tucked into what is worn on the foot, below its top (`_hem`, each point's height over the ankle, and
   * a shoe's `top`, scripts/wear.mjs): non-zero to do so */
  tuck?: number;
  /** trousers' shirt hem drawn in (`_band`, the figure's shirt hem that is part of their shape, above the waistband,
   * scripts/wear.mjs), under a shirt worn over the body's own: non-zero to do so, by BAND */
  band?: number;
}

/**
 * What is worn over the clothes as a thing of its own (GEAR in src/game/avatar/gear.ts), and what of a body it lies on:
 * what is worn under it is drawn in there, or a puffy jacket stood out through a vest.
 */
const OVER: Record<string, Region[]> = { chest_rig: ['chest'], armor_vest: ['chest', 'belly'], heavy_armor: ['chest', 'belly', 'shoulder'], life_vest: ['chest', 'belly'], military_belt: ['hips'], hip_pack: ['hips'] };
/** the most that what is hung on a body is moved out over what is worn, metres (see Bulk) */
const BULK = 0.05;
/**
 * Things hung as they are (GEAR) that close round the head: the hair and the scalp are not drawn under them, and under
 * the gas mask the face is drawn a little in (Anya's hair came through a gas mask's front, Grigori's beard through its
 * chin). As a Worn of no model, which only hides and draws in.
 */
const BARE: Record<string, { hides: Region[]; shrinks?: Region[] }> = { ghillie_hood: { hides: ['hair', 'scalp'] }, gasmask: { hides: ['hair', 'scalp'], shrinks: ['face'] } };
export const bareWorn = (id: string): Worn | null => (BARE[id] ? { model: '', hides: hides(BARE[id].hides), shrinks: hides(BARE[id].shrinks ?? []) } : null);
/** the parts of the trousers that a top long enough lies over */
const WAIST = hides(['belly', 'hips', 'thigh']), HIPS = hides(['hips']), THIGH = hides(['thigh']), SHOULDER = hides(['shoulder']);
/** worn over the clothes: a vest, or a suit over everything (the ghillie: a top that covers the shins too) */
const suitOf = (id: string) => ITEMS[id]?.slot === 'top' && !!ITEMS[id]?.dress?.hides.includes('shin');
const outer = (id: string) => ITEMS[id]?.slot === 'vest' || ITEMS[id]?.slot === 'back' || suitOf(id);

/** how a thing worn is said to everybody: its id, and its colour after a ~ where that is not its kind's first */
export const wornKey = (it: { id: string; c?: number }) => (it.c ? `${it.id}~${it.c}` : it.id);

/** what is worn, before the mask or hood that hides hair and scalp has come: until then the head is whole (it stood cut off flat over the brow) */
export const beforeMask = (worn: Worn[]) => worn.filter((w) => w.model);

/** What is said of a body's things worn, sorted: those drawn as they are worn (`dress`: Worn), and the rest by their ids (GEAR in avatar.ts). */
export function sortWorn(keys: string[]): { worn: Worn[]; gear: string[] } {
  const worn: Worn[] = [], gear: string[] = [], inner: Worn[] = [], legs: Worn[] = [], feet: Worn[] = [];
  let over = 0, coat = 0, suit = 0;
  for (const k of keys) {
    const [id, c] = k.split('~'), d = ITEMS[id];
    if (!d?.dress) {
      gear.push(id);
      over |= hides(OVER[id] ?? []);
      const bare = bareWorn(id);
      if (bare) worn.push(bare);
      continue;
    }
    const col = d.colours?.[Number(c) || 0];
    const w: Worn = { id, model: d.dress.model, ...(d.dress.each ? { each: true } : {}), ...(d.dress.cuts ? { cuts: true } : {}), hides: hides(d.dress.hides), shrinks: hides(d.dress.shrinks ?? []), ...(col?.tint !== undefined ? { tint: col.tint } : {}), ...(col?.camo ? { camo: col.camo } : {}), ...(d.dress.shirt ? { shirt: true } : {}) };
    worn.push(w);
    if (outer(id)) (over |= w.hides), suitOf(id) && (suit |= w.hides);
    else inner.push(w);
    if (d.slot === 'top') coat |= (w.hides | (w.shrinks ?? 0)) & WAIST;
    if (d.slot === 'legs') legs.push(w);
    if (d.slot === 'feet') feet.push(w);
  }
  for (const w of inner) if (over) w.under = over;
  // (and trousers in under a top over the hips, a little: a parka's hem stood behind the white of snow trousers' waist)
  // (and their waist above the hips not drawn at all: a gorka's high waist stood out through a parka's front)
  for (const w of legs) if (coat) (w.under = (w.under ?? 0) | coat), (w.underBy = coat & hides(['thigh']) ? UNDER : 0.008), (w.underHide = hides(['belly']));
  // (and with shoes on, the trousers' legs tucked in under the shoe's top, smoothly by height (`_hem`): over trainers the
  // hem lay to the floor as flat white wedges, a boot's shaft stood out behind the leg, and tucked by the body's parts a
  // hem went in in a sawtooth and a boot's top opened into strips)
  if (feet.length) for (const w of legs) w.tuck = 1;
  // (and under a suit over everything, nothing of what is under it drawn where it covers: it is whole, and jeans came
  // out through a ghillie suit's legs drawn in under it)
  if (suit) for (const w of inner) w.underHide = (w.underHide ?? 0) | suit;
  // (Trousers and no top: the body's hips drawn, a little in, not hidden, 2026-11-11. The body's own grey shirt is what
  // is worn over the waist then, and hidden under the trousers there was a gap to the air between its hem and their
  // waistband, which the shirt's hem on the trousers had covered before it was cut away by its colour. Under a top
  // they are the top's lining (Hidden.line): drawn as they are, the grey of them showed through every jacket's hem.)
  if (!coat) for (const w of legs) if (w.hides & HIPS) (w.hides &= ~HIPS), (w.shrinks = (w.shrinks ?? 0) | HIPS);
  // (Under a shirt worn over the body's own, the shirt hem that is part of the trousers' shape drawn in under its tail,
  // 2026-11-11: it stood out over the T-shirt's tail from behind, the shirt through it in white blots. Cut away, the
  // T-shirt, shorter than the jeans' waist, left a gap to the air.)
  if (worn.some((w) => w.shirt)) for (const w of legs) w.band = 1;
  return { worn, gear };
}

/** the camouflages' tiles, each fetched once (mirrored where they repeat, so that no seam shows) */
const camos = new Map<string, THREE.Texture>();
function camoTile(name: string): THREE.Texture {
  let t = camos.get(name);
  if (!t) {
    t = assets.texture(`assets/tex/camo/${name}.webp`);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    camos.set(name, t);
  }
  return t;
}

/**
 * A thing worn, in its colour. Its picture is made as dark or as light as it is drawn there against how light it is on
 * average (`light`, written by scripts/wear.mjs), times the colour: the folds, seams and wear stay, and the olive is
 * black or white. A camouflage is its tile in place of the one colour, laid on from three sides as the thing rests
 * (so that it lies the same way on every copy, and moves with the cloth).
 */
function clothPatch(shader: Shader, light: number, worn: Worn, space: THREE.Matrix4) {
  if (worn.tint === undefined && !worn.camo) return;
  Object.assign(shader.uniforms, { uTint: { value: new THREE.Color(worn.tint ?? 0xffffff) }, uLight: { value: Math.max(0.02, light) }, tCamo: { value: worn.camo ? camoTile(worn.camo) : null }, uClothSpace: { value: space } });
  const camo = !!worn.camo;
  // (the camouflage laid on in metres, as the thing rests on its first bone: its points are packed, see unitOf)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform mat4 uClothSpace;\nvarying vec3 vCloth;\nvarying vec3 vClothN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = (uClothSpace * vec4(position, 1.0)).xyz;\nvClothN = normalize(mat3(uClothSpace) * normal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform vec3 uTint;\nuniform float uLight;\n${camo ? 'uniform sampler2D tCamo;\n' : ''}varying vec3 vCloth;\nvarying vec3 vClothN;`)
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        float lit = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / uLight;
        vec3 c = uTint;
        ${camo ? `vec3 w = abs(normalize(vClothN)); w = w * w * w; w /= w.x + w.y + w.z;
        vec3 p = vCloth * 2.2;
        c = texture2D(tCamo, p.zy).rgb * w.x + texture2D(tCamo, p.xz).rgb * w.y + texture2D(tCamo, p.xy).rgb * w.z;` : ''}
        diffuseColor.rgb = c * lit;
      }`,
    );
}

/**
 * A thing worn, its inside in shade. Cloth is drawn from both sides and lit by the normal turned toward the eye, so the
 * inside of a waistband seen over its front edge was lit as its outside and stood out as pale shards (2026-11-11, the
 * owner: "theres tering and sdtratching all over"). Every piece is wound with its outside out (scripts/wear.mjs).
 */
function insidePatch(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.35;');
}

/** what a survivor is made of that the wardrobe works with (Avatar.make hands it over) */
export interface Frame {
  /** the skeleton that is drawn, and the copy that is the first-person body (headless), each by its bones' names */
  bones: Map<string, THREE.Bone>;
  fpBones: Map<string, THREE.Bone> | null;
  /** what is drawn of the suit (hidden while a body is on), in the drawn model and in the first-person copy */
  suit: THREE.Object3D[];
  /** the same, in the first-person copy (its body shape: nothing else of it is drawn) */
  fpSuit: THREE.Object3D[];
  /** where a body's shapes go: beside the suit's, in each */
  into: THREE.Object3D;
  fpInto: THREE.Object3D | null;
  atmo: Atmosphere;
  uniforms: LookUniforms;
  /** the suit's body shape, whose space the wounds are measured in */
  ref: THREE.SkinnedMesh;
  layers: () => number;
  fpLayer: number;
  /** whether a body is in sight, judged by a ball round its hips (see Avatar.make) */
  inSight: THREE.SkinnedMesh['intersectsFrustum'];
  /** told of what was put on, so that it is made ready before it is drawn (Avatar.onDressed) */
  dressed: (parts: THREE.Object3D[]) => void;
  /**
   * the body's own bone lengths put on the survivor's skeleton, or (null) its own given back: see `proportion`; and
   * how big it is drawn, as it stands (`stands` metres, against the `height` it was built: scripts/survivors.mjs)
   */
  lengths: (l: Lengths | null, scale: number | null, fit: BodyFit | null, skin: THREE.SkinnedMesh | null) => void;
  /** how far what is worn stands off the body, the most of it (see Bulk): what is hung over it goes further out */
  bulk?: (b: Bulk) => void;
}

/** a body's own bone lengths: each bone's place on the one above it, by name (the build fits them: scripts/meshy.mjs, fitProportions) */
export type Lengths = Map<string, THREE.Vector3>;
export function lengthsOf(scene: THREE.Object3D): Lengths {
  const out: Lengths = new Map();
  // (not the pelvis: the clips move it, and the legs are the game's length)
  scene.traverse((o) => void ((o as THREE.Bone).isBone && o.name !== 'pelvis' && o.name !== 'root' && out.set(o.name, o.position.clone())));
  return out;
}

/**
 * A body's head and chest against the joints that carry what is worn there (Head, spine_03), at rest, metres, facing
 * +z as the file stands (scripts/survivors.mjs): hats, vests and packs are hung by it (Avatar.gearFit).
 */
export interface BodyFit {
  /** and the middle of its skull's top against the Head joint (headOf in scripts/meshy.mjs) */
  topX?: number;
  topZ?: number;
  /** and its waist against the pelvis joint (waistOf in scripts/meshy.mjs); none in a body built before it */
  waistMin?: number;
  waistMax?: number;
  waistWidth?: number;
  crown: number;
  headZ: number;
  headDepth: number;
  chestMin: number;
  chestMax: number;
  chestWidth: number;
}

/**
 * How far a piece of clothing stands off its body over the chest and over the waist, metres: in front, behind, and to
 * each side (scripts/wear.mjs, in its material's extras). Vests, packs and belts are hung that much further out
 * (hangFit in src/game/avatar/gear.ts): hung at the skin, a flannel shirt swallowed a chest rig.
 */
export interface Bulk {
  chest?: [number, number, number];
  waist?: [number, number, number];
}

/** how big a body is drawn so that it stands as tall as it is said to (null: as it is built) */
export const scaleOf = (body: THREE.Object3D): number | null => {
  const { height, stands } = body.userData as { height?: number; stands?: number };
  return height && stands ? stands / height : null;
};

/**
 * Gives a skeleton a body's own proportions (the owner, 2026-10-25: "stretched limbs and unrealistic proportions"):
 * each bone set as far from the one above it as on the body, along the way it points; with null, as it was made.
 */
export function proportion(bones: Iterable<THREE.Object3D>, lengths: Lengths | null) {
  for (const b of bones) {
    const own = (b.userData.ownPlace ??= b.position.clone()) as THREE.Vector3;
    b.position.copy(lengths?.get(b.name) ?? own);
  }
}

/** A shape of a body file, on another skeleton's bones of the same names, sharing its geometry and its paint. */
function onto(src: THREE.SkinnedMesh, bones: Map<string, THREE.Bone>, material: THREE.Material): THREE.SkinnedMesh {
  const list = src.skeleton.bones.map((b) => bones.get(b.name));
  if (list.some((b) => !b)) throw new Error(`survivors: ${src.name} hangs on a bone the survivor has not got`);
  const m = new THREE.SkinnedMesh(src.geometry, material);
  m.name = src.name;
  m.bind(new THREE.Skeleton(list as THREE.Bone[], src.skeleton.boneInverses), src.bindMatrix);
  m.userData = { ...src.userData };
  return m;
}

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/**
 * A body's paint, told which of its parts are under what is worn (REGION in src/sim/survivor.ts, as one number:
 * `hides`): those are not drawn, so that no skin pokes through cloth however a limb bends.
 */
/**
 * A worn thing's parts that go in under a top (its points over the chest, `back` in its material: the balaclava's
 * neck) drawn that much further from the eye, where they are on the screen: any top near them is drawn over them (the
 * owner, 2026-10-25: "falling behind the shirt"; a top stands off the neck at its collar, and the knit stood over it as a bib).
 */
function backPatch(shader: Shader, by: number) {
  shader.uniforms.uBackBy = { value: by };
  const own = shader.vertexShader.includes('attribute float _region') ? '' : '\nattribute float _region;';
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uBackBy;${own}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nif (abs(_region - ${REGION.chest}.0) < 0.5) { mvPosition.xyz *= 1.0 + uBackBy / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; }`);
}

function regionPatch(shader: Shader, hide: Hidden) {
  Object.assign(shader.uniforms, { uHide: hide.hide, uShrink: hide.shrink, uShrinkBy: hide.by, uTuck: hide.tuck ?? { value: 0 }, uTuckBy: hide.tuckBy ?? { value: 0 }, uTuckAt: hide.tuckAt ?? { value: 0 }, uTuckCut: hide.tuckCut ?? { value: 0 }, uShirt: hide.shirt ?? { value: new THREE.Vector4(0, 0, 0, 0) }, uShirtLight: hide.shirtLight ?? { value: 0.25 }, uHeadBone: hide.head ?? { value: -1 }, uLine: hide.line ?? { value: 0 }, uLineBy: hide.lineBy ?? { value: 0 }, uLineTint: hide.lineTint ?? { value: NO_LINING }, uBand: hide.band ?? { value: 0 }, uUnderTop: hide.top ?? NO_TOP, uBareLeg: hide.leg ?? NO_LEG, uPress: hide.press ?? { value: 0 }, uNeckline: hide.neckline ?? NO_NECKLINE });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float _region;\nattribute float _hem;\nattribute float _band;\nuniform float uBand;\nvarying vec2 vSock;\nvarying float vHem;\nvarying float vHead;\nvarying float vHidden;\nvarying float vLined;\nvarying float vLineY;\nuniform int uLine;\nuniform float uLineBy;\nuniform int uHide;\nuniform int uShrink;\nuniform float uShrinkBy;\nuniform int uTuck;\nuniform float uTuckBy;\nuniform float uTuckAt;\nuniform float uHeadBone;\nuniform vec2 uUnderTop;\nuniform vec2 uBareLeg;\nattribute vec3 _press;\nuniform float uPress;\nuniform vec4 uNeckline;\nvarying vec2 vNeckline;')
    // (down to a waistband alone, in the body's own measure, 0 half way up it: lower, the shorts stood out before loose
    // trousers from the side.)
    // (the lining further from the eye than it is, where it is on the screen: behind the cloth it lines, however the two bend;
    // and what is worn under something a little so: a jeans' hip came out through the side of a short jacket; and a foot in
    // a low shoe: it is seen in the shoe's opening, and nowhere through its sides)
    .replace('#include <project_vertex>', '#include <project_vertex>\nfloat behind = vLined > 0.5 ? (_region > 5.5 && _region < 9.5 ? 0.06 : 0.12) : float((uShrink >> int(_region + 0.5)) & 1) * 0.045 * (1.0 - smoothstep(uUnderTop.x, uUnderTop.y, position.y));\nif (uBareLeg.x < uBareLeg.y && vSock.x > 0.5) behind = max(behind, 0.035);\nif (behind > 0.0) { mvPosition.xyz *= 1.0 + behind / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; }')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHidden = float((uHide >> int(_region + 0.5)) & 1);\nif (_region > 11.5 && _region < 13.5 && position.y > uBareLeg.x && position.y < uBareLeg.y) vHidden = 0.0;\nvSock = vec2(_region > 11.5 && _region < 13.5 ? 1.0 : 0.0, position.y);\nif (uBareLeg.x < uBareLeg.y && vSock.x > 0.5) transformed -= normalize(normal) * (uBareLeg.y - uBareLeg.x) * 0.08 * (1.0 - smoothstep(mix(uBareLeg.x, uBareLeg.y, 0.17), mix(uBareLeg.x, uBareLeg.y, 0.4), position.y));\nvLined = float((uLine >> int(_region + 0.5)) & 1);\nvLineY = _region > 5.5 && _region < 9.5 ? 1.0 : position.y;\nvNeckline = vec2(dot(uNeckline.xyz, position) + uNeckline.w, _region < 3.5 ? 1.0 : 0.0);\nvHem = _hem;\ntransformed -= normalize(normal) * uBand * _band;\nvHead = 0.0;\n#ifdef USE_SKINNING\nvHead = dot(skinWeight, vec4(equal(skinIndex, vec4(uHeadBone))));\n#endif\nif (vLined > 0.5) transformed -= normalize(normal) * uLineBy * (_region > 5.5 ? 0.5 : 1.0);\nelse if (((uShrink >> int(_region + 0.5)) & 1) != 0) transformed -= normalize(normal) * uShrinkBy * (1.0 - smoothstep(uUnderTop.x, uUnderTop.y, position.y));\ntransformed += _press * uPress;\nif (uTuck != 0) transformed -= normalize(normal) * uTuckBy * (1.0 - smoothstep(uTuckAt - 0.04, uTuckAt, _hem));');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vSock;\nuniform vec2 uBareLeg;\nuniform int uHide;\nuniform float uTuckAt;\nuniform float uTuckCut;\nuniform vec4 uShirt;\nuniform float uShirtLight;\nuniform float uHeadBone;\nvarying float vHem;\nvarying float vHead;\nvarying float vHidden;\nvarying float vLined;\nvarying float vLineY;\nvarying vec2 vNeckline;\nuniform vec4 uNeckline;\nuniform vec4 uLineTint;')
    // (The body's own shirt in the colour of the shirt worn over it, fold for fold: what is grey, with no colour to
    // speak of as skin has (a third of the way to a colour, where skin is half way and more), and lighter than the
    // shorts. Wherever it is on the body but on the head, by the bone that carries it and not by the part it is marked
    // as: its collar at the nape is marked as the head or as nothing on two of the four bodies, and grey hair is grey.
    // See Hidden.shirt.)
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      // (a sock in every shoe: what shows between a low shoe and a trouser's hem was bare skin on everybody, 2026-12-28)
      if (uBareLeg.x < uBareLeg.y && vSock.x > 0.5 && vSock.y < mix(uBareLeg.x, uBareLeg.y, 1.2)) diffuseColor.rgb = vec3(0.045, 0.046, 0.043) * (0.6 + dot(diffuseColor.rgb, vec3(0.8)));
      if (uShirt.w > 0.5 && uHeadBone > -0.5 && vHead < 0.5) {
        vec3 own = diffuseColor.rgb;
        float most = max(own.r, max(own.g, own.b)), least = min(own.r, min(own.g, own.b)), lit = dot(own, vec3(0.2126, 0.7152, 0.0722));
        float cloth = (1.0 - smoothstep(0.28, 0.38, (most - least) / max(most, 0.001))) * smoothstep(0.35 * uShirtLight, 0.5 * uShirtLight, lit);
        diffuseColor.rgb = mix(own, uShirt.rgb * min(1.5, lit / uShirtLight), cloth);
      }
      // (round the neck by a line of its own and not by the parts: see Hidden.neckline)
      float lining = vLined > 0.5 ? 1.0 : 0.0;
      if (uLineTint.a > 0.5 && dot(uNeckline, uNeckline) > 0.0 && vNeckline.y > 0.5) lining = 1.0 - smoothstep(-0.0015, 0.0015, vNeckline.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, uLineTint.rgb, uLineTint.a * lining);`,
    )
    // (Hidden by the pixel, half way between a hidden point and a shown one, not by the triangle: a flat region is the
    // triangle's last point's, and Meshy's long triangles from the nape down the back, last point on the hair or the
    // face, stood whole through every jacket as grey wedges, 2026-11-11, the owner: "theres tering and sdtratching all over".)
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHidden > 0.5 || (vLined > 0.5 && vLineY < 0.06)) discard;\nif (uTuckCut > 0.0 && vHem < uTuckAt - uTuckCut) discard;');
}

/**
 * What of a body is under what is worn: the parts hidden (`hides`), and the parts only partly under it and drawn a
 * little in from the skin (`shrinks`: a hip under a jacket's hem, which may be wider on another body than the one the
 * jacket was cut on, and would stand out through it), by `by` in the shape's own units (see unitOf).
 */
interface Hidden {
  hide: { value: number };
  shrink: { value: number };
  by: { value: number };
  /** and the parts tucked in deep, out of sight under something (a trouser hem into a shoe), by `tuckBy` */
  tuck?: { value: number };
  tuckBy?: { value: number };
  /** how high over the ankle the tuck begins, in the garment's own units (a boot's top) */
  tuckAt?: { value: number };
  /** and how far under that it is not drawn at all (in a boot: the trouser leg tucked in it came out through its side as
   * the ankle bent hard, crouching; nothing in a boot's shaft is seen), none for a low shoe */
  tuckCut?: { value: number };
  /**
   * The body's own shirt drawn in this colour (w: whether), and how light that shirt is on this body. Every body has a
   * grey T-shirt painted on it, and the T-shirt that is worn lies loose over it: aiming, the grey was seen in at its
   * collar and past its hem, torn-looking on the white (the owner, 2026-11-11: "the player character models need polish
   * theres tering and sdtratching all over"). Hidden under it, the look in was into the shirt's own grey inside
   * instead. So under a shirt the body is drawn, a little in, with its shirt the worn one's colour: whatever of it is
   * seen past the worn one's edge, or through it where the two meet, is the same cloth.
   */
  shirt?: { value: THREE.Vector4 };
  shirtLight?: { value: number };
  /** which of the shape's bones is the head (its number among them; -1: none): nothing it carries is the shirt */
  head?: { value: number };
  /** trousers' shirt hem drawn in this far, in the garment's own units (see Worn.band) */
  band?: { value: number };
  /** what is worn under a vest is drawn in by less from here up, and not at all from there, in the garment's own units: a
   * collar drawn in whole went under the skin of the neck, and stood in rags over every vest */
  top?: { value: THREE.Vector2 };
  /** a tenth of a metre in this shape's own units where a vest is worn over it, and 0: each point of a top knows where it
   * goes under one, a finger off the skin (`_press`), so that no jacket stands out through a vest and no vest off the chest */
  press?: { value: number };
  /** between which heights the ankle is drawn though a shoe and trousers hide it, in the body's own units: over a low
   * shoe's collar, where the hem lifts off it in a stride and there was nothing between the two */
  leg?: { value: THREE.Vector2 };
  /**
   * The parts under a top or a vest drawn all the same, as its lining: well in from the skin and in the top's colour in
   * shade (`lineTint`; a: 0 for the body's own paint, under a vest and no top). Not drawn at all, whatever was open in
   * the cloth (a slit up a flannel's sleeve, a hem short of a pair of jeans' waist, a collar behind) was open to the sky
   * through the wearer. What pokes through a tight sleeve now is the sleeve's own colour.
   */
  line?: { value: number };
  /**
   * Where the lining ends at the neck, as an undershirt's collar does: a plane (metres over it, by the shape's own points),
   * low at the throat and high at the nape. By the parts alone it ended along the triangles between the neck and the
   * chest, and the skin stood in every open collar with a torn edge (2026-12-28).
   */
  neckline?: { value: THREE.Vector4 };
  lineBy?: { value: number };
  lineTint?: { value: THREE.Vector4 };
}
const NO_LINING = new THREE.Vector4(0, 0, 0, 0), NO_TOP = { value: new THREE.Vector2(1e6, 2e6) }, NO_LEG = { value: new THREE.Vector2(1, -1) }, NO_NECKLINE = { value: new THREE.Vector4(0, 0, 0, 0) };
/** the undershirt's neckline: how far under the neck's joint it is there, and how much lower for each metre forward of it */
const NECKLINE = [0.005, 0.58];
/** the ankle drawn over a low shoe: from this far under its collar to this far over the ankle's joint, metres */
const ANKLE = [0.05, 0.11];
/** where that is, metres below the neck's joint */
const COLLAR = [0.16, 0.06];
/** the parts lined; how far in, metres (half as far on the arms: they are thin); and how dark against the cloth */
const LINED = hides(['chest', 'belly', 'hips', 'shoulder', 'upperArm', 'forearm', 'thigh']), LINE = 0.018, LINE_SHADE = 0.42;
/** each top's colour where it is in no other, and each camouflage's on the whole (sRGB: the middle of their pictures) */
const CLOTH: Record<string, number> = {
  m65: 0x494b35, tshirt: 0xe0dfdb, tracksuit_jacket: 0x262b4a, flannel: 0x4e1923, hoodie: 0xa7a7a9, leather_jacket: 0x47342f, telogreika: 0x3f3f3f, parka: 0x474832, tactical_jacket: 0x6f6f6f, combat_shirt: 0x787675, smock: 0x9c9d9a, ghillie_suit: 0x5f5a36,
  autumn: 0x946f48, desert: 0xae997a, forest: 0x413d2a, snow: 0xc5c8c8, woodland: 0x514632,
};
/** how light each body's own shirt is, at the middle of it (linear): node scripts/base-colours.mjs */
const SHIRT_LIGHT = [0.27, 0.24, 0.36, 0.26];
const _c = new THREE.Color();
/** how deep a trouser hem is tucked in under a shoe, metres */
const TUCK = 0.04;
/** and the shirt hem on the trousers in under a T-shirt's tail (Worn.band) */
const BAND = 0.025;
/**
 * how far in a part only partly under something worn is drawn, metres: 2.2 cm until the clothes were weighted as the
 * skin under them is (scripts/wear.mjs), when a hem no longer stood off the arm in motion and the arm drawn in so far
 * read as a thin, flattened one (the owner, 2026-10-25: "stretching ... and distortions during animations")
 */
const SHRINK = 0.006;
/** and a piece of clothing under a vest (a vest sits close on the body it was fitted to: the cloth goes in under it) */
const UNDER = 0.012;
/** a shape's own unit, in metres: its points are packed (quantized), and unpacked by its first bone's binding */
/** a body's heights as metres above its soles, for the light on it (uTall in body-look.ts) */
const tallOf = (skin: THREE.SkinnedMesh) => {
  if (!skin.geometry.boundingBox) skin.geometry.computeBoundingBox();
  const unit = unitOf(skin);
  return new THREE.Vector2(unit, -skin.geometry.boundingBox!.min.y * unit);
};
const unitOf = (m: THREE.SkinnedMesh) => new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().copy(m.skeleton.boneInverses[0]).multiply(m.bindMatrix), 0).length();

/** the suit's shapes that make the person (what a body hides): not the pieces of it that are worn things (gear_*) */
export const SUIT = ['body', 'head', 'pads'];

/**
 * A copy of the character file shown as one of the bodies, with the body's own paint (the sandbox, and the figure a
 * player picks theirs by on the menu): the suit hidden and the body put on its bones. Not for an Avatar: its driving
 * skeleton's lengths are copied onto these bones every frame, the suit's, and the body's fingers and wrists stood
 * where the suit's were (melee's sandbox, 2026-10-25: open fists on a handle). An Avatar is given a body as the game
 * gives it, `avatar.wardrobe.setBody(n)` and `await avatar.wardrobe.ready()` (src/dev/sandbox-body.ts, `.b0`).
 */
export async function wearBody(model: THREE.Object3D, n: number, hide = 0): Promise<THREE.SkinnedMesh[]> {
  const gltf = await loadBody(n);
  const bones = new Map<string, THREE.Bone>();
  model.traverse((o) => void ((o as THREE.Bone).isBone && bones.set(o.name, o as THREE.Bone)));
  proportion(bones.values(), lengthsOf(gltf.scene));
  let first: THREE.Object3D | null = null;
  gltf.scene.traverse((o) => void (!first && (o as THREE.SkinnedMesh).isSkinnedMesh && (first = o)));
  const scale = first ? scaleOf(first) : null;
  if (scale) model.scale.setScalar(scale);
  const into = model.getObjectByName('body')?.parent ?? model;
  for (const name of SUIT) {
    const o = model.getObjectByName(name);
    if (o) o.visible = false;
  }
  const out: THREE.SkinnedMesh[] = [];
  gltf.scene.traverse((o) => {
    const s = o as THREE.SkinnedMesh;
    if (!s.isSkinnedMesh) return;
    const mat = (s.material as THREE.Material).clone();
    const m = onto(s, bones, mat);
    // (parts hidden, as if worn over: for looking at where each part ends)
    if (hide) mat.onBeforeCompile = (shader) => regionPatch(shader, { hide: { value: hide }, shrink: { value: 0 }, by: { value: SHRINK / unitOf(m) } });
    out.push(m);
  });
  for (const m of out) into.add(m);
  return out;
}

/** a thing worn's file: its body's own where it is made for each (Worn.each) */
const wornFile = (w: Worn, n: number) => `assets/characters/wear/${w.model}${w.each ? `_${n}` : w.cuts ? (n === 2 ? '_w' : '_m') : ''}.glb`;

/** how far what is worn stands off a body, the most of it each way, as the Wardrobe hands it on (see Bulk): for a body
 * dressed by itself, the portrait in a list of people */
export async function bulkOf(worn: Worn[], n: number): Promise<Bulk> {
  const bulk: Bulk = {};
  for (const w of worn) {
    if (!w.model) continue;
    const gltf = await load(wornFile(w, n)).catch(() => null);
    gltf?.scene.traverse((o) => {
      const own = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData.bulk as Bulk | undefined;
      for (const band of ['chest', 'waist'] as const) {
        const b = own?.[band];
        if (b) bulk[band] = (bulk[band] ?? [0, 0, 0]).map((v, i) => Math.max(v, Math.min(BULK, b[i]))) as [number, number, number];
      }
    });
  }
  return bulk;
}
/** a part of a thing worn that keeps its own colours whatever the thing's are (the eyes in a balaclava: `own` in its material) */
const ownColour = (w: Worn, mat: THREE.Material): Worn => (mat.userData.own ? { ...w, tint: undefined, camo: undefined } : w);

/** For the tools: things worn put on a copy dressed by wearBody, its skin under them hidden (see Wardrobe.setWorn). */
export async function wearOn(model: THREE.Object3D, body: THREE.SkinnedMesh[], worn: Worn[], n = 0) {
  const bones = new Map<string, THREE.Bone>();
  model.traverse((o) => void ((o as THREE.Bone).isBone && bones.set(o.name, o as THREE.Bone)));
  const hide: Hidden = { hide: { value: worn.reduce((m, w) => m | w.hides, 0) }, shrink: { value: worn.reduce((m, w) => m | (w.shrinks ?? 0), 0) }, by: { value: SHRINK / unitOf(body[0]) } };
  for (const b of body) (b.material as THREE.Material).onBeforeCompile = (shader) => regionPatch(shader, hide);
  for (const w of worn) {
    if (!w.model) continue;
    const gltf = await load(wornFile(w, n));
    gltf.scene.traverse((o) => {
      const s = o as THREE.SkinnedMesh;
      if (!s.isSkinnedMesh) return;
      const mat = (s.material as THREE.MeshStandardMaterial).clone();
      const light = (mat.userData.light as number | undefined) ?? 0.4;
      const m = onto(s, bones, mat);
      const space = new THREE.Matrix4().copy(s.skeleton.boneInverses[0]).multiply(s.bindMatrix);
      const back = mat.userData.back as number | undefined;
      mat.onBeforeCompile = (shader) => {
        clothPatch(shader, light, ownColour(w, mat), space);
        if (back) backPatch(shader, back);
      };
      mat.customProgramCacheKey = () => `wear|${w.camo ?? w.tint ?? ''}|${back ?? ''}`;
      body[0].parent?.add(m);
    });
    // (its camouflage's tile here before the one picture the tools draw)
    if (w.camo) camoTile(w.camo);
  }
  await assets.idle();
}

/**
 * Which body a survivor is, put on its bones. Made with the survivor, and told of its body whenever: what is asked for
 * before the survivor is made, or before the file has come, is put on when they are.
 */
export class Wardrobe {
  private frame: Frame | null = null;
  private want: number | null = null;
  private shown: number | null = null;
  private shapes: THREE.Object3D[] = [];
  /** the body's own shape, once one is on: wounds are measured in its space (see Avatar.wound) */
  skin: THREE.SkinnedMesh | null = null;
  /** which of its parts are under what is worn, not drawn or drawn in a little (see regionPatch) */
  private hide: Hidden = { hide: { value: 0 }, shrink: { value: 0 }, by: { value: 0 }, shirt: { value: new THREE.Vector4(0, 0, 0, 0) }, shirtLight: { value: 0.25 }, head: { value: -1 }, line: { value: 0 }, lineBy: { value: 0 }, neckline: { value: new THREE.Vector4(0, 0, 0, 0) }, lineTint: { value: new THREE.Vector4(0, 0, 0, 0) }, leg: { value: new THREE.Vector2(1, -1) } };
  /** the same in the first-person copy, where what is under the clothes is not drawn: the eye is inside its collar */
  private hideFp: Hidden = { ...this.hide, hide: { value: 0 }, line: { value: 0 } };
  /** what is worn over the skin (see setWorn), as asked for and as drawn */
  private worn: Worn[] = [];
  private wornKey = '[]';
  private wornShown = '';
  private wornShapes: THREE.Object3D[] = [];
  private putting: Promise<void> = Promise.resolve();

  /** once the body last asked for is on (a body lying still is posed once, with it on: see CorpseBody) */
  ready() {
    return this.putting;
  }

  attach(frame: Frame) {
    this.frame = frame;
    this.putting = this.apply();
  }

  /** @param n one of BODIES, or null for the suit */
  setBody(n: number | null) {
    this.want = bodyOf(n);
    this.putting = this.apply();
  }

  get body() {
    return this.want;
  }

  /** What is worn over the skin, drawn on the body (a body must be on: on the suit nothing is). */
  /** the ids of what is worn, as last asked for */
  wornIds() {
    return this.worn.flatMap((w) => (w.id ? [w.id] : []));
  }

  setWorn(worn: Worn[]) {
    this.worn = worn;
    this.wornKey = JSON.stringify(worn);
    this.dressing = this.dress();
  }

  /** once what was last asked to be worn is drawn (for the tools: the game does not wait for it) */
  dressed() {
    return this.dressing;
  }
  private dressing: Promise<void> = Promise.resolve();

  private async dress() {
    const f = this.frame, key = this.wornKey, worn = this.worn, on = this.shown !== null;
    const now = on ? key : '';
    if (!f || now === this.wornShown) return;
    const got = on ? await Promise.all(worn.map((w) => (w.model ? load(wornFile(w, this.shown ?? 0)).catch(() => null) : null))) : [];
    // (and the camouflages' tiles in before any of it is put on: a camouflaged piece was black until its tile came)
    if (on && worn.some((w) => w.camo)) {
      for (const w of worn) if (w.camo) camoTile(w.camo);
      await assets.idle();
    }
    // (asked for something else meanwhile, or the body changed: that is seen to instead)
    if (key !== this.wornKey || this.frame !== f || (this.shown !== null) !== on) return;
    for (const s of this.wornShapes) s.removeFromParent();
    this.wornShapes = [];
    this.wornShown = now;
    this.hide.hide.value = this.hide.shrink.value = this.hide.line!.value = this.hideFp.hide.value = 0;
    this.hide.shirt!.value.set(0, 0, 0, 0);
    this.hide.lineTint!.value.set(0, 0, 0, 0);
    let lined = 0, vest = false;
    const skin = this.skin, bulk: Bulk = {};
    // (the top of what is worn on the foot, for the trouser legs tucked into it: a boot's shaft, or a shoe's collar, which
    // on trainers is under the ankle's joint, 2026-11-11: tucked above it, a jeans hem pinched at the heel)
    let shoeTop = -Infinity;
    got.forEach((gltf, k) => {
      if (ITEMS[worn[k].id ?? '']?.slot !== 'feet') return;
      gltf?.scene.traverse((o) => {
        const top = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData.top;
        if (typeof top === 'number') shoeTop = Math.max(shoeTop, top - 0.01);
      });
    });
    this.hide.leg!.value.set(1, -1);
    if (skin && shoeTop > -1 && shoeTop < 0.055) {
      const foot = skin.skeleton.bones.findIndex((b) => b.name === 'foot_l'), unit = unitOf(skin);
      const y = foot < 0 ? 0 : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(skin.skeleton.boneInverses[foot]).multiply(skin.bindMatrix).invert()).y;
      if (foot >= 0) this.hide.leg!.value.set(y + (shoeTop - ANKLE[0]) / unit, y + ANKLE[1] / unit);
    }
    if (shoeTop === -Infinity) shoeTop = 0.01;
    if (skin) {
      const at = (name: string) => {
        const i = skin.skeleton.bones.findIndex((b) => b.name === name);
        return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(skin.skeleton.boneInverses[i]).multiply(skin.bindMatrix).invert());
      };
      // (forward: the way the toes point as the body rests)
      const neck = at('neck_01'), heel = at('foot_l'), toe = at('ball_l'), unit = unitOf(skin);
      if (neck && heel && toe) {
        const ahead = toe.sub(heel).setY(0).normalize().multiplyScalar(NECKLINE[1]).setY(1).multiplyScalar(unit);
        this.hide.neckline!.value.set(ahead.x, ahead.y, ahead.z, NECKLINE[0] - ahead.dot(neck));
      }
    }
    // (what is tucked in is cut off a little under a boot's top; over a low shoe only the tracksuit's gathered cuff, whose
    // points came out through the shoe as black spikes, 2026-12-28)
    const vested = worn.some((w) => ITEMS[w.id ?? '']?.slot === 'vest');
    got.forEach((gltf, k) => {
      const w = worn[k];
      // (a piece that did not come leaves the skin under it drawn)
      if (!skin || (!gltf && w.model)) return;
      this.hide.hide.value |= w.hides;
      this.hide.shrink.value |= w.shrinks ?? 0;
      if (!gltf) return;
      const slot = ITEMS[w.id ?? '']?.slot;
      if (slot === 'top' || slot === 'vest') lined |= w.hides | HIPS | THIGH;
      if (slot === 'vest') (lined |= SHOULDER), (vest = true);
      if (slot === 'top') {
        _c.set(w.tint ?? CLOTH[w.camo ?? w.model] ?? 0x3a3a3a).multiplyScalar(LINE_SHADE);
        this.hide.lineTint!.value.set(_c.r, _c.g, _c.b, 1);
        // (and the shirt painted on the body, where a collar gapes over it: a pale fleck at the neck of everybody who aimed)
        if (!this.hide.shirt!.value.w) this.hide.shirt!.value.set(_c.r, _c.g, _c.b, 1);
      }
      gltf.scene.traverse((o) => {
        const s = o as THREE.SkinnedMesh;
        if (!s.isSkinnedMesh) return;
        const mat = (s.material as THREE.MeshStandardMaterial).clone();
        const light = (mat.userData.light as number | undefined) ?? 0.4;
        // (the body's own shirt under it in its colour: its picture's own lightness, or the colour it is made)
        if (w.shirt && !w.camo) {
          const lit = _c.setScalar(light).convertSRGBToLinear().r;
          if (w.tint === undefined) this.hide.shirt!.value.set(lit, lit, lit, 1);
          else this.hide.shirt!.value.set(...(_c.set(w.tint).multiplyScalar(lit / Math.max(0.02, light)).toArray() as [number, number, number]), 1);
        }
        // (the most any piece stands off the body, each way)
        const own = mat.userData.bulk as Bulk | undefined;
        for (const band of ['chest', 'waist'] as const) {
          const b = own?.[band];
          // (no more than BULK: a flannel's hem flares a hand's breadth off the waist, and is drawn in under a belt instead, OVER)
          if (b) bulk[band] = (bulk[band] ?? [0, 0, 0]).map((v, i) => Math.max(v, Math.min(BULK, b[i]))) as [number, number, number];
        }
        // (stained where the body under it is: its points brought into the body's own space, as the suit's pieces are in Avatar.make)
        const space = new THREE.Matrix4().copy(s.skeleton.boneInverses[0]).multiply(s.bindMatrix);
        const at = new THREE.Matrix4().copy(skin.skeleton.boneInverses[0]).multiply(skin.bindMatrix).invert().multiply(space), tall = tallOf(skin);
        // (its parts under a vest drawn in: see Worn.under, and the regions each of its points lies over, scripts/wear.mjs)
        const under: Hidden = { hide: { value: w.underHide ?? 0 }, shrink: { value: w.under ?? 0 }, by: { value: 0 }, tuck: { value: w.tuck ?? 0 }, tuckBy: { value: 0 }, tuckAt: { value: shoeTop }, tuckCut: { value: w.tuck && (shoeTop > 0.03 || w.id === 'tracksuit_pants') ? 0.012 : 0 }, band: { value: 0 }, top: { value: new THREE.Vector2(1e6, 2e6) } };
        f.atmo.register(
          mat,
          (shader) => {
            stainPatch(shader, f.uniforms, at, false, tall);
            clothPatch(shader, light, ownColour(w, mat), space);
            insidePatch(shader);
            regionPatch(shader, under);
            if (mat.userData.back) backPatch(shader, mat.userData.back as number);
          },
          `survivor-wear|${mat.userData.own ? 'own' : w.camo ? 'camo' : w.tint !== undefined ? 'tint' : 'own'}${mat.userData.back ? '|back' : ''}`,
        );
        const m = onto(s, f.bones, mat);
        under.by.value = (w.underBy ?? UNDER) / unitOf(m);
        under.tuckBy!.value = TUCK / unitOf(m);
        if (vested && slot === 'top' && s.geometry.hasAttribute('_press')) (under.press = { value: 0.1 / unitOf(m) }), (under.by.value *= 0.15);
        const neck = m.skeleton.bones.findIndex((b) => b.name === 'neck_01');
        if (neck >= 0) {
          const y = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(m.skeleton.boneInverses[neck]).multiply(m.bindMatrix).invert()).y;
          under.top!.value.set(y - COLLAR[0] / unitOf(m), y - COLLAR[1] / unitOf(m));
        }
        under.band!.value = w.band ? BAND / unitOf(m) : 0;
        m.castShadow = m.receiveShadow = true;
        m.intersectsFrustum = f.inSight;
        m.layers.mask = f.layers();
        f.into.add(m);
        this.wornShapes.push(m);
        // (not what is worn on the head: the first-person camera is inside it)
        if (f.fpBones && f.fpInto && !mat.userData.head) {
          const fp = onto(s, f.fpBones, mat);
          fp.castShadow = false;
          fp.receiveShadow = true;
          fp.frustumCulled = false;
          fp.layers.set(f.fpLayer);
          f.fpInto.add(fp);
          this.wornShapes.push(fp);
        }
      });
    });
    this.hideFp.hide.value = this.hide.hide.value;
    // (and under a vest and no top the shoulders, in from its armholes)
    this.hide.line!.value = (this.hide.hide.value & lined & LINED) | (vest && !this.hide.lineTint!.value.w ? SHOULDER : 0);
    this.hide.hide.value &= ~this.hide.line!.value;
    if (this.wornShapes.length) f.dressed(this.wornShapes);
    f.bulk?.(bulk);
  }

  private async apply() {
    const f = this.frame, n = this.want;
    if (!f || n === this.shown) return;
    const gltf = n === null ? null : await loadBody(n).catch(() => null);
    // (asked for something else meanwhile: that is put on instead)
    if (this.want !== n || this.frame !== f) return;
    for (const s of this.shapes) s.removeFromParent();
    this.shapes = [];
    this.skin = null;
    this.shown = n;
    this.hide.shirtLight!.value = SHIRT_LIGHT[n ?? 0] ?? 0.25;
    const src: THREE.SkinnedMesh[] = [];
    gltf?.scene.traverse((o) => void ((o as THREE.SkinnedMesh).isSkinnedMesh && src.push(o as THREE.SkinnedMesh)));
    for (const o of [...f.suit, ...f.fpSuit]) o.visible = !src.length;
    // (the body's own proportions on the bones it is drawn on, or the suit's back)
    f.lengths(gltf && src.length ? lengthsOf(gltf.scene) : null, src.length ? scaleOf(src[0]) : null, src.length ? ((src[0].userData.fit as BodyFit | undefined) ?? null) : null, src[0] ?? null);
    if (!src.length) return void this.dress();
    for (const s of src) {
      // its own paint, stained where this survivor is hurt (measured in its own shape's space: see `rest`)
      const at = new THREE.Matrix4(), tall = tallOf(s);
      const paint = (hide: Hidden) => {
        const mat = (s.material as THREE.MeshStandardMaterial).clone();
        f.atmo.register(
          mat,
          (shader) => {
            stainPatch(shader, f.uniforms, at, true, tall);
            regionPatch(shader, hide);
          },
          'survivor-body',
        );
        return mat;
      };
      const mat = paint(this.hide);
      const m = onto(s, f.bones, mat);
      m.castShadow = m.receiveShadow = true;
      m.intersectsFrustum = f.inSight;
      m.layers.mask = f.layers();
      f.into.add(m);
      this.shapes.push(m);
      this.skin ??= m;
      this.hide.by.value = SHRINK / unitOf(m);
      this.hide.lineBy!.value = LINE / unitOf(m);
      this.hide.head!.value = m.skeleton.bones.findIndex((b) => b.name === 'Head');
      at.identity();
      if (f.fpBones && f.fpInto) {
        const fp = onto(s, f.fpBones, paint(this.hideFp));
        fp.castShadow = false;
        fp.receiveShadow = true;
        fp.frustumCulled = false;
        fp.layers.set(f.fpLayer);
        f.fpInto.add(fp);
        this.shapes.push(fp);
      }
    }
    f.dressed(this.shapes);
    // (what is worn is put on again over the new body: its stains are measured in that body's space)
    this.wornShown = '';
    void this.dress();
  }
}
