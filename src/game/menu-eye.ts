import type * as THREE from 'three';
import { CUT } from '../../arena/rules';
import { heightAt, type World } from '../world/worldgen';

/**
 * A slow circuit above the village: what the entrance menu is laid over. (By itself, as the start asks for the shaders of
 * what is seen from here before there is a game: src/main.ts.)
 */
export function menuEye(cam: THREE.PerspectiveCamera, world: World, now: number) {
  // (a page cut down to the arena circles its fort, closer: nothing else of the world is there to see)
  const fort = CUT.arena ? world.castle : null;
  const c = fort ?? world.pois[0];
  const a = now * (fort ? 0.00005 : 0.000028) + 2.2;
  const x = c.x + Math.cos(a) * (fort ? 80 : 128);
  const z = c.z + Math.sin(a) * (fort ? 80 : 128);
  const ground = fort ? fort.y - 8 : heightAt(world.heights, c.x, c.z);
  cam.position.set(x, Math.max(ground + 44, heightAt(world.heights, x, z) + (fort ? 30 : 20)), z);
  // the menu covers the left of the screen: keep the village in the right half
  const fx = c.x - x, fz = c.z - z;
  const len = Math.hypot(fx, fz) || 1;
  // (and the fort to the right, clear of the Arena menu's panels)
  const aside = fort ? 52 : 34;
  cam.lookAt(c.x + (fz / len) * aside, ground + 7, c.z - (fx / len) * aside);
  cam.fov = 50;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
