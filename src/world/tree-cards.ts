// Far trees: each a card with a picture of the tree on it, eight ways round, taken at the start under the game's own sun and sky.

import * as THREE from 'three';
import type { TreeEntry } from '../core/assets';
import { TOUCH } from '../core/device';
import type { MeshPart } from '../core/gltf-utils';
import type { Atmosphere } from './atmosphere';
import { Cells, boxInside } from './cells';
import { SNOW_LIES, SNOW_PAINT, snowUniforms } from './foliage';
import { footY } from './lod-set';
import type { Instance } from './worldgen';

/**
 * Where a tree's simpler model gives way to its baked card, metres. It was 115-130, which from
 * a yard in the woods kept five or six hundred models on screen, over a million triangles
 * most of them smaller than a pixel. Past 85 m a card cannot be told from the model, and
 * handing over there took 3-11 % off the frame wherever a wood is in view.
 */
export const HANDOVER: [number, number] = [85, 100];

const _sphere = new THREE.Sphere();
const _box = new THREE.Box3();

const FRAMES = 8;
/**
 * On a phone each frame is half the size each way. Drawn with four samples a pixel, the whole atlas was 300 MB on the
 * card while it was made, at the very moment iPhones closed the page (their start reports, 2026-10-22: most deaths at
 * "forest"; a player: "I get 'a problem occured' on ios"). A card is drawn 130 m off and more, under a hundred
 * pixels tall on a phone's screen: a frame of 192 is more than it has room to show.
 */
const CARD_K = TOUCH ? 0.5 : 1;
const FRAME_W = 256 * CARD_K;
const FRAME_H = 384 * CARD_K;

/** A picture drawn with several samples a pixel, copied texel for texel to one without them (its mipmaps made again as
 * three makes them, from the same level), and the first let go of. */
function unsampled(renderer: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget {
  const f = from.texture;
  const to = new THREE.WebGLRenderTarget(from.width, from.height, { type: f.type, format: f.format as THREE.PixelFormat, depthBuffer: false, generateMipmaps: f.generateMipmaps, minFilter: f.minFilter, magFilter: f.magFilter, wrapS: f.wrapS, wrapT: f.wrapT, colorSpace: f.colorSpace as THREE.ColorSpace, anisotropy: f.anisotropy });
  const copy = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { map: { value: f } },
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; precision highp sampler2D; uniform sampler2D map; out vec4 o; void main() { o = texelFetch(map, ivec2(gl_FragCoord.xy), 0); }',
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy);
  quad.frustumCulled = false;
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(to);
  renderer.render(quad, new THREE.OrthographicCamera());
  renderer.setRenderTarget(was);
  copy.dispose();
  quad.geometry.dispose();
  from.dispose();
  return to;
}
/**
 * SNOW ON A TREE'S CARD. A card is a picture of the tree in leaf, lit as it stood at noon; where snow lies the
 * tree itself is white (foliagePatch lays snow on its boughs), and its card was left almost as green as it was
 * photographed, so that a wood in the snow was green from far off and turned white tree by tree as somebody walked
 * up to it. The ruling (2026-10-13): "A tree standing where snow lies shows snow from far as it does from near".
 * So the card's snow is laid as the model's is and lit as the picture is lit:
 *   laid  – on a leaf, the share of it the model lays (its own sum is the patches' 0.5 to 0.92, which the card
 *           has too, times 0.65 to 1 by how a bough faces: this is the middle of that); none on the trunk
 *   light – a point of the picture is as bright as the leaf there is in itself times the light that fell on it.
 *           Snow is laid in that same light: so many times the picture's own brightness there (one over how
 *           bright a leaf is in itself)
 *   most  – and never reckoned brighter than this: a glint on a needle is not a floodlight on the snow
 *   cold  – a picture's brightness says how much light fell and not of what colour. Half the light on a bough in
 *           a wood is the sky's, and snow shows it where a green needle does not: the card's snow is this much
 *           bluer than its paint (so much taken from the red, so much put on the blue)
 * `light` and `cold` are MEASURED, not reckoned. At the fort, in three looks along its track, one frozen moment of
 * each was drawn three ways: with no trees, with the handover pushed out so that the trees 68 to 125 m off were
 * models, and pulled in so that the same trees were cards. On the 82,000 points of the screen where a tree stood
 * in both and had changed hands, the models were (126, 131, 139) of 255 on the mean with 22% of their points
 * pale; the cards as they had been, (62, 70, 61) and 2%. Of twenty-five pairs tried, light 28 and cold 0.12 came
 * nearest: (124, 129, 135) and 19%. Measured again in two of those looks on the shader as it stands: the cards
 * within 2 of 255 of the models on the mean, and 2 in a hundred fewer of their points pale. (What it does not
 * match: the darkest tenth of a card's points are darker than the model's, 66 of 255 against 96. A bough in deep
 * shade is lit by the sky, and the picture has it dark.)
 * One number serves every kind of tree: it was measured on the pines and birches that stand there.
 */
