// Far trees: each a card with a picture of the tree on it, eight ways round, taken at the start under the game's own sun and sky.

import * as THREE from 'three';
import type { TreeEntry } from '../core/assets';
import { TOUCH } from '../core/device';
import type { MeshPart } from '../core/gltf-utils';
import type { Atmosphere } from './atmosphere';
import { Cells, boxInside } from './cells';
import { CROWN_COLOUR, TREE_SNOW, SNOW_PAINT, TREE_TINT, snowUniforms } from './foliage';
import { footY } from './lod-set';
import { SNOW, type Instance } from './worldgen';
import { weatherUniforms } from './weather-paint';

/**
 * Where a tree's simpler model gives way to its baked card, metres. It was 115-130, which from
 * a yard in the woods kept five or six hundred models on screen, over a million triangles
 * most of them smaller than a pixel; then 85-100. A card has 384 points to its height, as many as a tree has on a
 * screen 1440 high at 64 m, and it is lit by the hour and from its own side as the model is: no nearer than that.
 */
export const HANDOVER: [number, number] = [66, 98];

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

/**
 * HOW MANY TIMES THE SIZE OF ITS FRAME A TREE IS PHOTOGRAPHED AT, each way. Taken at the frame's own size a spray of needles
 * a metre long was 25 points of a picture 1024 wide: read from so small a copy it was a lump, cut at one line it was a round
 * one, and every spruce from 70 m on was a stack of green balls (2026-12-28). Taken four times as large the needles are
 * cut out where they are, and sixteen points make one: the frame holds how much of each point the needles cover.
 */
const LENS = 4;

/** Shrinks the photograph into its frame: the plain mean of what fell on each point, as the picture's own sums need it. */
const shrink = () => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { map: { value: null as THREE.Texture | null }, at: { value: new THREE.Vector2() } },
  vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D map; uniform vec2 at; out vec4 o;
