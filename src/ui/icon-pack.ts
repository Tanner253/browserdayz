/** a picture as the pack has it: what it was made from (see `iconSig`), and an address to show it by */
export interface KeptIcon {
  sig: string;
  url: string;
}

/** The pictures of things, all of them in the one file (scripts/icon-pack.ts). None, if it does not come: they are made here then, as a changed one is. */
export async function keptIcons(): Promise<Record<string, KeptIcon>> {
  const out: Record<string, KeptIcon> = {};
  try {
    const res = await fetch(__ICONS__);
    if (!res.ok) return out;
    const all = await res.arrayBuffer(), n = new DataView(all).getUint32(0, true);
    const list = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, n))) as Record<string, [string, number, number]>;
    for (const [id, [sig, at, size]] of Object.entries(list)) out[id] = { sig, url: URL.createObjectURL(new Blob([new Uint8Array(all, 4 + n + at, size)], { type: 'image/webp' })) };
  } catch (e) {
    console.warn('the pictures of things', e);
  }
  return out;
}
