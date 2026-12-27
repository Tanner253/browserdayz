// A thing built that is not a house of `Buildings` (a bridge, a tank, a well, a pillbox): its paint registered with the
// walls' own weather, by what it is made of. One shader with every wall's.
import type { MeshStandardMaterial } from 'three';
import type { Atmosphere } from './atmosphere';
import { weatherShell } from './weathering';

export function weathered(atmo: Atmosphere, mat: MeshStandardMaterial, stuff: string): MeshStandardMaterial {
  const w = weatherShell(stuff);
  atmo.register(mat, w.patch, w.key);
  return mat;
}
