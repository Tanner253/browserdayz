// What a vehicle is drawn by: its wheels, doors and glass found in its model and made ready, the police car's paint, the helicopter's rotors.
// (One part of garage.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import type { ShaderPatch } from '../../world/atmosphere';
import { POLICE_CAR, RIDE_HEIGHT } from '../../sim/vehicles';
import { DRIVE } from '../vehicle';
import { PAINT_METAL } from '../garage';

/**
 * A plain olive box on four dark drums: something to look at while the jeep is being built,
 * in development only. The game is never shipped drawing this (see load).
 */
export function standIn() {
  const paint = new THREE.MeshStandardMaterial({ color: 0x4b5334, roughness: 0.85, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.95 });
  const hub = new THREE.MeshStandardMaterial({ color: 0x777a70, roughness: 0.6, metalness: 0.4 });
  const body = new THREE.Group();
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, m: THREE.Material = paint) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    body.add(mesh);
  };
  const [hx, hy, hz, , D_UP] = DRIVE.hull;
  box(hx * 2, hy * 2 - 0.1, hz * 2, 0, -0.05, 0);
  box(hx * 2 - 0.16, 0.34, 1.25, 0, hy + 0.1, -hz + 0.72);
  box(hx * 2, 0.3, 2.5, 0, hy + 0.08, 0.72);
  box(DRIVE.roof[0] * 2, DRIVE.roof[1] * 2, DRIVE.roof[2] * 2, 0, DRIVE.roof[3], DRIVE.roof[4]);
  for (const x of [-DRIVE.roof[0] + 0.04, DRIVE.roof[0] - 0.04]) for (const z of [-0.36, 0.7, 1.8]) box(0.07, 0.62, 0.07, x, DRIVE.roof[3] - 0.34, z);
  box(0.5, 0.5, 0.2, 0, 0.3, hz + 0.08, dark);
  body.position.y = D_UP;
  const wheels: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(DRIVE.radius, DRIVE.radius, 0.26, 20), dark);
    tyre.rotation.z = Math.PI / 2;
    tyre.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.09), hub);
    w.add(tyre, cap);
    wheels.push(w);
  }
  return { body, wheels, radius: DRIVE.radius, track: DRIVE.track, base: DRIVE.base };
}

/**
 * The model as the asset pipeline writes a vehicle (scripts/assets.config.mjs): standing on
 * y = 0 with the middle of its wheelbase at the origin and its nose toward -z, in pieces
 * named `body`, `glass`, `helm` and `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr`, each wheel
 * about its own middle. Here the wheels are lifted out to be moved by the springs, the rest
 * is set down where the simulation's body is, and the wheels are measured.
 */
/**
 * Polished paint shows the sky. What the engine itself gives a painted thing of the sky is four parts in a hundred
 * of it, which on black paint is nothing to see: the car was a black hole in the shape of a car. So what a clear
 * coat shows is said here: the sky by the way the surface throws the eye's line back (the ground's grey-green
 * under the horizon, haze at it, blue overhead), a little of it seen square on and most of it at a glance along
 * the surface, and as bright as the hour (uDaylight is the atmosphere's: see `register` there).
 */
export const skySheen: ShaderPatch = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `{
      vec3 zEye = normalize(vViewPosition);
      vec3 zBack = inverseTransformDirection(reflect(-zEye, normal), viewMatrix);
      float zGlance = 0.035 + 0.965 * pow(1.0 - saturate(dot(normal, zEye)), 5.0);
      vec3 zSky = mix(vec3(0.34, 0.37, 0.31), vec3(0.74, 0.82, 0.92), smoothstep(-0.08, 0.22, zBack.y));
      zSky = mix(zSky, vec3(0.28, 0.48, 0.86), smoothstep(0.22, 1.0, zBack.y));
      outgoingLight += zSky * zGlance * 0.62 * uDaylight;
    }
    #include <opaque_fragment>`,
  );
};

/**
 * What the police car is made of, by the names its maker gave its surfaces. As it came it was drawn for a studio:
 * its paint is bare metal polished to a mirror, which with black under it shows almost nothing; its tyres were metal as well; and its seats, its dashboard and its
 * light bar were see-through, which the game took for glass and drew as a ghost of an inside. Here the paint is
 * paint under a clear coat (it shows the sky: see skySheen), the tyres are rubber, the inside is solid, and the light bar is
 * coloured plastic that is lit while somebody drives (its picture is its own lamp: see `lamps` in Garage.make).
 */
