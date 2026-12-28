// WHAT IS BUILT, BY ITSELF (2026-12-27): the real light, ground, houses, roads, bridges and yard props of the map, and
// nothing else (no forest, loot, people or game), so that a change to a wall's paint is seen in half a minute and not two.
//   /tools/walls.html?views=small,brick&w=1600&h=900[&hour=0.36]      window.walls(name) stands the eye at a view and draws it
// `&only=<id>[,<id>]`: those buildings alone, on a patch of plain ground and with the props about them: no land, roads or
// towns made, so that on the processor (PLAY_GL=swiftshader, the card left to whoever is playing) it is up in a quarter
// of the time. `eye@x_y_z_yaw_pitch_fov` in views: where a pin was made (scripts/pins.mjs).
// The eyes are in a building's own frame (its front +z): WALL_VIEWS; `in.<id>[.<room>]` stands inside any building by itself. Taken by assets-src/_wf/me/play.mjs with
// progress/up/walls-shot.js (progress/up/walls-soft.sh), in the card's queue: fifteen views in a minute.
import * as THREE from 'three';
import { assets } from '../core/assets';
import { physics } from '../core/physics';
import { Renderer } from '../core/renderer';
import { extractParts, groundParts, joinByPaint } from '../core/gltf-utils';
import { Atmosphere } from '../world/atmosphere';
import { Buildings, CONTAINER, containerShell, paintBlue } from '../world/buildings';
import { hungThings } from '../world/house/hung';
import { lightHouses } from '../world/room-light';
import { foliagePatch } from '../world/foliage';
import { loadWorld } from '../world/load-world';
import { buildRoad } from '../world/road';
import { Terrain } from '../world/terrain';
import { Towns } from '../world/towns';
import { setLand, wearUniforms } from '../world/wear-data';
import { buildWells } from '../world/wells';
import { buildWorks } from '../world/works';
import { buildKamenka } from '../world/kamenka/town';
import { buildPublicRooms } from '../world/public-rooms';
import { buildCity } from '../world/priozerny/city';
import { LAID, SEAT, footFor, groundLine, rest, seat, seatKind, type Foot } from '../world/seat';
import { heightAt, WORLD_NX, WORLD_NZ, type Instance, type World } from '../world/worldgen';
import { insideOf, seatAt, wallView } from './walls-views';
import { RudnikWorks } from '../world/rudnik';
import { ruinsPlan } from '../sim/ruins';
import { Ruins } from '../world/ruins';
import { dressBeds } from '../world/beds';

const q = new URLSearchParams(location.search), W = +(q.get('w') ?? 1600), H = +(q.get('h') ?? 900);