const CARD_SNOW = { laid: 0.82, light: 28, most: 3, cold: 0.12 };

interface ImpostorVariant {
  row: number;
  w: number;
  h: number;
}

export class Impostors {
  mesh!: THREE.Mesh;
  geo!: THREE.InstancedBufferGeometry;
  iPos!: THREE.InstancedBufferAttribute;
  iVar!: THREE.InstancedBufferAttribute;
  variants = new Map<string, ImpostorVariant>();
  atlas!: THREE.WebGLRenderTarget;
  private all: { x: number; y: number; z: number; s: number; v: number; r: number }[] = [];
  /** every card, wherever it stands: `all` is those drawn (see `only`) */
  private full: { x: number; y: number; z: number; s: number; v: number; r: number }[] = [];
  material!: THREE.ShaderMaterial;
  /** how much of the day's light there is (the atmosphere's own figure, once the cards have been photographed) */
  private daylight: { value: number } = { value: 1 };
  /** the seconds gone by, as the fog's own lines take them (see Atmosphere.seconds): the atmosphere's own number */
  private seconds: { value: number } = { value: 0 };

  bake(renderer: THREE.WebGLRenderer, atmo: Atmosphere, kinds: { name: string; parts: MeshPart[]; entry: TreeEntry }[]) {
    this.daylight = atmo.daylight;
    this.seconds = atmo.seconds;
    const rows = kinds.length;
    this.atlas = new THREE.WebGLRenderTarget(FRAME_W * FRAMES, FRAME_H * rows, {
      type: THREE.HalfFloatType,
      samples: 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const scene = new THREE.Scene();
    scene.environment = atmo.envMap;
    scene.environmentIntensity = 0.9;
    const sun = new THREE.DirectionalLight(atmo.sunColor, atmo.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048 * CARD_K, 2048 * CARD_K);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);

    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.atlas);
    renderer.setClearColor(0x1b2416, 0);
    renderer.clear(true, true, true);

    kinds.forEach((k, row) => {
      const meshes = k.parts.map((p) => new THREE.Mesh(p.geometry, p.material));
      meshes.forEach((m) => {
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
      });
      const aspect = FRAME_W / FRAME_H;
      const w = Math.max(k.entry.radius * 2.1, k.entry.height * 1.04 * aspect);
      const h = w / aspect;
      this.variants.set(k.name, { row, w, h });
      // light shadow frustum around this tree
      const R = Math.max(k.entry.radius, k.entry.height) * 1.2;
      sun.position.copy(atmo.sunDir).multiplyScalar(R * 3).add(new THREE.Vector3(0, k.entry.height / 2, 0));
      sun.target.position.set(0, k.entry.height / 2, 0);
      Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 6 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.needsUpdate = true;

      for (let f = 0; f < FRAMES; f++) {
        const a = (f / FRAMES) * Math.PI * 2;
        cam.left = -w / 2;
        cam.right = w / 2;
        cam.top = h / 2;
        cam.bottom = -h / 2;
        cam.position.set(Math.sin(a) * 60, h / 2, Math.cos(a) * 60);
        cam.lookAt(0, h / 2, 0);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        const vx = f * FRAME_W;
        const vy = (rows - 1 - row) * FRAME_H;
        this.atlas.viewport.set(vx, vy, FRAME_W, FRAME_H);
        this.atlas.scissor.set(vx, vy, FRAME_W, FRAME_H);
        this.atlas.scissorTest = true;
        renderer.setRenderTarget(this.atlas);
        renderer.render(scene, cam);
      }
      meshes.forEach((m) => scene.remove(m));
    });
    this.atlas.scissorTest = false;
    this.atlas.viewport.set(0, 0, this.atlas.width, this.atlas.height);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.autoClear = prevAuto;
    sun.shadow.dispose();
    // (Drawn with four samples a pixel, once; what the cards are drawn with after is its resolved picture. The four
    // samples, 300 MB in half floats at 2048x3072, were kept on the card the whole game: counted by what the card was
    // given, 2026-10-20, the owner asking what fills it. The picture is copied as it is to one without them.)
    if (!(import.meta.env.DEV && (globalThis as { __atlasAsWas?: boolean }).__atlasAsWas)) this.atlas = unsampled(renderer, this.atlas);
  }

