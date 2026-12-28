// Every model of the game on one sheet, each in a square of its own in the same daylight, so that the poor ones stand
// out beside the good ones (2026-12-28). Not part of the built site.
//   /tools/all.html?from=0&count=180        so many of them, by their place in the manifest
//   &m=container|crate                      only those whose id has this in it (an expression)
//   &g=assets-src/x.glb,...                files by their path instead, before they are brought in; &yaws=0,1.6,3.1 each from several sides
//   &cols=15&cell=160                       how it is laid out (px)
//   &yaw=0.7&pitch=0.3                      from where (radians)
// `window.__sheet` says when it is done, and what could not be loaded.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { assets } from '../core/assets';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => +(q.get(k) ?? d);
const CELL = num('cell', 160), COLS = num('cols', 15), yaw = num('yaw', 0.7), pitch = num('pitch', 0.3);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(CELL * 2, CELL * 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
await assets.init();
const all = Object.keys((await (await fetch('/assets/manifest.json')).json()).models as Record<string, unknown>);
const only = q.get('m') ? new RegExp(q.get('m')!) : null;
const files = q.get('g')?.split(',') ?? [], yaws = q.get('yaws')?.split(',').map(Number) ?? [yaw];
const ids = (files.length ? files : only ? all.filter((id) => only.test(id)) : all).slice(num('from', 0), num('from', 0) + num('count', 400)).flatMap((id) => yaws.map((a) => ({ id, a })));

const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d')!;
sheet.width = COLS * CELL;
sheet.height = Math.ceil(ids.length / COLS) * CELL;
document.body.style.cssText = 'margin:0;background:#2a3138';
document.body.append(sheet);
ctx.font = '11px sans-serif';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7d8890);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
sun.position.set(2, 4, 3);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(28, 1, 0.005, 2000), wrong: string[] = [];
for (const [i, { id, a }] of ids.entries()) {
  const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
  let tris = 0;
  try {
    const model = files.length ? (await assets.loadGLTF(id)).scene : await assets.model(id);
    scene.add(model);
    const box = new THREE.Box3().setFromObject(model), mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    const d = r / Math.sin((camera.fov * Math.PI) / 360);
    camera.position.set(mid.x + Math.sin(a) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(a) * Math.cos(pitch) * d);
    camera.near = d / 50;
    camera.far = d * 3;
    camera.updateProjectionMatrix();
    camera.lookAt(mid);
    model.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3; });
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, x, y, CELL, CELL);
    scene.remove(model);
  } catch (e) {
    wrong.push(`${id}: ${String(e).slice(0, 80)}`);
  }
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(x, y + CELL - 15, CELL - 1, 15);
  ctx.fillStyle = '#fff';
  ctx.fillText(`${id} ${tris > 999 ? `${(tris / 1000).toFixed(0)}k` : tris}`, x + 3, y + CELL - 4);
}
(window as unknown as { __sheet: string[] }).__sheet = wrong;
