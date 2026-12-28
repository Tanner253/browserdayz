// The picture of this very gun: with the sight, the can, the light and the grip that are on it, the magazine that is in it
// and the finish it wears. Every gun of a kind had one picture, so a rifle with a scope and a suppressor looked in the
// inventory like one with neither, and what was on it was a row of words. Drawn from the model the first time each way of
// fitting it out is looked at (src/ui/icons.ts), and kept.

import { lookOf, type Look } from '../../api/_lib/shop-items';
import { fittedOf, ITEMS, type ItemInstance } from '../sim/items';

/**
 * `look` names it: its picture is `<id>|<look>` among the icons. `parts` is what it is drawn with, null where that is what
 * the plain picture has. (With no magazine in it, it is drawn with its usual one: it is out for as long as a reload takes.)
 */
export interface OwnPicture { look: string; finish: Look | null; parts: string[] | null }

export function ownPicture(it: ItemInstance | null | undefined): OwnPicture | null {
  const gun = it && ITEMS[it.id].weapon;
  if (!it) return null;
  const finish = lookOf(it.finish), usual = gun ? gun.mag : undefined;
  let parts: string[] | null = null;
  if (gun && (it.mods?.length || (it.mag && it.mag !== usual))) {
    parts = fittedOf(it);
    if (!it.mag && usual) parts.push(usual);
    parts.sort();
  }
  return finish || parts ? { look: (finish ?? '') + (parts ? `|${parts.join('+')}` : ''), finish, parts } : null;
}
