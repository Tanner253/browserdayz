// The world's lamps are read in every lit shader (src/core/lamplight.ts), and the sun's cascades lay their own copies of
// three's light chunks over three's as they are made: twice over the lamps can be lost there with nothing said (they were,
// for a day: 2026-12-27). So: with the cascades made, both chunks still hold them.
import { strict as assert } from 'node:assert';
import { PerspectiveCamera, Scene, ShaderChunk } from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { lightsOnlyWhereTheyReach } from '../src/core/light-reach';

lightsOnlyWhereTheyReach();
new CSM({ camera: new PerspectiveCamera(), parent: new Scene(), cascades: 3 });
const count = (s: string, of: string) => s.split(of).length - 1;
assert.equal(count(ShaderChunk.lights_pars_begin, 'uniform vec4 uLamp['), 1, 'the list is declared once');
assert.equal(count(ShaderChunk.lights_fragment_begin, 'uLamp[ k * 3 ]'), 1, 'and read once');
assert.ok(ShaderChunk.lights_fragment_begin.includes('sunFalls'), 'the sun is worked out once');
console.log('ok   the lamps are in every lit shader, with the cascades made');
