// Which model files a computer draws with their pictures at 1024 while they are close (DESK_NEAR and `sharpen` in
// src/core/assets.ts), where everything is drawn at 512. The owner, 2026-10-25: "1024 should be used on the player
// model zombies and hand held models we brought in then 512 should be used for things that arent righht in the users
// face all the time or in their hands".
import { ITEMS, type Category } from '../sim/items';

/** what is held in the hands or worn: guns and what goes on them, things to hit with, tools, clothes */
const HELD = new Set<Category>(['weapon', 'magazine', 'attachment', 'melee', 'tool', 'clothing']);

/** the places walked up to and used, and what is set down in a base without being one of its pieces' own models: the
 * traders' shops and their yards, the recyclers, a forge, a research table, a sleeping bag, a torch (the owner: "the trader stalls are too
 * low quality ... it should be 1024"; "the workbench quality needs to be bumped up to 1024"; the bb_ models are a base's, below) */
// (and the way down's set pieces, the owner, 2026-11-01: "those textures are too low")
const USED = ['trade_kiosk', 'cargo_container', 'scrap_wall', 'sandbag_wall', 'fire_drum', 'scrap_shredder', 'scrap_shredder_shaft', 'forge_hf', 'research_table', 'sleeping_bag', 'torch', 'radar_dome', 'radar_dish', 'diesel_genset', 'ore_cart', 'mine_timber', 'vault_door', 'card_reader', 'valve_stand', 'breaker_box', 'bb_wall_torch'];

/** every body (survivors, their clothes, the infected) is under here */
const BODIES = 'assets/characters/';

/**
 * the manifest's model files drawn at 1024 when close: the items held or worn, the first-person guns, and a base's
 * pieces (the owner, 2026-10-25: "should just be proximity based so further away the textures are downscaled but up
 * close nice and HD")
 */
export function nearModels(models: Record<string, { url: string; tags: string[] }>): Set<string> {
  const near = new Set<string>();
  for (const d of Object.values(ITEMS)) {
    // (a grenade is held before it is thrown, a syringe until it is used)
    if (!HELD.has(d.category) && !d.throw && !d.use?.hold) continue;
    const e = models[d.model];
    if (e) near.add(e.url);
  }
  for (const e of Object.values(models)) if (e.tags.includes('viewmodel') || e.tags.includes('base')) near.add(e.url);
  for (const k of USED) if (models[k]) near.add(models[k].url);
  return near;
}

/** whether a file (as the game asks for it: `assets/...`) is drawn at 1024 when close */
export const drawnNear = (url: string, near: Set<string>) => url.startsWith(BODIES) || near.has(url);