  build(scene: THREE.Scene, trees: Instance[], rows: number) {
    for (const t of trees) {
      const v = this.variants.get(t.kind);
      if (!v) continue;
      this.cardOf.set(t, this.full.length);
      // (the card stands where the tree it is a picture of is seated)
      this.full.push({ x: t.x, y: footY(t), z: t.z, s: t.scale, v: v.row, r: t.rot });
    }
    this.all = this.full;
    this.index();
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.geo.setAttribute('uv', quad.getAttribute('uv'));
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(this.all.length * 4), 4);
    this.iVar = new THREE.InstancedBufferAttribute(new Float32Array(this.all.length), 1);
    this.iPos.setUsage(THREE.DynamicDrawUsage);
    this.iVar.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', this.iPos);
    this.geo.setAttribute('iVar', this.iVar);
    this.geo.instanceCount = 0;

    const info: THREE.Vector4[] = [];
    for (const v of this.variants.values()) info[v.row] = new THREE.Vector4(v.w, v.h, v.row, 0);
    const fog = scene.fog as THREE.FogExp2;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tAtlas: { value: this.atlas.texture },
        uInfo: { value: info },
        uRows: { value: rows },
        uFade: { value: new THREE.Vector2(...HANDOVER) },
        fogColor: { value: fog.color },
        fogDensity: this.seconds,
        // (the cards were photographed by day: at night they are turned down with the rest)
        uDaylight: this.daylight,
        // (where snow lies by place and not by height, src/world/snow.ts: a tree's card is told what the tree is)
        ...snowUniforms,
        // (and how its snow is laid and lit: see CARD_SNOW)
        uCardSnow: { value: new THREE.Vector4(CARD_SNOW.laid, CARD_SNOW.light, CARD_SNOW.most, CARD_SNOW.cold) },
      },
      defines: { NV: rows, USE_FOG: '', FOG_EXP2: '' },
      vertexShader: IMPOSTOR_VS,
      fragmentShader: IMPOSTOR_FS,
      alphaToCoverage: true,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
  }

  /** the squares and the packed lists of the cards drawn (`all`) */
  private index() {
    this.cells = new Cells(this.all.flatMap((t) => [t.x, t.y, t.z]), this.all.length, 64, this.all.map((t) => t.s));
    // every card as it goes into the buffers, square by square (see `update`)
    this.packPos = new Float32Array(this.all.length * 4);
    this.packVar = new Float32Array(this.all.length);
    this.all.forEach((_, j) => {
      const t = this.all[this.cells.idx[j]];
      this.packPos.set([t.x, t.y, t.z, t.s], j * 4);
      this.packVar[j] = t.v;
    });
    this.order = new Int32Array(this.all.length + this.cells.w * this.cells.h);
    this.packedAt = null;
    // (and the buffers written again on the next frame, whatever it draws)
    this.sig = NaN;
  }

  /** only the cards of trees standing where `area` says (null: all of them): see LodSet.only */
  only(area: ((x: number, z: number) => boolean) | null) {
    if (!this.full.length) return;
    this.all = area ? this.full.filter((t) => area(t.x, t.z)) : this.full;
    this.index();
  }

  /** each tree's card, by the tree */
  private cardOf = new Map<Instance, number>();
  /**
   * A felled tree's card is drawn at no size (and at its own again when it stands): only its number is changed in what
   * is sent to the card, never the squares made again (src/world/felling.ts).
   */
  hide(t: Instance, down: boolean) {
    const k = this.cardOf.get(t);
    if (k === undefined || !this.cells) return;
    const card = this.full[k];
    card.s = down ? 0 : t.scale;
    // (where each card is in the packed lists, worked out once: a player coming in to a server with hundreds of trees
    // down would otherwise go through every card for each of them)
    if (!this.packedAt) {
      this.packedAt = new Map();
      for (let j = 0; j < this.all.length; j++) this.packedAt.set(this.all[this.cells.idx[j]], j);
    }
    const j = this.packedAt.get(card);
    if (j !== undefined) this.packPos[j * 4 + 3] = card.s;
    this.sig = NaN;
  }
  private packedAt: Map<object, number> | null = null;

  private sig = 0;
  private cells!: Cells;
  /** the cards' places and kinds in the order of `cells.idx`: a square's are a run of them */
  private packPos!: Float32Array;
  private packVar!: Float32Array;
  /** what a frame draws, in order: a square whole (~its number), or one card (its place in the packed lists) */
  private order!: Int32Array;

  /** from how far off the cards are drawn (they come in between the two) */
  reach(from: number, full: number) {
    (this.material.uniforms.uFade.value as THREE.Vector2).set(from, full);
  }

  private isShut = false;
  /** none of them drawn: see Vegetation.under */
  shut(on: boolean) {
    this.isShut = on;
    this.mesh.visible = !on;
  }

  update(cam: THREE.Vector3, frustum: THREE.Frustum, near: number) {
    if (this.isShut) return;
    let n = 0, m = 0;
    let sig = 0;
    const { all, cells, order, packPos, packVar } = this;
    if (!cells) return;
    // (Square by square, see Cells: a square wholly out of view is passed over, one wholly in it needs no tree's own
    // test of the view, nor of the eye's nearness when the whole square is past it, and goes into the buffers whole.
    // What is to be drawn is known before anything is written: standing still, nothing is.)
    for (let k = 0; k < cells.w * cells.h; k++) {
      const s = cells.start[k], e = cells.start[k + 1];
      if (s === e) continue;
      const b = k * 7, r = 14 * cells.box[b + 6];
      _box.min.set(cells.box[b] - r, cells.box[b + 2] + 8 - r, cells.box[b + 4] - r);
      _box.max.set(cells.box[b + 1] + r, cells.box[b + 3] + 8 + r, cells.box[b + 5] + r);
      if (!frustum.intersectsBox(_box)) continue;
      const inView = boxInside(frustum, _box);
      const dy = Math.max(cells.box[b + 2] - cam.y, 0, cam.y - cells.box[b + 3]);
      const past = cells.near2(k, cam.x, cam.z) + dy * dy >= near * near;
      if (inView && past) {
        order[m++] = ~k;
        n += e - s;
        sig = (Math.imul(sig, 31) + ~k) | 0;
        continue;
      }
      for (let j = s; j < e; j++) {
        const t = all[cells.idx[j]];
        // (the same measure the model fades by: from the eye to the foot of the tree)
        if (!past) {
          const dx = t.x - cam.x, dy = t.y - cam.y, dz = t.z - cam.z;
          if (dx * dx + dy * dy + dz * dz < near * near) continue;
        }
        if (!inView) {
          _sphere.center.set(t.x, t.y + 8, t.z);
          _sphere.radius = 14 * t.s;
          if (!frustum.intersectsSphere(_sphere)) continue;
        }
        order[m++] = j;
        n++;
        sig = (Math.imul(sig, 31) + j) | 0;
      }
    }
    // the same trees as last frame, in the same order: the buffers are already right
    if (sig === this.sig && n === this.geo.instanceCount) return;
    const p = this.iPos.array as Float32Array, v = this.iVar.array as Float32Array;
    let w = 0;
    for (let q = 0; q < m; q++) {
      const o = order[q];
      if (o < 0) {
        const s = cells.start[~o], e = cells.start[~o + 1];
        p.set(packPos.subarray(s * 4, e * 4), w * 4);
        v.set(packVar.subarray(s, e), w);
        w += e - s;
      } else {
        p[w * 4] = packPos[o * 4];
        p[w * 4 + 1] = packPos[o * 4 + 1];
        p[w * 4 + 2] = packPos[o * 4 + 2];
        p[w * 4 + 3] = packPos[o * 4 + 3];
        v[w++] = packVar[o];
      }
    }
    this.sig = sig;
    this.geo.instanceCount = n;
    this.iPos.clearUpdateRanges();
    this.iPos.addUpdateRange(0, n * 4);
    this.iPos.needsUpdate = true;
    this.iVar.clearUpdateRanges();
    this.iVar.addUpdateRange(0, n);
    this.iVar.needsUpdate = true;
  }
}