void main() {
  ivec2 from = ivec2(gl_FragCoord.xy - at) * ${LENS};
  o = vec4(0.0);
  for (int i = 0; i < ${LENS * LENS}; i++) o += texelFetch(map, from + ivec2(i % ${LENS}, i / ${LENS}), 0);
  o /= ${(LENS * LENS).toFixed(1)};
}`,
  depthTest: false,
  depthWrite: false,
  blending: THREE.NoBlending,
});

interface ImpostorVariant {
  row: number;
  w: number;
  h: number;
  pine: number;
  birch: number;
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
  private atmo!: Atmosphere;
  /** the seconds gone by, as the fog's own lines take them (see Atmosphere.seconds): the atmosphere's own number */
  private seconds: { value: number } = { value: 0 };

  /** what a tree is photographed on, one side at a time (see LENS); let go of when the last is taken */
  private plate!: THREE.WebGLRenderTarget;
  /** what the trees are photographed in: see `ask` */
  private studio!: { scene: THREE.Scene; sun: THREE.DirectionalLight; cam: THREE.OrthographicCamera; meshes: THREE.Mesh[][] };

  /**
   * The studio the trees are photographed in set up, and its shaders asked for, as soon as the trees are here: they are
   * photographed (`bake`) when everything else of the woods stands, and the page does not stand still for them then
   * (0.5 to 1 s of every start, 2026-12-27).
   */
  ask(renderer: THREE.WebGLRenderer, atmo: Atmosphere, kinds: { name: string; parts: MeshPart[]; entry: TreeEntry }[]) {
    this.atmo = atmo;
    this.seconds = atmo.seconds;
    const rows = kinds.length;
    this.atlas = new THREE.WebGLRenderTarget(FRAME_W * FRAMES, FRAME_H * rows, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.plate = new THREE.WebGLRenderTarget(FRAME_W * LENS, FRAME_H * LENS, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const scene = new THREE.Scene();
    scene.environment = atmo.envMap;
    // Match the live noon sky and the light returning from the ground (Atmosphere.applyLight).
    scene.environmentIntensity = 0.58;
    scene.add(new THREE.HemisphereLight(new THREE.Color(0.77, 0.79, 0.88), new THREE.Color(2.65, 2.438, 2.2525), 0.26));
    const sun = new THREE.DirectionalLight(atmo.sunColor, atmo.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048 * CARD_K, 2048 * CARD_K);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const meshes = kinds.map((k) => k.parts.map((p) => {
      // These materials belong to the bake alone. Keep the same patch and program keys.
      const material = p.material, patch = material.onBeforeCompile;
      material.onBeforeCompile = (shader, r) => {
        patch.call(material, shader, r);
        shader.uniforms.uFolBake.value = true;
      };
      const m = new THREE.Mesh(p.geometry, material);
      m.castShadow = m.receiveShadow = true;
      return m;
    }));
    this.studio = { scene, sun, cam, meshes };
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.plate);
    scene.add(...meshes.flat());
    renderer.compile(scene, cam);
    scene.remove(...meshes.flat());
    renderer.setRenderTarget(was);
  }

  bake(renderer: THREE.WebGLRenderer, atmo: Atmosphere, kinds: { name: string; parts: MeshPart[]; entry: TreeEntry }[]) {
    if (!this.studio) this.ask(renderer, atmo, kinds);
    const { scene, sun, cam } = this.studio, rows = kinds.length;
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(0, 0);
    const small = shrink(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), small), flat = new THREE.OrthographicCamera();
    quad.frustumCulled = false;
    small.uniforms.map.value = this.plate.texture;
    // (the picture's lesser copies are made once, after the last frame, not after each of the sixty-four)
    this.atlas.texture.generateMipmaps = false;

    kinds.forEach((k, row) => {
      const meshes = this.studio.meshes[row];
      scene.add(...meshes);
      const aspect = FRAME_W / FRAME_H;
      const w = Math.max(k.entry.radius * 2.1, k.entry.height * 1.04 * aspect);
      const h = w / aspect;
      this.variants.set(k.name, { row, w, h, pine: k.entry.leaf === 'pine' ? 1 : 0, birch: k.entry.bark === 'birch' ? 1 : 0 });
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
        renderer.setRenderTarget(this.plate);
        renderer.clear(true, true, true);
        renderer.render(scene, cam);
        if (row === rows - 1 && f === FRAMES - 1) this.atlas.texture.generateMipmaps = true;
        small.uniforms.at.value.set(vx, vy);
        renderer.setRenderTarget(this.atlas);
        renderer.render(quad, flat);
      }
      scene.remove(...meshes);
    });
    this.atlas.scissorTest = false;
    this.atlas.viewport.set(0, 0, this.atlas.width, this.atlas.height);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.autoClear = prevAuto;
    sun.shadow.dispose();
    small.dispose();
    quad.geometry.dispose();
    this.plate.dispose();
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
    for (const v of this.variants.values()) info[v.row] = new THREE.Vector4(v.w, v.h, v.birch, v.pine);
    const fog = scene.fog as THREE.FogExp2, atmo = this.atmo;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tAtlas: { value: this.atlas.texture },
        uCoverageCut: { value: 0.5 },
        uInfo: { value: info },
        uRows: { value: rows },
        uFade: { value: new THREE.Vector2(...HANDOVER) },
        fogColor: { value: fog.color },
        fogDensity: this.seconds,
        uWeather: weatherUniforms.uWeather,
        uCardSun: { value: atmo.sunDir },
        uCardTint: { value: atmo.sunTint },
        uBakeTint: { value: atmo.sunColor.clone() },
        uCardDirect: { get value() { return atmo.sunNow / Math.max(atmo.sunIntensity, 0.001); } },
        uCardSky: { get value() { return atmo.skyNow / (0.58 + 0.24 * atmo.night); } },
        ...snowUniforms,
      },
      defines: { NV: rows, USE_FOG: '', FOG_EXP2: '' },
      vertexShader: IMPOSTOR_VS,
      fragmentShader: IMPOSTOR_FS,
      alphaToCoverage: true,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.onBeforeRender = (renderer) => {
      // Only a multisampled target can represent the thin side of a feathered edge.
      this.material.uniforms.uCoverageCut.value = (renderer.getRenderTarget()?.samples ?? 0) > 0 ? 0.001 : 0.5;
    };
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
      // The whole part selects the tree. The fraction turns the atlas with its model.
      const turns = t.r / (2 * Math.PI);
      this.packVar[j] = t.v + Math.min(0.99999, turns - Math.floor(turns));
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
uniform vec2 uFade;
uniform vec3 uCardSun;
varying vec2 vUv;
varying vec4 vAtlas;
varying vec4 vTint;
varying vec4 vAspect;
varying vec3 vVeil;
varying vec2 vNear;
varying vec3 vFogWorldPos;
${TREE_TINT}
${TREE_SNOW}
${CROWN_COLOUR}
void main() {
  vec4 info = uInfo[int(iVar)];
  vec3 base = iPos.xyz;
  vec3 toCam = cameraPosition - base;
  vec3 flatDir = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(1e-5, 0.0, 0.0));
  vec3 right = vec3(flatDir.z, 0.0, -flatDir.x);
  float yaw = fract(iVar) * 6.2831853;
  float ang = atan(flatDir.x, flatDir.z) - yaw;
  float frame = mod(ang / 6.2831853 * ${FRAMES}.0 + ${FRAMES}.0, ${FRAMES}.0);
  float fade = smoothstep(uFade.x, uFade.y, length(toCam));
  vAtlas = vec4(frame, floor(iVar), fade, treeSnow(base));
  vTint = vec4(crownColour(info.w) * treeTint(base.xz, info.w), info.z);
  // Compare the lit side of this instance to the one photographed at zero yaw.
  vec2 face = vec2(1.04 * position.x, 0.34);
  vec2 light = vec2(dot(right, uCardSun), dot(flatDir, uCardSun));
  float live = dot(face, light);
  float baked = dot(face, light * cos(yaw) + vec2(light.y, -light.x) * sin(yaw));
  float farWood = smoothstep(80.0, 210.0, length(toCam));
  float drawFar = projectionMatrix[3][2] / (projectionMatrix[2][2] + 1.0);
  float pines = info.w * farWood;
  // Grey the needles before the atmospheric light is added. Keep the brown of a dead tree.
  // (a leaf tree on the hills across the valley goes the same way as the spruces it stands among, further off: with its
  // meadow's yellow light kept it was a bright blot on a blue hill)
  float hills = smoothstep(150.0, 330.0, length(toCam)) * (1.0 - info.w);
  vTint.rgb = mix(vTint.rgb, vec3(dot(vTint.rgb, vec3(0.25, 0.65, 0.10))), 0.34 * pines + 0.30 * hills);
  vVeil.x = smoothstep(70.0, 174.0, length(toCam)) * (1.0 - smoothstep(0.70, 0.95, length(toCam) / drawFar)) * (1.0 - pines) * (1.0 - 0.92 * hills);
  // The atlas has no planted yaw. Restore windward loading in the live view.
  vVeil.y = -dot(right.xz * (1.45 * position.x) + flatDir.xz * 0.45, uRimeWind);
  vVeil.z = 0.035 * info.w * smoothstep(${SNOW.from.toFixed(1)}, ${SNOW.full.toFixed(1)}, base.y);
  float baseLight = 1.0 + 0.39 * (live - baked) - farWood * mix(0.1428, 0.54, info.w) - 0.24 * hills;
  vAspect = vec4(live, baseLight, info.w, farWood);
  // What a tree does near by that its picture did not, let go of as the wood runs together far off, so that the model and
  // its card are one tree while the one melts into the other (the owner, 2026-12-27: "the trees are changing too many times
  // as i approach them"): the sun through its leaves from behind (x), and how near it is (y).
  vNear = vec2(max(0.0, -light.y) * (1.0 - farWood), 1.0 - farWood);
  vec3 wp = base + right * position.x * info.x * iPos.w + vec3(0.0, position.y * info.y * iPos.w, 0.0);
  wp += flatDir * 1.5;
  vUv = uv;
  // Lengthen only the air column through the lower branches, keeping the same ray.
  vFogWorldPos = wp + (wp - cameraPosition) * ((0.16 * farWood + 0.10 * pines) * (1.0 - uv.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const IMPOSTOR_FS = /* glsl */ `
