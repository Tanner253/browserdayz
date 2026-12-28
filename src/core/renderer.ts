import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  type Pass,
  BloomEffect,
  ChromaticAberrationEffect,
} from 'postprocessing';
import { Upscale } from './upscale';
import { Film } from '../world/daylight';
import { N8AOPostPass } from 'n8ao';
import { breathe } from './breathe';
import { oneDraw } from './one-draw';
import { CardKeep, walkShown } from './card-keep';
import { lightsOnlyWhereTheyReach } from './light-reach';
import { Lamps, Shaders, type Program } from './shaders';

lightsOnlyWhereTheyReach();

/** a part of a thing to be drawn once ahead of its being shown, and what that is a first drawing with */
interface Ahead { o: THREE.Object3D; keys: string[]; tries?: number }
/** how many frames a thing to be drawn ahead waits on its shaders being made before it is drawn whatever (see drawOnce) */
const AHEAD_TRIES = 240;
/** how many parts of the world are drawn ahead at a time while the game loads (see Renderer.drawWorldAhead) */
const WORLD_AHEAD = 48;
/** the layer a thing is on while it is drawn ahead (see Renderer.drawAhead): nothing else is on it */
const AHEAD_LAYER = 29;
/** how near a thing has to be for its pictures to be put on the card before it is first drawn, metres (see Renderer.lookAhead) */
const AHEAD_M = 500;
const _near = new THREE.Vector3();

/** how far from the eye the nearest of a thing is, or of its copies, metres */
function nearestOf(m: THREE.Mesh, eye: THREE.Vector3): number {
  // (a set that shows only those of its copies near enough, and knows where all of them are: see LodSet.nearest)
  const knows = (m.userData as { nearest?: (eye: THREE.Vector3, within: number) => number }).nearest;
  if (knows) return knows(eye, AHEAD_M);
  const im = m as THREE.InstancedMesh;
  if (im.isInstancedMesh) {
    const e = im.instanceMatrix.array as Float32Array;
    let best = Infinity;
    for (let i = 0; i < im.count; i++) best = Math.min(best, _near.set(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14]).applyMatrix4(m.matrixWorld).distanceToSquared(eye));
    return Math.sqrt(best);
  }
  // (a body: where it stands, its ball being worked out through every point of it as bent; a batch: the ball it keeps
  // round all of itself; anything else, its shape's)
  if ((m as THREE.SkinnedMesh).isSkinnedMesh) return _near.setFromMatrixPosition(m.matrixWorld).distanceTo(eye);
  const own = (m as unknown as { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?: () => void }).boundingSphere;
  if (own === null) (m as unknown as { computeBoundingSphere(): void }).computeBoundingSphere();
  const s = own !== undefined ? (m as unknown as { boundingSphere: THREE.Sphere }).boundingSphere : (m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!));
  return Math.max(0, _near.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(eye) - s.radius * m.matrixWorld.getMaxScaleOnAxis());
}
/** development: parts of getting a thing ready left out, to see what each costs (?try=noahead,nolook) */
const TRY = new Set((import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('try') ?? '' : '').split(','));

const shapes = new WeakMap<THREE.BufferGeometry, string>();
/**
 * What kind of shape a thing is drawn from, as the card's driver tells kinds apart: which measures each point has
 * and what sort of number each is kept as, and whether it is one of a list or moved by bones. A shader is made
 * over by the driver for each kind it is first drawn with.
 */
function shapeOf(o: THREE.Object3D): string {
  const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  let s = g ? shapes.get(g) : '';
  if (g && s === undefined) {
    s = Object.keys(g.attributes)
      .sort()
      .map((k) => {
        const at = g.attributes[k] as THREE.BufferAttribute;
        return `${k}${at.itemSize}${at.array?.constructor.name.slice(0, 3) ?? ''}${at.normalized ? 'n' : ''}`;
      })
      .join(',');
    shapes.set(g, s);
  }
  return `${s}${(o as THREE.InstancedMesh).isInstancedMesh ? '|list' : ''}${(o as THREE.SkinnedMesh).isSkinnedMesh ? '|bones' : ''}`;
}

/** The shader each of these materials was last written with. */
export function programsOf(renderer: THREE.WebGLRenderer, materials: Iterable<THREE.Material>): Program[] {
  const out: Program[] = [];
  for (const m of materials) {
    // (Every shader the material has, not only the last made: a see-through thing seen from both sides has one for
    // its back faces and one for its front, and only the front was waited for. Its back faces were then drawn ahead
    // while the card was still making their shader, and the page stood still until it had: 250 to 400 ms, the
    // holographic sight's glass, on coming into the street with one lying there.)
    const props = renderer.properties.get(m) as { currentProgram?: Program; programs?: Map<string, Program> };
    if (props.programs?.size) for (const p of props.programs.values()) out.push(p);
    else if (props.currentProgram) out.push(props.currentProgram);
  }
  return out;
}

/** What a shader is written for in a part: its paints, the sort of thing it is, its shape, and whether shadows fall on it (null: nothing drawn) */
function kindOf(o: THREE.Object3D): string | null {
  const d = o as THREE.Mesh & THREE.InstancedMesh & THREE.SkinnedMesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isBatchedMesh?: boolean };
  if (!(d.isMesh || d.isPoints || d.isLine || d.isSprite) || !d.material) return null;
  const ms = Array.isArray(d.material) ? d.material : [d.material];
  return `${ms.map((m) => m.uuid).join(',')}|${+!!d.isSkinnedMesh}${+!!d.isInstancedMesh}${+!!d.instanceColor}${+!!d.isBatchedMesh}${+!!d.isPoints}${+!!d.isLine}${+!!d.isSprite}${+d.receiveShadow}|${d.morphTargetInfluences?.length ?? 0}|${shapeOf(o)}`;
}

