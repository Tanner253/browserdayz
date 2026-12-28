// The yard's own page (tools/yard.html): the recycler at work and the traders' outposts, drawn by the game's own renderer,
// light, lamps and effects on a plot of sloping ground, with nothing else of the game up. It is there in seconds and steps
// the game's time by exact amounts, so a change is judged on the picture it was judged on before. Not in the built site.
//
//   Y.hour(1, 0)                       the hour: how much light (1 day, 0.03 night), how low the sun
//   Y.shredder(x, z, rot)              a recycler set down (Y.runs: whether they are switched on)
//   Y.step(n)                          n sixtieths of the game's time, nothing drawn
//   Y.eye([x, y, z], [x, y, z], fov)   where it is seen from, and what is looked at
//   Y.cell('what it shows')            this moment drawn into the next cell of the sheet
//   await Y.save('name', columns)      the cells so far as one picture

import { sayLamps } from '../core/lamplight';
import * as THREE from 'three';
import { Renderer } from '../core/renderer';
import { assets } from '../core/assets';
import { Strips } from '../core/strips';
import { physics } from '../core/physics';
import { Atmosphere } from '../world/atmosphere';
import { Effects } from '../game/effects';
import { Lamps } from '../game/lamps';
import { Shredder } from '../game/shredder';
import { Avatar } from '../game/avatar';
import { lookFor } from '../game/look';

const Q = new URLSearchParams(location.search), canvas = document.getElementById('game') as HTMLCanvasElement;
const r = new Renderer(canvas, { msaa: +(Q.get('msaa') ?? 4), ao: Q.get('ao') !== '0' });
r.renderer.debug.checkShaderErrors = true;
assets.maxAnisotropy = 8;
assets.strips = new Strips(r.renderer);
await Promise.all([physics.init(), assets.init()]);
const atmo = new Atmosphere(r.renderer, r.scene, r.camera);
atmo.gases = [];
await atmo.init();

// ---- the plot: as much of a slope as the worst of the real places has (&slope=, the building trader's by default), and its humps
const SLOPE = +(Q.get('slope') ?? 0.12);
const ground = (x: number, z: number) => x * -SLOPE * 0.4 + z * SLOPE + Math.sin(x * 0.31 + 1) * Math.cos(z * 0.27) * 0.1 + Math.sin(x * 1.3) * Math.sin(z * 1.1 + 2) * 0.012;
{
  const geo = new THREE.PlaneGeometry(90, 90, 180, 180).rotateX(-Math.PI / 2), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const t = assets.pbr(Q.get('ground') ?? 'forrest_ground_01');
  for (const k of [t.map, t.normalMap, t.armMap]) if (k) (k.wrapS = k.wrapT = THREE.RepeatWrapping), k.repeat.set(40, 40);
  const plot = new THREE.Mesh(geo, atmo.register(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, roughness: 1 }), undefined, 'yard'));
  plot.receiveShadow = true;
  r.scene.add(plot);
}
Avatar.ground = ground;
const fx = new Effects(r.scene, atmo), lamps = new Lamps(r.scene);
(fx as unknown as { groundKind: () => string }).groundKind = () => 'dirt';
r.scene.onBeforeRender = (_r, _s, cam) => sayLamps(cam.position);

const sixtieth = 1 / 60, machines: Shredder[] = [], people: { body: Avatar; at: THREE.Vector3; yaw: number }[] = [], still = new THREE.Vector3(), cells: { c: HTMLCanvasElement; say: string }[] = [];
const Y = {
  THREE, r, atmo, fx, assets, ground, physics, machines, runs: true,
  hour(light: number, low = 0) { atmo.setHour(light, low); atmo.update(); },
  async shredder(x: number, z: number, rot: number) {
    const m = new Shredder({ scene: r.scene, effects: fx, ground, register: (k) => void atmo.register(k) }, { x, y: ground(x, z), z, rot });
    m.show(true);
    machines.push(m);
    await assets.idle();
    return m;
  },
  /** a survivor stood there, for size */
  async person(x: number, z: number, yaw = 0) {
    const body = new Avatar(), at = new THREE.Vector3(x, ground(x, z), z);
    await body.load(atmo, 0, false, lookFor('Sable'));
    r.scene.add(body.root);
    people.push({ body, at, yaw });
    for (let k = 0; k < 60; k++) body.update(sixtieth, at, still, yaw, false, false);
  },
  step(n = 1) {
    for (let k = 0; k < n; k++) {
      fx.eye.copy(r.camera.position);
      for (const m of machines) m.update(sixtieth, Y.runs, r.camera.position);
      for (const p of people) p.body.update(sixtieth, p.at, still, p.yaw, false, false);
      fx.update(sixtieth);
    }
  },
  eye(from: [number, number, number], to: [number, number, number], fov = 40) {
    const c = r.camera;
    c.position.set(...from);
    c.up.set(0, 1, 0);
    c.lookAt(...to);
    c.fov = fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  },
  draw() {
    lamps.update(r.camera, sixtieth);
    atmo.update();
    r.render(sixtieth);
  },
  cell(say = '') {
    // (three times: the shadows and what is measured of the light come a frame behind)
    for (let k = 0; k < 3; k++) Y.draw();
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    c.getContext('2d')!.drawImage(canvas, 0, 0);
    cells.push({ c, say });
  },
  async save(name: string, cols = 2, wide = 960) {
    const w = wide, h = Math.round((wide * canvas.height) / canvas.width), all = document.createElement('canvas'), g = (all.width = w * cols, all.height = h * Math.ceil(cells.length / cols), all.getContext('2d')!);
    g.font = '15px monospace';
    cells.forEach(({ c, say }, i) => {
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      g.drawImage(c, x, y, w, h);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(x, y, g.measureText(say).width + 14, 24);
      g.fillStyle = '#fff';
      g.fillText(say, x + 7, y + 17);
    });
    cells.length = 0;
    await (window as unknown as { __save?: (s: string) => Promise<void> }).__save?.(JSON.stringify({ name: `${name}.jpg`, b64: all.toDataURL('image/jpeg', 0.9).split(',')[1] }));
  },
};
await assets.idle();
Object.assign(window, { Y, __game: Y, staged: true });
