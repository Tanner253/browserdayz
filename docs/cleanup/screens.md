# Cleanup: the screens (lane/screens, 2026-12-27)

Deleted as they were replaced (nothing left to do):

- [x] `src/ui/hud.css`'s 2,700 lines, now a list of `src/ui/css/*.css`, a file for each screen | every rule carried over, then gone through by hand
- [x] The loose colours, sizes and spacings in it, in `style.css` and in the css inside `shop.ts`, `guide.ts`, `person.ts` | `src/ui/tokens.css`
- [x] Fourteen looks of a keycap | the one `kbd` in `src/ui/css/base.css`
- [x] `.hud-compass-strip*`, `.kb*`, `.g-name*`, `.inv-item.mini`, `.doll-col`, `.inv-slots`, `.dead-beds`, `.hud-minimap.big` (rules for things no file makes)
- [x] `backdrop-filter` everywhere over the running game (inventory, emotes, news, sheets, pause, account, store, touch buttons) | denser plain backgrounds

Still there:

- [x] (deleted 2026-12-27) `Minimap.big` (`src/ui/minimap.ts`): the corner map opened large | the big map (`bigmap.ts`) | nothing sets it: `grep -rn "minimap.big"`
- [ ] The veil's blur in `src/ui/doll.ts` (`--veil-blur`, `--veil-sat`), 0 and 1 from both sheets now | the plain veil | the figure in the inventory and in Emotes still stands behind its hole