/**
 * Over when the card has made every one of these shaders (its own workers make them, where it has any, while the
 * game goes on). (The library's own waiting asks the card every hundredth of a second, of every material, whether
 * its shader is made; and each asking is a trip to the card and back, behind whatever the card is busy with: 17 ms
 * measured, with nothing drawn. Asked once now, and then a few times a good while apart. A dozen shaders asked for
 * together are four seconds in the making on a laptop: waited for as long as six, and then drawn as they are.)
 */
export async function made(programs: Iterable<Program>, most = 6100): Promise<boolean> {
  const done = () => {
    for (const p of programs) if (!p.isReady()) return false;
    return true;
  };
  const t0 = performance.now();
  for (let i = 0; !done(); i++) {
    if (performance.now() - t0 > most) return false;
    await new Promise((r) => setTimeout(r, i ? 150 : 250));
  }
  return true;
}

export interface QualitySettings {
  renderScale: number;
  msaa: number;
  ao: boolean;
  aoHalfRes: boolean;
}

/**
 * Owns the WebGL renderer and the post-processing chain:
 *   world pass -> N8AO -> viewmodel pass (own FOV, depth cleared) -> bloom/tonemap/grade
 */
/** a picture of more points than this has its corners shaded at half size (see `resize`): 1920x1200 is under it, 2560x1440 over */
const AO_WHOLE_UP_TO = 3.0e6;

/**
 * The sun's shadow maps draw most things with one material of three's own, and three chooses that material's shader
 * again whenever the thing it is drawn on is of another sort than the last one was (one drawn many times over, one
 * with bones, one plain): eighteen times a frame in the street, each a sixtieth of a millisecond, and its program
 * swapped each time. Things drawn many times over, things with bones and the buildings' batches are each given one of their own: the same
 * material three's is, so nothing is drawn otherwise (see `sortShadows`).
 */
const SHADOW_OWN = { many: new THREE.MeshDepthMaterial(), boned: new THREE.MeshDepthMaterial(), batch: new THREE.MeshDepthMaterial() };
/**
 * three works a skeleton's bones out once for each of its own frames, and counts a frame on between its walk over
 * the scene and its drawing of the shadow maps: every body that casts a shadow had its bones worked out twice in the
 * one drawing (127 skeletons a frame for 64 bodies' parts, with the horde about). Once a drawing (a call of three's
 * render: nothing of the game's own runs between the two), and again for the next.
 */
let draws = 0;
const skeletonUpdate = THREE.Skeleton.prototype.update;
/**
 * And none of whose bones has moved since it was last worked out (each says when it last was: src/core/bones.ts) it is
 * as it was, and is not sent to the card again. Those that have are put straight into the list the card is sent, twelve
 * numbers of each: three makes a whole matrix of each and copies that over, a twentieth of the village's frame, 2026-12-27.
 */
