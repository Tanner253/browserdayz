// The game: gutting and skinning an animal (2026-10-23). A body looked at from close by, a blade in the hands (DayZ),
// F, and six seconds kneeling at it; the server times it and lays what it gives on the ground by the body
// (server/animals.ts). Walk off, or put the blade away, and it is broken off.

import * as THREE from 'three';
import type { Game } from '../game';
import type { S2C } from '../../net/protocol';
import { BLADES, SKIN, yieldOf } from '../../sim/animals';
import { markMade } from '../../sim/cooking';
import { makeItem } from '../../sim/items';
import { heightAt } from '../../world/worldgen';
import { onSoil, RECIPE } from '../../sim/craft/recipes';

/** who this player is to this game's own herds, playing alone */
const ME = 1;
/** what digs worms */
const WORM_TOOLS = RECIPE.worms.needs[0].id;

export const huntMethods = {
  /** looking at a body near enough to gut: what it says, and F begins it. True when there was one to say anything of. */
  skinPrompt(this: Game, cam: THREE.Camera, dir: THREE.Vector3): boolean {
    if (!this.online && !this.wild.herd) return false;
    const b = this.wild.bodyAt(this.player.pos, SKIN.reach);
    if (!b) return false;
    const to = new THREE.Vector3(b.x, this.player.pos.y + 0.3, b.z).sub(cam.position).normalize();
    if (to.dot(dir) < 0.6) return false;
    const held = this.weapons.equippedItem?.id, blade = held ? BLADES[held] : undefined;
    if (!blade) {
      this.prompt = `<small>A dead ${b.name.toLowerCase()} · a knife, a machete or a hatchet in your hands to gut and skin it</small>`;
      return true;
    }
    this.prompt = this.use ? null : `<kbd>F</kbd>Gut and skin the ${b.name.toLowerCase()}`;
    if (!this.use && this.input.pressed('KeyF') && !this.hud.chatOpen) {
      if (this.online) this.net.send({ t: 'askin', i: b.i, go: 1 });
      else {
        // (alone: this game's own herds say whether it can be begun)
        const p = this.player.pos, why = this.wild.herd!.startSkin(b.i, ME, p.x, p.z, Date.now());
        this.onSkin({ t: 'askin', i: b.i, ok: !why, ...(why ? { why } : {}) });
      }
    }
    return true;
  },

  /**
   * A shovel or a blade in the hands, and looking down at open ground: F digs for worms, and goes on for as long as it is
   * held (the owner, 2026-12-27: "make sure player can dig worms with shovel/knife"). It was only in the crafting list,
   * where nobody found it, and is still that recipe: the server looks at the tool and the ground as it did.
   */
  wormPrompt(this: Game, cam: THREE.Camera, dir: THREE.Vector3): boolean {
    const held = this.weapons.equippedItem?.id, p = this.player.pos, H = this.s.world.heights;
    if (!held || !WORM_TOOLS.includes(held) || dir.y > -0.5 || this.use) return false;
    const t = (heightAt(H, p.x, p.z) - cam.position.y) / dir.y, x = cam.position.x + dir.x * t, z = cam.position.z + dir.z * t;
    if (t < 0 || Math.hypot(x - p.x, z - p.z) > 1.9 || !/grass|dirt/.test(this.s.terrain.surfaceAt(x, z)) || !onSoil(p.y, heightAt(H, p.x, p.z), !!this.player.water(x, z))) return false;
    this.prompt = '<kbd>F</kbd>Dig for worms';
    if (this.input.held('KeyF') && !this.hud.chatOpen && this.craft.craft('worms')) this.use!.dig = 0;
    return true;
  },

  /** a stroke of the digging gone into the ground being looked at, or come out of it: the earth it throws */
  dugUp(this: Game, cam: THREE.Camera, out: boolean) {
    const dir = cam.getWorldDirection(new THREE.Vector3()), p = this.player.pos, H = this.s.world.heights, y = heightAt(H, p.x, p.z);
    const t = Math.min(2.4, Math.max(0.8, (y - cam.position.y) / Math.min(-0.2, dir.y)));
    const at = new THREE.Vector3(cam.position.x + dir.x * t, 0, cam.position.z + dir.z * t);
    at.y = Math.max(y - 0.3, heightAt(H, at.x, at.z)) + 0.02;
    for (let k = out ? 3 : 1; k > 0; k--) this.effects.knock('dirt', at, new THREE.Vector3((Math.random() - 0.5) * 0.7, 1, (Math.random() - 0.5) * 0.7));
  },

  /** the server's word on gutting: begun (kneel for SKIN.time), refused, or done */
  onSkin(this: Game, m: Extract<S2C, { t: 'askin' }>) {
    if (m.done) {
      this.hud.note('Gutted and skinned: what it gave is on the ground by it', 'good');
      return;
    }
    if (!m.ok) {
      if (m.why) this.hud.note(m.why, 'warn');
      return;
    }
    const b = this.wild.beasts.get(m.i);
    if (!b || this.use) return;
    const held = this.weapons.equippedItem?.id;
    const near = () => !b.gone && Math.hypot(b.x - this.player.pos.x, b.z - this.player.pos.z) < SKIN.reach + 0.6 && this.weapons.equippedItem?.id === held;
    this.use = { label: `Gutting and skinning the ${b.name.toLowerCase()}`, t: 0, dur: SKIN.time, sound: null, soundT: 0, valid: near, lost: 'You stopped: the body is where you left it', done: () => {
      if (!near()) return;
      if (this.online) return void this.net.send({ t: 'askin', i: m.i, go: 2 });
      // (alone: what it gives laid on the ground by it, as the server lays it: server/animals.ts)
      const p = this.player.pos, blade = BLADES[held ?? ''] ?? 0, done = this.wild.herd?.endSkin(m.i, ME, p.x, p.z, Date.now());
      if (!done || !blade) return;
      let k = 0;
      for (const [id, qty] of yieldOf(done.kind, blade, done.eaten)) {
        const pieces = id.startsWith('meat_') ? qty : 1;
        for (let n = 0; n < pieces; n++) {
          const a = (k++ / 6) * Math.PI * 2, r = 0.5 + (k % 3) * 0.3;
          this.dropItem(markMade(makeItem(id, pieces > 1 ? 1 : qty), Date.now() / 1000), new THREE.Vector3(done.x + Math.cos(a) * r, heightAt(this.s.world.heights, done.x, done.z) + 0.05, done.z + Math.sin(a) * r), 0);
        }
      }
      this.onSkin({ t: 'askin', i: m.i, ok: true, done: true });
    } };
  },
};
