// The pictures' last steps that are ours (src/core/upscale.ts, finish-pass...): each must still have the full-screen
// triangle that postprocessing's Pass keeps under `screen`. The upscaler had a field of its own by that name, so the
// triangle was never made, and below full size nothing at all was drawn, with no error (2026-12-27).
import { strict as assert } from 'node:assert';
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import * as upscale from '../src/core/upscale';

let seen = 0;
for (const [name, K] of Object.entries(upscale)) {
  if (typeof K !== 'function' || !(K.prototype instanceof Pass)) continue;
  const pass = new (K as unknown as new () => Pass & { screen: unknown })();
  pass.fullscreenMaterial ??= new THREE.MeshBasicMaterial();
  assert.ok(pass.screen instanceof THREE.Mesh, `${name}: its full-screen triangle is there`);
  seen++;
}
assert.ok(seen > 0, 'a pass was looked at');
console.log('passes ok');
