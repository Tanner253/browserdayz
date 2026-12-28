// The old mine's rock: one surface carved under the scarp as the pass's caves are (src/world/cave-carve.ts, to the plan
// in src/sim/valley.ts MINE_PASS), drawn and solid as it was carved. The pass's paint is the red canyon's; this is the
// scarp's own grey, the ground's rock at the ground's size, wet and darker low down, its floor trodden waste.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { physics } from '../../core/physics';
import type { Atmosphere } from '../atmosphere';
import type { Carved } from '../cave-carve';
import { KINDS } from '../ground';

export function mineRock(atmo: Atmosphere, carved: Carved[]): THREE.Group {
  const group = new THREE.Group(), mat = paint(atmo);
  group.name = 'valley mine';
  for (const k of carved) {
    const of = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n), pos = of(k.pos, 3), nor = of(k.nor, 3), ao = of(k.ao, 1), bounce = of(k.bounce, 1);
    // (the face round its mouth stands where the ground was cut away for it, and casts the ground's shadow)
    for (const [index, casts] of [[k.index, false], [k.face, true]] as const) {
      const geo = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
      geo.setAttribute('position', pos).setAttribute('normal', nor).setAttribute('aAo', ao).setAttribute('aBounce', bounce);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (!physics.world) continue;
    const all = new Uint32Array(k.index.length + k.face.length);
    all.set(k.index);
    all.set(k.face, k.index.length);
    physics.addStatic(physics.R.ColliderDesc.trimesh(k.pos, all, physics.R.TriMeshFlags.FIX_INTERNAL_EDGES), 'rock', { x: 0, y: 0, z: 0 });
  }
  return group;
}

/** the rock laid from its three sides, waste where it faces up; darker in its crevices, and lit a few metres in by the day off the yard */
function paint(atmo: Atmosphere) {
  const wall = assets.pbr(KINDS.rock.tex), floor = assets.pbr(KINDS.trodden.tex), mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const vec = (t: readonly number[]) => `vec3(${t.map((v) => v.toFixed(3)).join(', ')})`, W = (1 / KINDS.rock.size).toFixed(4), F = (1 / KINDS.trodden.size).toFixed(4);
  atmo.register(mat, (s) => {
    Object.assign(s.uniforms, { tWall: { value: wall.map }, tWallN: { value: wall.normalMap }, tFloor: { value: floor.map }, tFloorN: { value: floor.normalMap } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAo;\nattribute float aBounce;\nvarying float vAo;\nvarying float vBounce;\nvarying vec3 vRockPos;\nvarying vec3 vRockNor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = aAo; vBounce = aBounce; vRockPos = position; vRockNor = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tWall, tWallN, tFloor, tFloorN;\nvarying float vAo;\nvarying float vBounce;\nvarying vec3 vRockPos;\nvarying vec3 vRockNor;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 rN = normalize(vRockNor), rB = pow(abs(rN), vec3(4.0));
        rB /= rB.x + rB.y + rB.z;
        vec2 uX = vRockPos.zy * ${W}, uY = vRockPos.xz * ${W}, uZ = vRockPos.xy * ${W}, uF = vRockPos.xz * ${F};
        float onFloor = smoothstep(0.6, 0.86, rN.y);
        vec3 rockCol = texture2D(tWall, uX).rgb * rB.x + texture2D(tWall, uZ).rgb * rB.z + texture2D(tWall, uY).rgb * rB.y * (1.0 - onFloor);
        rockCol = rockCol * ${vec(KINDS.rock.tint)} + texture2D(tFloor, uF).rgb * ${vec(KINDS.trodden.tint)} * 0.62 * rB.y * onFloor;
        // (seams of a rustier rock through it, and the damp it weeps)
        float seam = smoothstep(0.35, 0.9, sin(vRockPos.y * 2.1 + vRockPos.x * 0.35 + sin(vRockPos.z * 0.6) * 1.3));
        rockCol *= mix(vec3(1.0), vec3(1.06, 0.9, 0.74), seam * 0.5 * (1.0 - onFloor));
        diffuseColor.rgb *= rockCol * mix(1.0, vAo, 0.6);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `{
        vec3 tX = texture2D(tWallN, uX).xyz * 2.0 - 1.0, tZ = texture2D(tWallN, uZ).xyz * 2.0 - 1.0, tY = mix(texture2D(tWallN, uY).xyz, texture2D(tFloorN, uF).xyz, onFloor) * 2.0 - 1.0;
        tX = vec3(tX.xy + rN.zy, abs(tX.z) * rN.x); tY = vec3(tY.xy + rN.xz, abs(tY.z) * rN.y); tZ = vec3(tZ.xy + rN.xy, abs(tZ.z) * rN.z);
        normal = normalize((viewMatrix * vec4(normalize(tX.zyx * rB.x + tY.xzy * rB.y + tZ.xyz * rB.z), 0.0)).xyz);
      }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAo;\nreflectedLight.indirectSpecular *= vAo;\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.92, 0.96, 1.0) * 0.7 * uDaylight * vBounce * vBounce * mix(0.6, 1.0, vAo);');
  }, 'valley-mine-rock');
  return mat;
}
