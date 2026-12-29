// The guns a player carries, kept on their own computer, so that they are built behind the menu the next time they come:
// what they carry is the server's to say, and it says it only once they are in. "people need their gun faster so they
// can defend themselves as soon as they load in" (the owner, 2026-12-28).
import { ITEMS, WEAPON_SLOTS } from '../sim/items';

const KEY = 'zona.carried';
let kept: string | null = null;

/** what there is to fight with in the hands, on the back and in the holster, the hands first */
export function gunsIn(slots: Partial<Record<string, { id: string } | null>> | undefined): string[] {
  const ids = ['held', ...WEAPON_SLOTS, 'shoulder'].map((s) => slots?.[s]?.id).filter((id): id is string => !!id && !!(ITEMS[id]?.weapon || ITEMS[id]?.melee));
  return [...new Set(ids)];
}

export function keepCarried(ids: string[]) {
  const as = ids.join();
  if (as === kept) return;
  kept = as;
  try {
    localStorage.setItem(KEY, as);
  } catch {
    /* no storage: they are built as this player is let in */
  }
}

export function lastCarried(): string[] {
  try {
    return (localStorage.getItem(KEY) ?? '').split(',').filter((id) => ITEMS[id]?.weapon || ITEMS[id]?.melee);
  } catch {
    return [];
  }
}