const IMPOSTOR_VS = /* glsl */ `
attribute vec4 iPos;
attribute float iVar;
uniform vec4 uInfo[NV];
uniform float uRows;
varying vec2 vUv;
varying float vFrame;
varying float vRow;
varying float vDist;
varying float vSnow;
varying vec3 vCard;
varying vec3 vFogWorldPos;
${SNOW_LIES}
void main() {
  vec4 info = uInfo[int(iVar + 0.5)];
  vec3 base = iPos.xyz;
  vSnow = snowLies(base);
  // (where on the card a point is, metres across from its middle and up from its foot; and a number of the tree's own)
  vCard = vec3(position.x * info.x * iPos.w, position.y * info.y * iPos.w, mod(dot(base.xz, vec2(0.71, 1.13)), 6.2831853));
  vec3 toCam = cameraPosition - base;
  vec3 flatDir = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(1e-5, 0.0, 0.0));
  vec3 right = vec3(flatDir.z, 0.0, -flatDir.x);
  float ang = atan(flatDir.x, flatDir.z);
  vFrame = mod(ang / 6.2831853 * ${FRAMES}.0 + ${FRAMES}.0, ${FRAMES}.0);
  vec3 wp = base + right * position.x * info.x * iPos.w + vec3(0.0, position.y * info.y * iPos.w, 0.0);
  // nudge toward the camera so the card doesn't sink into slopes
  wp += flatDir * 1.5;
  vUv = uv;
  vRow = info.z;
  vDist = length(toCam);
  vFogWorldPos = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const IMPOSTOR_FS = /* glsl */ `