function dressPoliceCar(m: THREE.Mesh, mat: THREE.MeshStandardMaterial) {
  const phys = mat as THREE.MeshPhysicalMaterial;
  if (phys.isMeshPhysicalMaterial) phys.transmission = 0;
  const solid = () => {
    mat.transparent = false;
    mat.opacity = 1;
    mat.alphaTest = 0.5;
    mat.depthWrite = true;
    mat.metalness = 0;
    mat.metalnessMap = null;
    m.castShadow = true;
    m.renderOrder = 0;
  };
  if (mat.name === 'body') {
    // Its white is all of white in its picture (255 of 255), and all of white is the one colour the engine cannot
    // light: its sum for what a surface throws back divides by nothing at exactly that, the answer is not a number,
    // and the game's own guard against such answers paints the place black. That is what its doors and its roof
    // were: black, with the letters on them showing lighter. A tenth off the white, and it is white paint.
    mat.color.setScalar(0.9);
    mat.metalness = 0;
    mat.metalnessMap = null;
    mat.roughness = 0.22;
    mat.roughnessMap = null;
    // (and it shows the sky: see `skySheen`, which Garage.make gives whatever is marked so)
    mat.userData.sheen = 1;
  } else if (mat.name === 'wheel') {
    mat.metalness = 0.1;
    mat.roughness = 0.82;
  } else if (mat.name === 'interior') {
    solid();
    mat.roughness = 0.9;
  } else if (mat.name === 'roof_light_bar') {
    solid();
    mat.roughness = 0.3;
    mat.roughnessMap = null;
    mat.emissiveMap = mat.map;
    mat.emissive.set(0xffffff);
  }
}

export function fromModel(scene: THREE.Group, kind = 0) {
  const root = scene.clone(true);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  let radius = 0, track = 0, base = 0;
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map((name) => {
    const o = root.getObjectByName(name);
    if (!o) throw new Error(`the jeep's model has no ${name}`);
    box.setFromObject(o).getCenter(at);
    box.getSize(size);
    radius += size.y / 8;
    track += Math.abs(at.x) / 4;
    base += Math.abs(at.z) / 4;
    const g = new THREE.Group();
    o.removeFromParent();
    o.position.sub(at);
    g.add(o);
    return g;
  });
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.transparent || /glass/i.test(mat.name)) {
      // glass that can be seen through: whoever sits behind it is there to be shot at
      mat.transparent = true;
      mat.opacity = 0.3;
      mat.depthWrite = false;
      mat.roughness = 0.08;
      mat.metalness = 0;
      m.castShadow = false;
      m.renderOrder = 2;
    } else if (mat.metalnessMap) {
      // Its paint is drawn as bare metal, which under a studio's lamps is olive and under this
      // sky is black (metal shows only what it reflects). Mostly paint, with a little of the sheen.
      mat.metalness = PAINT_METAL;
    }
    if (kind === POLICE_CAR.kind) dressPoliceCar(m, mat);
  });
  for (const w of wheels) {
    w.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      // (the wheels are taken off the body before its surfaces are gone through: theirs are seen to here)
      if (kind === POLICE_CAR.kind) dressPoliceCar(m, m.material as THREE.MeshStandardMaterial);
    });
  }
  // (the simulation's body has its middle RIDE_HEIGHT above the ground it stands on)
  root.position.y = -RIDE_HEIGHT;
  const body = new THREE.Group();
  body.add(root);
  return { body, wheels, radius, track, base };
}

/**
 * The helicopter's model as the asset pipeline writes it (scripts/assets.config.mjs, `md500`): standing on the bottom
 * of its skids at y = 0, the main rotor's hub over the origin, nose toward -z, its rotors pieces of their own
 * (`md500_rotor`, `md500_tail`) each about its hub. They are lifted out to be turned; its glass is made glass, as a
 * car's is. (Heli.build sets it down where the simulation's body is.)
 */
export function fromHeli(scene: THREE.Group) {
  const root = scene.clone(true);
  const wheels = ['md500_rotor', 'md500_tail'].map((name) => {
    const o = root.getObjectByName(name);
    if (!o) throw new Error(`the helicopter's model has no ${name}`);
    o.removeFromParent();
    return o;
  });
  for (const part of [root, ...wheels]) {
    part.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.transparent || /glass/i.test(mat.name)) {
        mat.transparent = true;
        mat.opacity = 0.3;
        mat.depthWrite = false;
        mat.roughness = 0.08;
        mat.metalness = 0;
        m.castShadow = false;
        m.renderOrder = 2;
      }
    });
  }
  const body = new THREE.Group();
  body.add(root);
  return { body, wheels };
}