THREE.Skeleton.prototype.update = function onceADraw(this: THREE.Skeleton & { drawn?: number; stood?: number; into?: Float32Array | null }) {
  if (this.drawn === draws) return;
  this.drawn = draws;
  const { bones, boneInverses, boneMatrices } = this;
  let last = 0;
  for (let i = 0; i < bones.length; i++) {
    const v = (bones[i] as (THREE.Bone & { _v?: number }) | undefined)?._v;
    // (a skeleton with a bone that says nothing, or none in a place: as three does it)
    if (v === undefined || !boneMatrices) {
      this.stood = undefined;
      return skeletonUpdate.call(this);
    }
    if (v > last) last = v;
  }
  if (this.stood === last && this.into === boneMatrices) return;
  this.stood = last;
  this.into = boneMatrices as Float32Array;
  const to = this.into;
  for (let i = 0, k = 0; i < bones.length; i++, k += 16) {
    const a = bones[i].matrixWorld.elements, b = boneInverses[i].elements;
    const a0 = a[0], a1 = a[1], a2 = a[2], a4 = a[4], a5 = a[5], a6 = a[6], a8 = a[8], a9 = a[9], a10 = a[10];
    for (let c = 0; c < 16; c += 4) {
      const x = b[c], y = b[c + 1], z = b[c + 2], w = c === 12 ? 1 : 0;
      to[k + c] = a0 * x + a4 * y + a8 * z + a[12] * w;
      to[k + c + 1] = a1 * x + a5 * y + a9 * z + a[13] * w;
      to[k + c + 2] = a2 * x + a6 * y + a10 * z + a[14] * w;
      to[k + c + 3] = w;
    }
  }
  if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
};
/** how often a shape's lists of points have been given or taken away: three asks this count before a draw, not each list by its name (scripts/one-shader.ts) */
{
  const P = THREE.BufferGeometry.prototype as THREE.BufferGeometry & { _lists?: number }, { setAttribute, deleteAttribute } = P;
  P.setAttribute = function (this: typeof P, name, attribute) {
    this._lists = (this._lists ?? 0) + 1;
    return setAttribute.call(this, name, attribute) as typeof P;
  };
  P.deleteAttribute = function (this: typeof P, name) {
    this._lists = (this._lists ?? 0) + 1;
    return deleteAttribute.call(this, name) as typeof P;
  };
}
/** three gives a material that is seen through where its picture is (and the like) a shadow material of its own: those are left to it */
const shadowOfItsOwn = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial;
  return !!((s.clipShadows && s.clippingPlanes?.length) || (s.displacementMap && s.displacementScale !== 0) || (s.alphaMap && s.alphaTest > 0) || (s.map && s.alphaTest > 0) || s.alphaToCoverage);
};

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.08, 1800);
  readonly vmScene = new THREE.Scene();
  readonly vmCamera = new THREE.PerspectiveCamera(48, 1, 0.01, 20);
  /** what is on the graphics card of pictures, and what is taken off it (see CardKeep) */
  readonly keep: CardKeep;
  /** nothing is drawn with a shader still being made (see Shaders) */
  readonly shaders: Shaders;
  composer!: EffectComposer;
  ao!: N8AOPostPass;
  chroma!: ChromaticAberrationEffect;
  grade!: Film;
  bloom!: BloomEffect;
  quality: QualitySettings;
  private vmPass!: RenderPass;

  constructor(canvas: HTMLCanvasElement, quality: Partial<QualitySettings> = {}) {
    this.quality = { renderScale: 1, msaa: 4, ao: true, aoHalfRes: false, ...quality };
    // (Neither scene is ever moved. Each was made again every frame all the same, and a thing made again tells all it
    // holds to make their places in the world again: three thousand things a frame, still or not, a tenth of the
    // processor's time. Now only what moves makes its own again; whatever sets its own by hand says so as it does.)
    this.scene.matrixAutoUpdate = false;
    this.vmScene.matrixAutoUpdate = false;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    // (The first time a shader is drawn with, three asks the card what it had to say of it, three questions, and
    // each waits for everything the card has been told to do before it: a few milliseconds with the card at rest,
    // a third of a second measured with it busy. Asked while the game is being made, where a broken shader is
    // wanted known; not of somebody playing. `?shaderlog` asks anyway.)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV ? !new URLSearchParams(location.search).has('asplayed') : new URLSearchParams(location.search).has('shaderlog');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    // (pictures nothing has drawn with for a while, far behind, taken off the card: and sent ahead again on the way back)
    this.keep = new CardKeep(this.renderer, this.camera.position, (t) => {
      this.aheadKnown.delete(t);
      this.aheadGen++;
    });
    this.keep.sendAhead = (root) => this.send(root);
    this.shaders = new Shaders(this.renderer, [this.scene, this.vmScene], this.vmScene);
    // (see onceADraw)
    const render = this.renderer.render.bind(this.renderer);
    this.renderer.render = (scene, camera) => {
      draws++;
      render(scene, camera);
    };
    // Things of one shader program drawn together, and then by paint (2026-10-18). three sorts by paint alone, and
    // paints are numbered as they were made: the fifty or so programs in view were switched between at nearly every
    // change of paint, and a change of program sends the camera and every light again (a change of paint alone does
    // not). Front to back within a paint, as before. (A paint's program, as last drawn, looked up twice a second.)
    const props = this.renderer.properties;
    let gen = 0;
    setInterval(() => gen++, 500);
    const pid = (m: THREE.Material & { __pg?: number; __pid?: number }) => {
      if (m.__pg !== gen) {
        m.__pg = gen;
        m.__pid = (props.get(m) as { currentProgram?: { id: number } }).currentProgram?.id ?? 0;
      }
      return m.__pid!;
    };
    type Item = { groupOrder: number; renderOrder: number; material: THREE.Material & { id: number }; materialVariant?: number; z: number; id: number };
    this.renderer.setOpaqueSort(((a: Item, b: Item) =>
      a.groupOrder - b.groupOrder ||
      a.renderOrder - b.renderOrder ||
      (import.meta.env.DEV && (globalThis as { __paintSort?: boolean }).__paintSort ? 0 : pid(a.material) - pid(b.material)) ||
      a.material.id - b.material.id ||
      (a.materialVariant ?? 0) - (b.materialVariant ?? 0) ||
      a.z - b.z ||
      a.id - b.id) as never);
    this.vmCamera.layers.enableAll();
    this.buildComposer();
    this.resize();
    // a phone changes size on rotation, on entering full screen and when its address bar hides,
    // and not every browser reports all of those as a plain resize
    const onResize = () => this.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
    document.addEventListener('fullscreenchange', () => setTimeout(onResize, 250));
    window.visualViewport?.addEventListener('resize', onResize);
  }

  get maxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  private finish!: EffectPass;
  private up = new Upscale();

  private buildComposer() {
    const q = this.quality;
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: q.msaa,
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.ao = new N8AOPostPass(this.scene, this.camera, 1, 1);
    const c = this.ao.configuration;
    c.aoRadius = 1.6;
    c.distanceFalloff = 0.6;
    c.intensity = 2.4;
    c.aoSamples = 8;
    c.denoiseSamples = 4;
    c.denoiseRadius = 10;
    c.halfRes = q.aoHalfRes;
    // Left to itself this pass looks through the scene every frame for anything see-through, and finding one (a
    // pane of glass is enough) draws the whole scene twice more, to keep its shading off such things: measured
    // 2026-10-12 at 3 to 5 ms of a frame of 18 on the card (2560x1440), and a walk over all eleven thousand
    // things in the scene four times a frame besides. The picture with and without was the same to the eye: what
    // is see-through here is glass, and the shade of a corner behind a pane belongs there.
    // (Said to the pass itself as well: its setting only stops the looking when it CHANGES, and off is what it
    // starts at, so setting it off alone left the pass to turn it on again by itself.)
    (this.ao as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false;
    c.transparencyAware = false;
    c.gammaCorrection = false;
    c.color = new THREE.Color(0.02, 0.025, 0.03);
    this.ao.enabled = q.ao;
    this.composer.addPass(this.ao);

    // Viewmodel: drawn after AO so the gun never gets world AO halos; depth is
    // cleared so it never clips into walls.
    this.vmPass = new RenderPass(this.vmScene, this.vmCamera);
    this.vmPass.clearPass.enabled = true;
    this.vmPass.clearPass.setClearFlags(false, true, false);
    this.vmPass.ignoreBackground = true;
    this.composer.addPass(this.vmPass);

    this.bloom = new BloomEffect({
      intensity: 0.065,
      luminanceThreshold: 2.4,
      luminanceSmoothing: 0.4,
      mipmapBlur: true,
      radius: 0.72,
    });
    this.chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.3 });
    this.grade = new Film();
    this.finish = new EffectPass(this.camera, this.bloom, this.chroma, this.grade);
    this.composer.addPass(this.finish);
    this.composer.addPass(this.up);
  }

  /** a pass laid over the finished picture of the world, before the gun is drawn (the gas: src/world/gas-pass.ts) */
  overWorld(pass: Pass) {
    this.composer.addPass(pass, this.composer.passes.indexOf(this.vmPass));
    pass.setSize(this.composer.inputBuffer.width, this.composer.inputBuffer.height);
  }

  /** The player changed a graphics option (Esc menu). */
  applyQuality(q: Partial<QualitySettings>) {
    Object.assign(this.quality, q);
    this.composer.multisampling = this.quality.msaa;
    this.ao.enabled = this.quality.ao;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // the screen's own pixels times the share the player chose: never changed behind their back
    // (`renderScale` is the world's share of it: the canvas is always the screen's own size, and a world drawn smaller is
    // brought up to it, along its edges, by src/core/upscale.ts)
    const own = Math.min(window.devicePixelRatio, 2), pr = own * this.quality.renderScale;
    // The shading of corners is worked out at half the picture's size each way, and spread back over it by depth,
    // once the picture is a big one (2026-10-12). It looks, for each point, at eight places within a metre and a
    // half of it, and for whatever is near the eye those are spread over half the screen: at 5120x1440 it was 6 to
    // 10 ms of the graphics card's 20 to 30 a frame, and 49 of 69 in the hospital's long ward (fourteen frames a
    // second, for that alone). At half size it is 4. Laid over one another with the game held still, at that
    // screen's own size, the two pictures are 0.4 to 1.3 apart in 255 on average, and ninety-nine points in a
    // hundred within 3 to 14: what differs is the edges of grass. A small picture keeps it at its own size, where
    // it costs little and half of it is coarse.
    const half = this.quality.aoHalfRes || w * h * pr * pr > AO_WHOLE_UP_TO;
    if (this.ao.configuration.halfRes !== half) this.ao.configuration.halfRes = half;
    this.renderer.setPixelRatio(own);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    const less = this.quality.renderScale < 0.995;
    this.up.enabled = this.up.renderToScreen = less;
    this.finish.renderToScreen = !less;
    if (less) {
      const dw = Math.max(1, Math.round(w * pr)), dh = Math.max(1, Math.round(h * pr));
      this.composer.inputBuffer.setSize(dw, dh);
      this.composer.outputBuffer.setSize(dw, dh);
      for (const pass of this.composer.passes) pass.setSize(dw, dh);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
  }

  /**
   * Build a scene's shader programs ahead of time. Everything is drawn into the composer's
   * linear buffer rather than straight to the canvas, and three builds a different program
   * for each of the two. Warming up against the canvas builds a set that is never used and
   * leaves the real ones to be compiled, one freeze at a time, as things first come into view.
   */
  precompile(scene: THREE.Scene, camera: THREE.Camera) {
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    this.renderer.compile(scene, camera);
    this.renderer.setRenderTarget(prev);
  }

  /** shaders that are kept whatever becomes of the things first drawn with them (see `keep`) */
  private kept = new Set<Program>();
  /**
   * A thing that has just come is got ready to be drawn in the world, and this is over when it is. The thing is
   * put into the world after: its first frame then costs what any other does. Four things are done ahead that
   * were all done in the frame a thing was first drawn in:
   *   - its shaders are written, and made by the graphics card's own workers where it has them (a part of the
   *     thing at a time, each in a frame's spare time: a shader asked for is a millisecond or several of writing
   *     before the card has it);
   *   - each shader is looked over (see `lookOver`);
   *   - its pictures are put on the card, one to a frame's spare time (see `send`);
   *   - and each part is drawn once, off the picture (see `drawAhead`).
   * @param shown only what is shown now: for a thing made again whenever what is shown of it changes (another player's gun, made for what is fitted to it: every part it could take hangs on it, put away)
   * @param pictures its pictures put on the card and each part drawn ahead too; else its shaders alone (for what is only
   *   made ready for the day it is shown, and readied in full then)
   */
  async ready(obj: THREE.Object3D | THREE.Object3D[], shown = false, pictures = true) {
    const list = Array.isArray(obj) ? obj : [obj];
    const drawn: THREE.Object3D[] = [];
    for (const o of list) {
      o[shown ? 'traverseVisible' : 'traverse']((c) => {
        const d = c as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
        if (d.isMesh || d.isPoints || d.isLine || d.isSprite) drawn.push(c);
      });
    }
    const { programs, entries } = await this.write(drawn);
    // (as long as the card takes, within reason: given up at six seconds, a thing came into sight with its shaders
    // still being made and the frame waited on the card, 0.5 to 1.2 s near the gun racks, 2026-10-18)
    await made(programs, 60_000);
    if (!TRY.has('nolook')) await this.lookOver(programs);
    if (pictures) for (const o of list) await this.send(o, shown);
    if (pictures && !TRY.has('noahead')) await this.drawAhead(entries);
  }

  /**
   * The shaders of these parts written; and what there then is to draw ahead with them.
   */
  private async write(drawn: THREE.Object3D[]) {
    const programs = new Set<Program>(), entries: Ahead[] = [];
    // (the one part and nothing under it: each is come to in its turn)
    const only = (o: THREE.Object3D) => ({ traverse: (f: (x: THREE.Object3D) => void) => f(o), traverseVisible: (f: (x: THREE.Object3D) => void) => f(o) }) as unknown as THREE.Object3D;
    for (const o of drawn) {
      await breathe();
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.composer.inputBuffer);
      const ps = programsOf(this.renderer, this.lamps.alone(() => this.renderer.compile(only(o), this.camera, this.scene)) as unknown as Set<THREE.Material>);
      this.renderer.setRenderTarget(prev);
      const shape = shapeOf(o);
      const keys = ps.map((p) => `${p.id}|${shape}`);
      for (const p of ps) programs.add(p);
      if (keys.some((k) => !this.drawnWith.has(k))) entries.push({ o, keys });
    }
    // (The library throws a shader away when the last thing drawn with it is: the last of the infected of a kind
    // to be cleared off, somebody who left; and the next of them was a shader made in the frame again. Counted
    // as used once more than it is, it is kept.)
    for (const p of programs) {
      if (this.kept.has(p)) continue;
      this.kept.add(p);
      p.usedTimes++;
    }
    return { programs, entries };
  }

  /** what has been drawn with already: a shader, and the kind of shape it was drawn with (see `drawAhead`) */
  private drawnWith = new Set<string>();
  private aheadQueue: (Ahead & { job: { left: number; done: () => void } })[] = [];
  private aheadTarget: THREE.WebGLRenderTarget | null = null;
  private drawingAhead = false;

  /**
   * Each of these is drawn once, off the picture, in the spare of a frame: one to a frame.
   *
   * The first time anything is DRAWN with a shader, the card's driver has work of its own to do for it, however
   * little is drawn: the shader is made over for the kind of shape it is given and the kind of picture it is
   * drawn into, and nothing is shown until that is done. It cannot be asked for ahead except by drawing. Measured
   * 2026-10-12, with every shader already written, made and looked over: the first frame the lamps' lights were in
   * the world (the player's own gun lamp switched on, by day) was 640 to 700 ms, none of it the game's; with the
   * world drawn once off the picture before, under that lighting, into four pixels, it was 15 to 17, a frame like
   * any other. So: four pixels of the same kind as the game's own picture, and each new thing drawn into them
   * once before it is ever shown.
   *
   * It is drawn from inside the game's own drawing of the world, when that is done (`scene.onAfterRender`): the
   * library then keeps what it knows of the lights for this drawing apart from what it knows for the game's.
   */
  private drawAhead(entries: Ahead[]): Promise<void> {
    const fresh = entries.filter((e) => e.keys.some((k) => !this.drawnWith.has(k)));
    // (nothing is drawn while the page is hidden: what is asked for then is drawn in its first frames, as it was)
    if (!fresh.length || (typeof document !== 'undefined' && document.hidden)) return Promise.resolve();
    this.scene.onAfterRender = this.aheadSlice;
    return new Promise<void>((done) => {
      const job = { left: fresh.length, done };
      for (const e of fresh) this.aheadQueue.push({ ...e, job });
      // (before the game's first frame there is none to wait for: drawn in its first ones)
      if (!this.shaders.frames) return done();
      // (and never waited on for long, if frames are not coming: it is drawn when they do)
      setTimeout(done, 5000);
    });
  }

  private aheadSlice = () => {
    if (this.drawingAhead || !this.aheadQueue.length) return;
    // (in the game's own frame, and not in some other drawing of the world)
    if (this.renderer.getRenderTarget() !== this.composer.inputBuffer) return;
    const from = this.aheadQueue;
    for (let skipped = 0; skipped < 400; skipped++) {
      const e = from.shift();
      if (!e) return;
      const fresh = e.keys.some((k) => !this.drawnWith.has(k));
      if (fresh) {
        this.drawingAhead = true;
        let drawn = true;
        try {
          // (never drawn with a shader still being made, however long it waits: drawn so after AHEAD_TRIES, the frame
          // waited on the card for it)
          drawn = this.drawOnce([e.o], true);
          if (import.meta.env.DEV && !drawn && e.tries === AHEAD_TRIES) console.warn('ahead: still waiting for a shader after', AHEAD_TRIES, 'tries');
        } finally {
          this.drawingAhead = false;
        }
        // (a shader it is drawn with is still being made: it waits its turn again, and the frame does not wait on it)
        if (!drawn) {
          e.tries = (e.tries ?? 0) + 1;
          from.push(e);
          return;
        }
        for (const k of e.keys) this.drawnWith.add(k);
      }
      if (--e.job.left === 0) e.job.done();
      if (fresh) return;
    }
  };

  /**
   * These, drawn once into four pixels that are never shown.
   * @param ifMade only if every shader it would be drawn with is made, as it would be drawn (they are asked for if
   *   not): false if one is not, and nothing drawn. One not made was made there and then, the frame waiting the
   *   whole of it: a second, flying past a shotgun lying in the grass (2026-10-15).
   */
  private drawOnce(list: THREE.Object3D[], ifMade = false): boolean {
    const R = this.renderer, scene = this.scene, cam = this.camera, inBuf = this.composer.inputBuffer;
    const target = (this.aheadTarget ??= new THREE.WebGLRenderTarget(4, 4, {
      samples: inBuf.samples,
      type: inBuf.texture.type,
      format: inBuf.texture.format as THREE.PixelFormat,
      colorSpace: inBuf.texture.colorSpace as THREE.ColorSpace,
      depthBuffer: true,
    }));
    const undo: (() => void)[] = [];
    const lights: THREE.Object3D[] = [];
    for (const o of list) {
      // shown, with all it hangs from; in the world, if it is not yet; on the one layer that is drawn; and not asked whether it is in sight
      let top: THREE.Object3D = o;
      for (let t: THREE.Object3D | null = o; t; t = t.parent) {
        if (!t.visible) {
          const hidden = t;
          hidden.visible = true;
          undo.push(() => (hidden.visible = false));
        }
        top = t;
      }
      if (top !== scene) {
        const loose = top;
        scene.add(loose);
        loose.updateMatrixWorld(true);
        undo.push(() => scene.remove(loose));
      }
      const mask = o.layers.mask, culled = o.frustumCulled;
      o.layers.enable(AHEAD_LAYER);
      o.frustumCulled = false;
      undo.push(() => {
        o.layers.mask = mask;
        o.frustumCulled = culled;
      });
      const many = o as THREE.InstancedMesh;
      if (many.isInstancedMesh && many.count === 0) {
        many.count = 1;
        undo.push(() => (many.count = 0));
      }
    }
    // (every light there is counts for this drawing as it does for the game's: a shader is written for how many there are)
    scene.traverse((o) => {
      if (!(o as THREE.Light).isLight || o.layers.isEnabled(AHEAD_LAYER)) return;
      o.layers.enable(AHEAD_LAYER);
      lights.push(o);
    });
    const prev = R.getRenderTarget(), layers = cam.layers.mask, auto = scene.matrixWorldAutoUpdate;
    const shadows = [R.shadowMap.autoUpdate, R.shadowMap.needsUpdate];
    cam.layers.set(AHEAD_LAYER);
    // (Where everything is has just been worked out, for the frame this is in. And the sun's shadow maps are
    // left as they are. Drawing the thing into them as well was tried, for the shaders shadows are drawn with:
    // the three maps cleared and drawn whole again the frame after, every frame something was drawn ahead, and
    // the frame the lamps are first lit in no shorter for it.)
    scene.matrixWorldAutoUpdate = false;
    R.shadowMap.autoUpdate = false;
    R.shadowMap.needsUpdate = false;
    try {
      R.setRenderTarget(target);
      if (ifMade) {
        const root = { traverse: (f: (x: THREE.Object3D) => void) => list.forEach((o) => o.traverse(f)), traverseVisible: (f: (x: THREE.Object3D) => void) => list.forEach((o) => o.traverseVisible(f)) } as unknown as THREE.Object3D;
        if (programsOf(R, R.compile(root, cam, scene) as unknown as Set<THREE.Material>).some((p) => !p.isReady())) return false;
      }
      R.render(scene, cam);
    } finally {
      R.setRenderTarget(prev);
      cam.layers.mask = layers;
      scene.matrixWorldAutoUpdate = auto;
      R.shadowMap.autoUpdate = shadows[0];
      R.shadowMap.needsUpdate = shadows[1];
      for (const l of lights) l.layers.disable(AHEAD_LAYER);
      for (let i = undo.length - 1; i >= 0; i--) undo[i]();
    }
    return true;
  }

  private lamps = new Lamps(this.scene);
  /** the kinds of thing gone through already: gone through again for what has come since, only that is asked for */
  private askedFor = new Set<string>();
  /** what the camera sees and fifteen degrees more to every side */
  private wideView() {
    const c = this.camera, wide = new THREE.PerspectiveCamera(Math.min(c.fov + 30, 120), c.aspect * 1.2, c.near, c.far);
    c.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(wide.projectionMatrix, c.matrixWorldInverse));
  }

  /**
   * The world's shaders asked for a part of the scene at a time, a frame's spare time apart (with `extra`, things
   * not in it). All in one, it was two to four seconds of a page that answered nothing.
   * @param fine one of each kind of thing at a time, not a whole branch of the scene: behind the menu, where a
   *   branch was a quarter to three quarters of a second of a menu that stood still
   * @param hold no more than this many asked for and not yet made at once
   * @param seen of what is shown and in front of the camera alone (with a good deal to each side of it), for the menu's
   *   first picture: of 156 shaders made before the menu 73 were for nothing it shows, the Works, the bridge, the caves
   *   and the west among them, and the card's workers make a dozen at a time (2026-12-27)
   */
  async compileSoftly(extra: THREE.Object3D[] = [], fine = false, hold: number | (() => number) = 12, seen = false) {
    const tops = [...this.scene.children, ...extra];
    const only = (o: THREE.Object3D) => ({ traverse: (f: (x: THREE.Object3D) => void) => f(o), traverseVisible: (f: (x: THREE.Object3D) => void) => f(o) }) as unknown as THREE.Object3D;
    let parts = tops;
    const asked = new Set<Program>();
    if (fine) {
      // (one of each: what a shader is written for is the paint, the sort of thing, its shape, and whether shadows fall on it)
      const one = new Map<string, THREE.Object3D>();
      const view = seen ? this.wideView() : null, lamps = this.lamps.said;
      for (const top of tops) {
        if (view) top.updateWorldMatrix(false, true);
        top[view ? 'traverseVisible' : 'traverse']((o) => {
          const kind = kindOf(o), key = kind && `${lamps}|${kind}`;
          if (key && !one.has(key) && !this.askedFor.has(key) && (!view || (o.layers.test(this.camera.layers) && (!o.frustumCulled || view.intersectsObject(o))))) one.set(key, o);
        });
      }
      for (const key of one.keys()) this.askedFor.add(key);
      parts = [...one.values()].map(only);
    }
    for (const o of parts) {
      await breathe();
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.composer.inputBuffer);
      try {
        const ms = this.lamps.alone(() => this.renderer.compile(o, this.camera, this.scene)) as unknown as Set<THREE.Material>;
        if (fine) for (const p of programsOf(this.renderer, ms)) if (!p.used) asked.add(p);
      } finally {
        this.renderer.setRenderTarget(prev);
      }
      // (behind the menu, no more are asked for at once than the card's workers have in hand: what comes into sight
      // meanwhile has not all of them to wait for, nor has a frame. The next is asked for as soon as one is made: waited
      // for by the dozen, the workers stood idle for a quarter of a second after each lot, 2026-12-28)
      for (const t0 = performance.now(); asked.size >= (typeof hold === 'number' ? hold : hold()) && performance.now() - t0 < 30_000; ) {
        for (const p of asked) if (p.isReady()) asked.delete(p);
        if (asked.size >= (typeof hold === 'number' ? hold : hold())) await new Promise((r) => setTimeout(r, 12));
      }
    }
  }

  /**
   * The shaders of the passes laid over the picture, asked for before the world's hundreds are. A pass is drawn with
   * when it is wanted, made or not: with the gas over the Chemical Works in the menu's view its one shader, asked for
   * last, held the page 2 s while the card's workers made all those before it (2026-12-27).
   */
  askPasses() {
    const prev = this.renderer.getRenderTarget();
    for (const pass of this.composer.passes) {
      const own = pass as unknown as { scene?: THREE.Scene; camera?: THREE.Camera };
      if (!own.scene?.children.length || own.scene === this.scene || !own.camera) continue;
      this.renderer.setRenderTarget(pass.renderToScreen ? null : this.composer.inputBuffer);
      this.renderer.compile(own.scene, own.camera);
    }
    // (and the small passes the bloom is made in, which are inside its effect and in none of the lists)
    const { luminancePass: light, mipmapBlurPass: blur } = this.bloom as unknown as Record<string, { scene: THREE.Scene; camera: THREE.Camera; fullscreenMaterial: THREE.Material; downsamplingMaterial: THREE.Material; upsamplingMaterial: THREE.Material } | undefined>;
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    if (light?.scene) this.renderer.compile(light.scene, light.camera);
    if (blur?.scene)
      for (const m of [blur.upsamplingMaterial, blur.downsamplingMaterial]) {
        blur.fullscreenMaterial = m;
        this.renderer.compile(blur.scene, blur.camera);
      }
    this.renderer.setRenderTarget(prev);
  }

  /**
   * Every shader asked for so far made, waited for without holding the page (the card's own workers make them where
   * it has them), and how many are made said as it goes. A shader drawn with before it is made is waited for there
   * and then with nothing else let happen: the world drawn ahead at the start was 21 seconds of a page that answered
   * nothing, most of it 264 shaders still being made (the owner, 2026-10-14: "sometimes makes chrome say page is
   * unresponsive").
   */
  async settle(said?: (done: number, all: number) => void, most = 90_000) {
    const ps = [...((this.renderer.info.programs ?? []) as unknown as Program[])];
    const t0 = performance.now();
    let was = -1, done = 0;
    for (;;) {
      // (Asked of the first still being made and no further: they are made much in the order they were asked for. Every
      // one asked about ten times a second, the page stood in the asking: 9.8 s of the 12.6 this took, 2026-12-27.)
      while (done < ps.length && ps[done].isReady()) done++;
      if (done !== was) said?.((was = done), ps.length);
      if (done === ps.length || performance.now() - t0 > most) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /**
   * The world as it stands drawn once off the picture (see `drawAhead` for why), behind the menu. Each shader is
   * looked over first, and the world is drawn so many parts at a time, a frame's spare time apart. (In one, it was
   * one and a half seconds of a page that answered nothing.)
   */
  async drawWorldAhead(per = WORLD_AHEAD, parts = this.worldParts()) {
    // (one of each kind of thing, and none whose shaders the frames have drawn with already: the whole world of them,
    // a few to a frame, was half a minute of a menu at a third of its frames, 2026-12-27)
    const kinds = new Set<string>();
    parts = parts.filter((o) => {
      const k = kindOf(o), m = (o as THREE.Mesh).material;
      if (!k || kinds.has(k)) return false;
      kinds.add(k);
      const ps = programsOf(this.renderer, Array.isArray(m) ? m : [m]);
      return !ps.length || ps.some((p) => !p.used);
    });
    await this.lookOver([...((this.renderer.info.programs ?? []) as unknown as Program[])]);
    // (drawn so many at a time, each where it stands: at the start no frame has yet worked out where that is)
    this.scene.updateMatrixWorld();
    for (let i = 0; i < parts.length; i += per) {
      await breathe();
      // (what has left the world since it was counted is not put back into it to be drawn)
      const some = parts.slice(i, i + per).filter((o) => {
        for (let t: THREE.Object3D | null = o; t; t = t.parent) if (t === this.scene) return t.visible;
        return false;
      });
      this.drawingAhead = true;
      try {
        this.drawOnce(some);
      } finally {
        this.drawingAhead = false;
      }
    }
    // (and what was drawn with is known for drawn with: nothing of the world as it stood is drawn ahead again)
    const seen = new Set<THREE.Material>();
    for (const o of parts) {
      const m = (o as THREE.Mesh).material;
      if (!m) continue;
      const shape = shapeOf(o);
      for (const x of Array.isArray(m) ? m : [m]) {
        if (seen.has(x)) continue;
        seen.add(x);
        const ps = (this.renderer.properties.get(x) as { programs?: Map<string, Program> }).programs;
        for (const p of ps?.values() ?? []) this.drawnWith.add(`${p.id}|${shape}`);
      }
    }
  }

  /** every part of the world drawn as it stands (not what has nothing in it yet: see drawOnce) */
  private worldParts() {
    const parts: THREE.Object3D[] = [];
    this.scene.traverseVisible((o) => {
      const d = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
      if ((d.isMesh || d.isPoints || d.isLine || d.isSprite) && !((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).count === 0)) parts.push(o);
    });
    return parts;
  }

  private looked = new WeakSet<Program>();
  /**
   * A shader that is made is looked over before anything is drawn with it. The first time the library draws with
   * one it asks the card for the name and the place of every setting in it, a trip to the card and back for each:
   * hundreds, for a shader written for the sun's three shadow maps and eight lamps, three to six milliseconds of
   * it a shader. Left to the frame, the first frame the lamps were lit in had that to do for every shader in
   * sight, none of which had been drawn with before: 620 to 670 ms measured, with nothing being made. One shader
   * to a frame's spare time, here.
   */
  private async lookOver(programs: Iterable<Program>) {
    for (const p of programs) {
      if (this.looked.has(p) || !p.isReady()) continue;
      await breathe();
      this.looked.add(p);
      p.getUniforms();
      p.getAttributes();
    }
  }

  /** Every shader there is, looked over (see `lookOver`): asked for when the game has loaded, for all that were written while it did. */
  async lookOverAll() {
    const all = this.renderer.info.programs as unknown as Program[] | null;
    if (!all) return;
    await made([...all]);
    await this.lookOver([...all]);
  }

  /**
   * A thing's pictures are put on the graphics card before it is first drawn, one to a frame's spare time. Left to
   * the frame it is first drawn in, a thing with seven pictures was seven of them sent in that one frame.
   */
  async send(obj: THREE.Object3D, shown = false) {
    const pictures = new Set<THREE.Texture>();
    obj[shown ? 'traverseVisible' : 'traverse']((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mat of m ? (Array.isArray(m) ? m : [m]) : []) {
        for (const v of Object.values(mat)) {
          const t = v as THREE.Texture | null;
          if (t && t.isTexture && !t.isRenderTargetTexture && t.image) pictures.add(t);
        }
      }
    });
    // (Not in strips, as the sharp pictures go: tried 2026-10-16, a thing waited for its strips before it was drawn
    // ahead, the loot's six seconds ran out first, and each new thing of loot was half a second in its first frame.)
    for (const t of pictures) {
      await breathe();
      this.renderer.initTexture(t);
    }
  }

  render(dt: number) {
    if (!this.tendHeld) this.tend();
    this.keep.tick();
    this.renderer.info.reset();
    this.shaders.frame();
    this.composer.render(dt);
  }

  /** whether what is in sight is all there: every shader it wants made and drawn with, and no picture of what is near still to go on the card */
  get seen() {
    return this.shaders.waiting === 0 && !this.sendingAhead && !this.ahead.length;
  }

  /** (for checking things: the look over the scene that `tend` does, held) */
  tendHeld = false;
  /** where in each scene's groups the look has got to */
  private tendAt = [0, 0];
  /**
   * What has come into the world since is looked at, a little every frame: the scenes' groups in turn, the whole of
   * each in about a second. (All at once every second, it was two to six milliseconds of the one frame online,
   * with every body's bones to go through.) Each thing: drawn in one go if it is seen through from both sides (see
   * src/core/one-draw.ts), and given its shadow material (SHADOW_OWN).
   */
  private tend() {
    [this.scene, this.vmScene].forEach((scene, s) => {
      const kids = scene.children, n = kids.length;
      if (!n) return;
      const per = Math.ceil(n / 60);
      for (let k = 0; k < per; k++) {
        const o = kids[(this.tendAt[s] + k) % n];
        oneDraw(o);
        this.keep.look(o);
        if (scene === this.scene) {
          this.sortShadows(o);
          this.lookAhead(o);
        }
      }
      // (the whole of the world looked over once more: what of the pictures on the card it holds is known, see CardKeep)
      if (scene === this.scene && this.tendAt[s] + per >= n) this.keep.passed();
      this.tendAt[s] = (this.tendAt[s] + per) % n;
    });
  }

  /** pictures waiting to be put on the card ahead of their first drawing, and how far off their thing was when found */
  private ahead: [THREE.Texture, number][] = [];
  private aheadKnown = new WeakSet<THREE.Texture>();
  /** paints all of whose pictures are on the card or on their way, as of which taking off (see CardKeep): looked at again after the next */
  private aheadDone = new WeakMap<THREE.Material, number>();
  private aheadGen = 0;
  private sendingAhead = false;
  /**
   * The pictures of what is within AHEAD_M of the eye and has not been drawn yet are put on the card ahead, nearest
   * first, one to a frame's spare time. Left to the frame a thing is first drawn in, the first frame in a town was
   * every kind of thing in it there at once: walking into Pokrov, 51 pictures and 118 MB in one frame of 131 ms; the
   * shelves, crates, barriers and machines of a town's buildings are one set each for every copy on the map, drawn
   * from the first time any copy is in view (found coming into towns in the game, 2026-10-20). A picture is 2 to 3 ms.
   */
  private lookAhead(root: THREE.Object3D) {
    // (development: every picture left to the frame its thing is first drawn in, as it was)
    if (import.meta.env.DEV && (globalThis as { __noAhead?: boolean }).__noAhead) return;
    const eye = this.camera.position, peek = this.keep.peek, gen = this.aheadGen;
    let found = false;
    walkShown(root, (o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let waiting: THREE.Texture[] | null = null;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (this.aheadDone.get(mat) === gen) continue;
        let left = false;
        for (const v of Object.values(mat)) {
          const t = v as THREE.Texture | null;
          if (!t || !t.isTexture || t.isRenderTargetTexture || this.aheadKnown.has(t)) continue;
          // (a picture still coming, or one not yet sent: the paint is looked at again)
          left = true;
          if (!t.image) continue;
          if (peek(t).__webglTexture === undefined) (waiting ??= []).push(t);
          else this.aheadKnown.add(t);
        }
        // (every picture of it on the card or on its way: not looked at again, unless pictures are taken off)
        if (!left) this.aheadDone.set(mat, gen);
      }
      if (!waiting) return;
      const d = nearestOf(m, eye);
      if (d > AHEAD_M) return;
      for (const t of waiting) {
        this.aheadKnown.add(t);
        this.ahead.push([t, d]);
      }
      found = true;
    });
    if (found && !this.sendingAhead) void this.sendAhead();
  }

  private async sendAhead() {
    this.sendingAhead = true;
    try {
      while (this.ahead.length) {
        await breathe();
        let best = 0;
        for (let i = 1; i < this.ahead.length; i++) if (this.ahead[i][1] < this.ahead[best][1]) best = i;
        const [t] = this.ahead.splice(best, 1)[0];
        if (this.keep.peek(t).__webglTexture === undefined) this.renderer.initTexture(t);
      }
    } finally {
      this.sendingAhead = false;
    }
  }

  private sortShadows(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.castShadow) return;
      const had = m.customDepthMaterial;
      // (a shadow material the game gave a thing for itself is its own)
      if (had !== undefined && had !== SHADOW_OWN.many && had !== SHADOW_OWN.boned && had !== SHADOW_OWN.batch) return;
      const own = (m as THREE.InstancedMesh).isInstancedMesh ? SHADOW_OWN.many : (m as THREE.SkinnedMesh).isSkinnedMesh ? SHADOW_OWN.boned : (m as unknown as { isBatchedMesh?: boolean }).isBatchedMesh ? SHADOW_OWN.batch : undefined;
      m.customDepthMaterial = own && !Array.isArray(m.material) && !shadowOfItsOwn(m.material) ? own : undefined;
    });
  }
}
