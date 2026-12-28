// The game's sky alone (tools/sky.html): eight ways round at the horizon, four higher up, as the game draws it by day; the
// last two rows by evening and by night. So that the sky can be tuned without the four minutes the whole world takes.
import * as THREE from 'three';
import { assets } from '../core/assets';
import { Atmosphere } from '../world/atmosphere';
import { FILM_TONE } from '../world/daylight';

const W = 640, H = 300, COLS = 4, hours: [light: number, low: number][] = [[1, 0], [1, 0], [0.62, 1], [0, 0]], ROWS = hours.length;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W * COLS, H * ROWS);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.style.cssText = 'margin:0;background:#000';
document.body.appendChild(renderer.domElement);
await assets.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, W / H, 0.08, 800);
camera.position.y = 2;
const atmo = new Atmosphere(renderer, scene, camera);
await atmo.init();
// (what the game's own last pass does with light: src/world/daylight.ts)
const buffer = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const out = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: buffer.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v;\n#include <common>\n' + FILM_TONE + '\nvoid main(){ vec3 c = texture2D(t, v).rgb; c = filmTone(c, dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.965); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}' }));
out.frustumCulled = false;
renderer.setScissorTest(true);
hours.forEach(([light, low], row) => {
  atmo.setHour(light, low);
  for (let c = 0; c < COLS; c++) {
    const way = ((row * COLS + c) * 45 * Math.PI) / 180, up = row === 0 ? 0.16 : row === 1 ? 0.16 : 0.2;
    camera.lookAt(camera.position.x + Math.sin(way) * Math.cos(up), camera.position.y + Math.sin(up), camera.position.z - Math.cos(way) * Math.cos(up));
    camera.updateMatrixWorld();
    atmo.update();
    renderer.setScissorTest(false);
    renderer.setRenderTarget(buffer);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(true);
    renderer.setViewport(c * W, (ROWS - 1 - row) * H, W, H);
    renderer.setScissor(c * W, (ROWS - 1 - row) * H, W, H);
    renderer.render(out as unknown as THREE.Scene, camera);
  }
});
(window as unknown as { staged: boolean; stageInfo: string }).staged = true;
(window as unknown as { stageInfo: string }).stageInfo = `${renderer.info.programs?.length} shaders`;
