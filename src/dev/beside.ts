// A model as it came beside what the game has made of it, row by row: the same view, the same light, the same size
// (2026-12-27; the owner: "some of our weapons have been modified from their out of th ebox state msising attachments
// etc"). Nothing in the built site asks for it. Its server is started with ASSETS_SRC=<...>/assets-src, which lets the
// page read the downloads themselves (vite.config.ts).
//
//   /tools/beside.html?rows=<address of a JSON file>&cell=640x360&cols=1
//   rows: [{ name, views?: ['side','q'], a: { src: 'models/ak74m/scene.gltf', rot?: [x,y,z], hide?: 'arm|hand', show?: 'gun' }, b: { id: 'ak' } | { src } | null }, ...]
//     src    a path under assets-src (or an address beginning with /), id a model of the manifest as the game ships it
//            (&hi=1: the copy kept for the hands), rot radians about x, then y, then z
//     gun    a weapon as the game builds it for somebody's hands, with `mods` (attachments' ids) fitted; c a third side
//     t      the moment of the source's own movement it is taken at, seconds (-1: as it was bound, no movement)
//     hide / show   nodes, meshes and materials whose names match are left out / are all that is drawn
// Each is drawn as long as the other (its longest side fills the cell) unless `same: 1` is on the row: then one scale for both.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assets } from '../core/assets';
import { Weapons } from '../game/weapons';
import { atmosphereOf } from './sandbox-body';

interface Side { src?: string; id?: string; gun?: string; mods?: string[]; rot?: number[]; hide?: string; show?: string; size?: number; say?: string; t?: number }
interface Row { name: string; views?: string[]; a: Side | null; b: Side | null; c?: Side | null; same?: number }
const q = new URLSearchParams(location.search), [cw, ch] = (q.get('cell') ?? '640x360').split('x').map(Number), BAR = 24;
const rows = (await (await fetch(q.get('rows')!)).json()) as Row[], root = q.get('root') ?? '';
const cols = Math.max(1, +(q.get('cols') ?? 1)), views = (r: Row) => r.views ?? (q.get('views') ?? 'side').split(',');
const sides = (r: Row) => (rows.some((x) => x.c) ? [r.a, r.b, r.c ?? null] : [r.a, r.b]), across = sides(rows[0]).length;
const each = Math.max(...rows.map((r) => views(r).length)), blockW = cw * across, blockH = (ch * each) + BAR;
const W = blockW * cols, H = blockH * Math.ceil(rows.length / cols);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(cw * 2, ch * 2, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
await assets.init();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9aa0a5);
const env = await assets.hdri(assets.manifest.hdri.env);
env.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(env).texture;
scene.environmentIntensity = 1;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(3, 6, 5);
scene.add(sun, new THREE.HemisphereLight(0xdfe8f2, 0x6b6656, 0.6));

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// (the old way of writing a material, as diffuse and gloss, which three no longer reads: its colour picture is enough here)
loader.register((parser) => ({
  name: 'KHR_materials_pbrSpecularGlossiness',
  extendMaterialParams: async (i: number, p: Record<string, unknown>) => {
    const e = parser.json.materials[i].extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!e) return;
    p.color = new THREE.Color(...((e.diffuseFactor ?? [1, 1, 1]).slice(0, 3) as [number, number, number]));
    p.metalness = 0.4;
    p.roughness = 1 - (e.glossinessFactor ?? 0.5) * 0.6;
    if (e.diffuseTexture) await parser.assignTexture(p, 'map', e.diffuseTexture, THREE.SRGBColorSpace);
  },
}) as never);

