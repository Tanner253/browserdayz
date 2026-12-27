// The page of the game's screens (tools/screens.html): one address, one screen, over a still of the world, with no world
// made and no graphics card asked for (src/dev/sandbox-screens.ts says what there is). `window.staged` once it stands.
import '../i18n/boot';
import * as THREE from 'three';
import { assets } from '../core/assets';
import { stageScreen } from './sandbox-inventory';

const q = new URLSearchParams(location.search), bg = q.get('bg') ?? 'desert';
document.body.style.background = bg === 'dark' ? '#0d0f10' : `#000 url(/tools/screens/${bg}.jpg) center / cover`;
await assets.init();
await document.fonts.ready;
// (the survivor's picture in the inventory is drawn by the game's own renderer: a small one, only there)
let renderer: THREE.WebGLRenderer | null = null, env: THREE.Texture | null = null;
if ((q.get('ui') === 'inventory' && q.get('doll') !== '0') || q.get('ui') === 'heads') {
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  assets.usePacked(renderer);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const sky = await assets.hdri(assets.manifest.hdri.env);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  env = new THREE.PMREMGenerator(renderer).fromEquirectangular(sky).texture;
}
const out = window as unknown as { staged: boolean; stageInfo: unknown };
out.stageInfo = await stageScreen(q, renderer, env).catch((e: Error) => (console.error(e.stack), { error: e.message }));
await document.fonts.ready;
out.staged = true;