uniform sampler2D tAtlas;
uniform float uRows;
uniform vec2 uFade;
uniform float uDaylight;
// (a card's snow: how much of a leaf it is laid on, how many times the picture's own brightness it is lit by, the most that is reckoned, and how much bluer than that the light is)
uniform vec4 uCardSnow;
varying vec2 vUv;
varying float vFrame;
varying float vRow;
varying float vDist;
varying float vSnow;
varying vec3 vCard;
#include <fog_pars_fragment>
vec4 frameSample(float f) {
  float fi = mod(floor(f), ${FRAMES}.0);
  vec2 uv = vec2((fi + clamp(vUv.x, 0.004, 0.996)) / ${FRAMES}.0, (uRows - 1.0 - vRow + vUv.y) / uRows);
  return texture2D(tAtlas, uv);
}
void main() {
  float t = fract(vFrame);
  vec4 a = frameSample(vFrame);
  vec4 b = frameSample(vFrame + 1.0);
  vec4 c = mix(a, b, smoothstep(0.25, 0.75, t));
  float fade = smoothstep(uFade.x, uFade.y, vDist);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // the model dissolves over the same stretch by the same pattern (see foliagePatch): the card
  // takes just the pixels it gives up, so the two never leave a hole or draw twice
  if (c.a < 0.45 || (fade < 0.999 && ign < 1.0 - fade)) discard;
  // Snow on it, as on the tree it is a picture of (see CARD_SNOW): on its leaves, in patches of the grain the
  // model's own snow lies in, and none on its trunk, which is told from a leaf by being redder than it is green.
  // (The patches are fixed to the card, and each tree has its own: laid by where in the world a point of the card
  // is, as the model's are, they would creep over the boughs as the card turned to face whoever walked past.) The
  // picture is of a lit tree, so the snow is lit as the tree was: where a bough stood in the sun the snow on it is
  // bright, and under the boughs it is in their shade. A card with no snow on it is the picture and nothing else.
  if (vSnow > 0.0) {
    float lit = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    float leaf = smoothstep(-0.04, 0.08, (c.g - c.r) / max(lit, 1e-4));
    float patchy = 0.5 + 0.5 * sin(vCard.x * 3.1 + vCard.y * 5.3 + vCard.z) * sin(vCard.x * 2.7 - vCard.y * 4.1 + vCard.z * 1.7);
    vec3 cold = vec3(1.0 - uCardSnow.w, 1.0 - 0.2 * uCardSnow.w, 1.0 + uCardSnow.w);
    c.rgb = mix(c.rgb, ${SNOW_PAINT} * cold * min(lit * uCardSnow.y, uCardSnow.z), vSnow * mix(0.5, 0.92, patchy) * uCardSnow.x * leaf);
  }
  gl_FragColor = vec4(c.rgb * uDaylight, 1.0);
  #include <fog_fragment>
}`;