const said: unknown[] = [];
// (the guns as the game makes them: its own loader)
const weapons = rows.some((r) => sides(r).some((s) => s?.gun)) ? new Weapons(new THREE.Scene(), new THREE.PerspectiveCamera(), atmosphereOf(scene, sun), {} as never, { slots: {}, held: () => null } as never, {} as never) : null;
if (weapons) await weapons.needAll();
async function load(s: Side) {
  let o: THREE.Object3D;
  if (s.gun) o = weapons!.worldModel(s.gun, s.mods ?? [])!;
  else {
    const url = s.id ? '/' + (q.get('hi') === '1' ? ((assets.manifest.models[s.id] as { hi?: string }).hi ?? assets.manifest.models[s.id].url) : assets.manifest.models[s.id].url) : s.src!.startsWith('/') ? s.src! : root + s.src;
    const g = await loader.loadAsync(url);
    o = g.scene;
    if (g.animations.length && !s.id && (s.t ?? 0) >= 0) {
      const m = new THREE.AnimationMixer(o);
      m.clipAction(g.animations[0]).play();
      m.setTime(s.t || 0.001);
    }
  }
  const hide = s.hide && new RegExp(s.hide, 'i'), show = s.show && new RegExp(s.show, 'i');
  const names = (m: THREE.Object3D) => { let t = ''; for (let n: THREE.Object3D | null = m; n && n !== o; n = n.parent) t += n.name + ' '; return t + ([] as THREE.Material[]).concat((m as THREE.Mesh).material ?? []).map((x) => x.name).join(' '); };
  const parts: string[] = [];
  let tris = 0, tex = 0;
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    // (what the game has put away on a gun is not there)
    for (let n: THREE.Object3D | null = mesh; n; n = n.parent) if (!n.visible) return void (mesh.visible = false);
    const n = names(mesh);
    if ((hide && hide.test(n)) || (show && !show.test(n))) { mesh.visible = false; return; }
    parts.push(mesh.name);
    tris += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
    for (const x of ([] as THREE.Material[]).concat(mesh.material)) tex = Math.max(tex, ((x as THREE.MeshStandardMaterial).map?.image as { width?: number })?.width ?? 0);
  });
  const turn = new THREE.Group(), stand = new THREE.Group();
  if (s.rot) turn.rotation.set(s.rot[0], s.rot[1], s.rot[2], 'ZYX');
  turn.add(o);
  stand.add(turn);
  stand.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  o.traverse((m) => {
    const mesh = m as THREE.SkinnedMesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += p.count > 60000 ? 7 : 1) box.expandByPoint((mesh.isSkinnedMesh ? mesh.applyBoneTransform(i, v.fromBufferAttribute(p, i)) : v.fromBufferAttribute(p, i)).applyMatrix4(mesh.matrixWorld));
  });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  turn.position.sub(mid);
  return { stand, size, parts, tris: Math.round(tris), tex };
}
const sheet = document.createElement('canvas');
sheet.width = W; sheet.height = H;
const c = sheet.getContext('2d')!;
c.fillStyle = '#222'; c.fillRect(0, 0, W, H);
const DIR: Record<string, [number, number, number]> = { side: [0, 0, 1], other: [0, 0, -1], q: [0.55, 0.35, 0.8], q2: [-0.55, 0.35, 0.8], top: [0, 1, 0.001], front: [1, 0, 0], back: [-1, 0, 0] };
for (const [i, r] of rows.entries()) {
  const x0 = (i % cols) * blockW, y0 = Math.floor(i / cols) * blockH, info: Record<string, unknown> = { name: r.name };
  const got = await Promise.all(sides(r).map((s) => (s ? load(s).catch((e) => void (info.failed = String(e).slice(0, 200))) : undefined)));
  const biggest = Math.max(...got.map((g) => (g ? Math.max(g.size.x, g.size.y, g.size.z) : 0)));
  for (const [k, g] of got.entries()) {
    const s = sides(r)[k];
    if (g) {
      info['abc'[k]] = { size: g.size.toArray().map((v) => +v.toFixed(3)), tris: g.tris, tex: g.tex, parts: g.parts.length > 40 ? g.parts.length : g.parts.join(' ') };
      scene.add(g.stand);
      for (const [j, view] of views(r).entries()) {
        const d = new THREE.Vector3(...DIR[view]).normalize(), up = view === 'top' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
        const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100000, 100000);
        cam.position.copy(d).multiplyScalar(biggest); cam.up.copy(up); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        const X = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
        const span = (a: THREE.Vector3) => Math.abs(a.x) * g.size.x + Math.abs(a.y) * g.size.y + Math.abs(a.z) * g.size.z;
        const w = r.same ? biggest * 1.06 : Math.max(span(X), (span(Y) * cw) / ch) * 1.06, h = (w * ch) / cw;
        // (&close=x,y,s: only the s'th part of its width round a spot, x and y as shares of the picture from its middle)
        const [px, py, near] = (q.get('close') ?? '0,0,1').split(',').map(Number), hw = (w * near) / 2, hh = (h * near) / 2;
        Object.assign(cam, { left: px * w - hw, right: px * w + hw, top: py * h + hh, bottom: py * h - hh, near: -biggest * 4, far: biggest * 4 });
        cam.updateProjectionMatrix();
        renderer.render(scene, cam);
        c.drawImage(renderer.domElement, x0 + k * cw, y0 + BAR + j * ch, cw, ch);
      }
      scene.remove(g.stand);
    }
    c.fillStyle = k ? '#2c3a2c' : '#222'; c.fillRect(x0 + k * cw, y0, cw, BAR);
    c.fillStyle = '#fff'; c.font = '14px Arial';
    c.fillText(`${r.name}: ${s?.say ?? (k ? 'ours' : 'as it came')}${s && !g ? ' (could not be read)' : ''}  ${g ? `${Math.max(...g.size.toArray()).toFixed(2)} long, ${g.tris} tris, ${g.tex} px` : ''}`, x0 + k * cw + 6, y0 + 17);
  }
  said.push(info);
}
document.body.style.cssText = 'margin:0;background:#000';
document.body.appendChild(sheet);
Object.assign(window, { staged: true, stageInfo: said, sheet });