uniform sampler2D tAtlas;
uniform float uCoverageCut;
uniform float uRows;
uniform vec3 uCardTint;
uniform vec3 uBakeTint;
uniform float uCardSky;
uniform float uCardDirect;
varying vec2 vUv;
varying vec4 vAtlas;
varying vec4 vTint;
varying vec4 vAspect;
varying vec3 vVeil;
varying vec2 vNear;
#include <fog_pars_fragment>
float vSmall;
vec4 frameSample(float f) {
  float fi = mod(floor(f), ${FRAMES}.0);
  // (held half a point of the copy it is read from inside its own frame: the foot of the tree above in the sheet hung over
  // every far crown as a row of dashes)
  vec2 in2 = min(vec2(0.5 / 256.0, 0.5 / 384.0) * exp2(ceil(vSmall)), vec2(0.12));
  vec2 at = clamp(vUv, in2, 1.0 - in2);
  vec2 uv = vec2((fi + at.x) / ${FRAMES}.0, (uRows - 1.0 - vAtlas.y + at.y) / uRows);
  // (A broadleaf's leaves and the gaps between them ran together in the copy its size asks for, and its crown was a few solid
  // lumps on a stick from 74 m on. Read over a step sharper, and cut a little higher below, it covers what the tree itself
  // does at 90 to 160 m, and still changes less than that when the eye moves by a quarter of a dot.)
  // (A spruce's needles are at the frame's own grain, and half a step softer they are a smooth green edge.)
  return texture2D(tAtlas, uv, -1.25 + 0.45 * vAspect.z);
}
void main() {
  // (which of the picture's lesser copies the card is read from)
  vSmall = clamp(0.5 * log2(max(dot(dFdx(vUv), dFdx(vUv)) + dot(dFdy(vUv), dFdy(vUv)), 1e-9) * 147456.0), 0.0, 6.0);
  // Shorten the double exposure of two neighbouring silhouettes.
  float t = smoothstep(0.30, 0.70, fract(vAtlas.x));
  vec4 c = frameSample(vAtlas.x + step(1.0, t));
  if (t > 0.0 && t < 1.0) c = mix(c, frameSample(vAtlas.x + 1.0), t);
  // Keep the holes between sprays as the mip shrinks. Open the lower crown a little more.
  float cut = 0.46 - 0.014 * min(vSmall, 4.0) + 0.062 * (1.0 - vUv.y) + 0.05 * (1.0 - vAspect.z) + 0.10 * vNear.y * vAspect.z;
  float coverage = smoothstep(cut - 0.16, cut + 0.16, c.a);
  if (coverage < uCoverageCut) discard;
  if (vAtlas.z < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < 1.0 - vAtlas.z) discard;

  // Independent radiance for leaf and wood survives filtering across a branch.
  c.b -= c.a;
  c.rgb /= c.a;
  float side = clamp(0.48 + vAspect.x + 0.22 * (vUv.y - 0.5), 0.0, 1.0);
  float sunlit = side * smoothstep(0.009, 0.083, c.r + c.g);
  vec3 sun = uCardTint * uCardDirect / uBakeTint;
  vec3 light = mix(vec3(uCardSky), sun, sunlit);
  vec3 bark = mix(vec3(1.24, 1.0, 0.74), vec3(1.055, 1.0, 0.90), vTint.w);
  // On distant spruce only the sunward flank clears the shadow of neighbouring crowns.
  float flank = smoothstep(0.42, 0.94, sunlit - 0.22 * (vUv.y - 0.5));
  float relief = vAspect.y + vAspect.w * mix(0.34 * sunlit, 0.46 * flank, vAspect.z);
  vec3 leaf = vTint.rgb * mix(vec3(0.98, 1.0, 1.12), vec3(1.19, 1.0, 0.72), sunlit);
  vec3 tree = light * (leaf * (c.r * relief) + bark * (c.g * (1.0 + 0.9 * vNear.y)));
  tree += sun * vTint.rgb * vec3(1.25, 1.2, 0.35) * (c.r * vNear.x * (0.55 + 0.6 * vUv.y));
  if (vAtlas.w > 0.0) {
    // Below the bias a leaf has fallen. Above it the atlas carries lit frost.
    if (-c.b * vAtlas.w > 0.46) discard;
    float rim = vVeil.z * min(1.0, 2.0 * abs(vUv.x - 0.5) + vUv.y) * step(0.001, c.r);
    float load = max(rim, c.b) * vAtlas.w * (1.0 + 0.24 * vVeil.y);
    vec3 snowLight = mix(vec3(0.78, 0.91, 1.12) * uCardSky, sun, side * smoothstep(0.14, 0.84, c.b));
    tree *= 1.0 - 0.34 * vAspect.z * vAtlas.w;
    tree = tree * (1.0 - min(0.97, load * 1.38)) + ${SNOW_PAINT} * snowLight * load;
  }
  tree *= mix(mix(0.53, 0.88, vNear.y), 1.0, smoothstep(0.0, 0.27, vUv.y));
  gl_FragColor = vec4(tree, coverage);
  #include <fog_fragment>
  // Keep the air's brightness. Light between the lower rows picks up the colour of the wood.
  float veil = vVeil.x * min(1.0, 1.15 * uCardDirect) * (1.0 - vAtlas.w) * (1.0 - vTint.w * smoothstep(0.01, 0.11, c.g));
  vec2 scattered = tree.rb + vec2(0.86, 0.51 + 0.13 * vAspect.z) * (gl_FragColor.g - tree.g);
  gl_FragColor.rb = mix(gl_FragColor.rb, max(scattered, vec2(0.0)), veil * 0.91);
}`;