/** the ground round a few houses and no more: its true heights, in one plain colour, and what the walls' foot is told of it */
function patch(world: World, scene: THREE.Scene) {
  const sand = world.buildings[0].x < -2400, c = sand ? [186, 152, 112, 10] : [98, 86, 62, 168], G = new THREE.PlaneGeometry(120, 120, 120, 120).rotateX(-Math.PI / 2);
  const land = new THREE.DataTexture(new Uint8Array(c), 1, 1), high = new THREE.DataTexture(Float32Array.from(world.heights), WORLD_NX, WORLD_NZ, THREE.RedFormat, THREE.FloatType);
  land.colorSpace = THREE.SRGBColorSpace;
  high.magFilter = high.minFilter = THREE.LinearFilter;
  land.needsUpdate = high.needsUpdate = true;
  wearUniforms.tWearLand.value = land;
  wearUniforms.tWearGround.value = high;
  for (const b of world.buildings) {
    const g = G.clone(), P = g.getAttribute('position');
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + b.x, heightAt(world.heights, P.getX(i) + b.x, P.getZ(i) + b.z), P.getZ(i) + b.z);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${c.slice(0, 3)})`).multiplyScalar(0.5), roughness: 1 }));
    m.receiveShadow = true;
    scene.add(m);
  }
}

async function main() {
  const canvas = document.createElement('canvas');
  canvas.id = 'game';
  document.body.style.margin = '0';
  document.body.append(canvas);
  canvas.style.cssText = `width:${W}px;height:${H}px;display:block`;
  const worldReady = loadWorld(), r = new Renderer(canvas);
  assets.maxAnisotropy = Math.min(16, r.maxAnisotropy);
  assets.usePacked(r.renderer);
  await Promise.all([physics.init(), assets.init()]);
  const world = await worldReady, atmo = new Atmosphere(r.renderer, r.scene, r.camera), only = q.get('only')?.split(',');
  await atmo.init();
  if (only) {
    world.buildings = world.buildings.filter((b) => only.includes(b.id));
    if (!world.buildings.length) throw new Error(`no building ${only}`);
    world.towns = world.kalat = undefined;
    world.props = world.props.filter((p) => world.buildings.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 45));
  }
  const terrain = only ? null : new Terrain(world, atmo);
  await terrain?.build(r.scene);
  if (terrain?.ground) setLand(terrain.heightTex, terrain.ground.top);
  if (only) patch(world, r.scene);
  const buildings = new Buildings(world, atmo);
  buildings.multiDraw = r.renderer.extensions.has('WEBGL_multi_draw');
  buildings.plan();
  terrain?.openWells(world.basements ?? []);
  buildings.build(r.scene);
  lightHouses(buildings.lit);
  if (!only) buildRoad(world, atmo, r.scene), buildWorks(world, atmo, r.scene, buildings), buildKamenka(world, atmo, r.scene, buildings), buildCity(world, atmo, r.scene, buildings);
  // (what the mine's houses worked with is drawn by the town: its land is not wanted, only its heights)
  if (only?.some((id) => id.startsWith('rudnik'))) new RudnikWorks(world, { heightTex: wearUniforms.tWearGround.value } as unknown as Terrain, atmo, r.scene as unknown as THREE.Group);
  buildPublicRooms(world, atmo, r.scene, buildings);
  void buildWells;
  const towns = world.towns?.length ? new Towns(atmo, r.scene, world.towns, buildings, async () => {}, world.buildings) : null;
  await towns?.build();
  const ruins = world.kalat ? new Ruins(atmo, r.scene, ruinsPlan(world.kalat), async () => {}, (x, z) => heightAt(world.heights, x, z)) : null;
  // the props in reach of the eye, each kind from its own model at its nearest detail
  const stood = new THREE.Group(), beds = dressBeds(world, world.props), seen = [...beds.props.filter((p) => !beds.bare.has(p)), ...hungThings];
  r.scene.add(stood);
  const paints = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>(), feet = new Map<string, Foot>();
  const props = async (x: number, z: number, reach: number) => {
    stood.clear();
    const kinds = new Map<string, Instance[]>();
    for (const p of seen) if (Math.hypot(p.x - x, p.z - z) < reach) kinds.set(p.kind, [...(kinds.get(p.kind) ?? []), p]);
    for (const [kind, list] of kinds) {
      const id = kind.split(/[@#]/)[0];
      try {
        if (!paints.has(kind)) {
          const model = await assets.model(id), child = kind.includes('#') ? model.children[+kind.split('#')[1] % model.children.length].name : null;
          const parts = extractParts(model, child === null ? (id === CONTAINER.id ? containerShell : undefined) : (n) => n === child);
          if (kind === CONTAINER.blue) for (const p of parts) paintBlue(p.geometry);
          groundParts(parts, LAID[id]);
          // (seated in the ground as the game seats it: see Vegetation)
          const how = seatKind(id);
          feet.set(kind, footFor(id, parts.flatMap((p) => Array.from(p.geometry.getAttribute('position').array)), 0));
          paints.set(kind, joinByPaint(parts).map((p) => {
            const m = (p.material as THREE.MeshStandardMaterial).clone();
            atmo.register(m, foliagePatch(how ? { snow: 'solid', foot: [groundLine(feet.get(kind)!, SEAT[how]), SEAT[how].drift] } : { wear: id }).patch, how ? 'rock' : 'prop');
            return { geometry: p.geometry, material: m };
          }));
        }
        const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
        for (const p of paints.get(kind)!) {
          const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
          list.forEach((it, i) => {
            const foot = feet.get(kind)!, how = seatKind(id), ground = (x: number, z: number) => heightAt(only ? world.heights : world.surface, x, z);
            const lean = (how ? seat(ground, it, foot, SEAT[how]) : undefined) ?? it.lean ?? rest(ground, (x, z) => heightAt(world.heights, x, z), it, foot);
            Q.setFromEuler(new THREE.Euler(lean?.[0] ?? 0, it.rot, lean?.[1] ?? 0, 'YXZ'));
            im.setMatrixAt(i, M.compose(new THREE.Vector3(it.x, lean?.[2] ?? it.y, it.z), Q, new THREE.Vector3().setScalar(it.scale)));
          });
          im.castShadow = im.receiveShadow = true;
          im.frustumCulled = false;
          stood.add(im);
        }
      } catch (e) {
        console.log('no prop', kind, String(e));
      }
    }
  };
  r.scene.traverse((o) => o.updateMatrix());
  const hour = +(q.get('light') ?? 1), low = +(q.get('low') ?? 0);
  (window as unknown as { walls: unknown }).walls = async (name: string) => {
    const v = name.startsWith('in.') ? insideOf(world, name) : seatAt(world, wallView(world, name)), cam = r.camera, t0 = performance.now();
    cam.position.set(v.x, v.y ?? heightAt(world.heights, v.x, v.z) + 1.7, v.z);
    cam.lookAt(v.lx, v.ly, v.lz);
    // (a building with its lid off: what is over the cut is not drawn)
    r.renderer.clippingPlanes = v.cut === undefined ? [] : [new THREE.Plane(new THREE.Vector3(0, -1, 0), v.cut)];
    cam.fov = v.fov ?? 75;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    await props(v.x, v.z, 60);
    stood.updateMatrixWorld(true);
    // (a few frames: the pictures come, the shadows settle, the towns' near copies are made)
    for (let i = 0; i < 6; i++) {
      atmo.setHour(hour, low);
      buildings.update(1 / 60, cam.position);
      towns?.update(cam.position);
      ruins?.update(cam.position);
      atmo.update();
      terrain?.update(cam);
      if (i === 5) (r.renderer.info.autoReset = false), r.renderer.info.reset();
      r.render(1 / 60);
      await new Promise((k) => setTimeout(k, i < 3 ? 250 : 20));
    }
    // (what the last frame asked of the card, its shadows and all)
    const { calls, triangles } = r.renderer.info.render;
    r.renderer.info.autoReset = true;
    return `${name} ${Math.round(performance.now() - t0)} ms, ${r.renderer.info.programs?.length} programs, ${calls} draws, ${(triangles / 1e6).toFixed(2)} M triangles`;
  };
  // (rays meet nothing until the solids have been stepped once: insideOf feels its way by them)
  physics.world.step();
  (window as unknown as { wallsUp: boolean }).wallsUp = true;
  // (what play.mjs waits for, so that it runs this page as it runs the game: in the card's queue, no switches)
  Object.assign(window, { T: {}, __game: {} });
}
void main().catch((e) => ((window as unknown as { wallsUp: string }).wallsUp = `failed: ${e?.stack ?? e}`));
