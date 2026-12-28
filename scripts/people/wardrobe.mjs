// Which of the library's garments each of the game's clothes is, and what is done to it. y is the height on the body, metres.
/** a picture's broad painted shadows evened out (an armpit was a black patch once the arm was up); its folds and weave, which are small, stay */
export async function unshaded(raw, S, { sharp }) {
  const img = () => sharp(raw, { raw: { width: S, height: S, channels: 3 } }), wide = await img().greyscale().resize(128, 128, { fit: 'fill' }).blur(3).resize(S, S, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer(), all = await img().greyscale().raw().toBuffer();
  const h = [...Array(256)].map(() => 0); for (const v of wide) h[v]++; let n = 0, mid = 128; for (let i = 255; i >= 0; i--) { n += h[i]; if (n > wide.length * .35) { mid = i; break; } }
  const out = Buffer.alloc(raw.length); for (let i = 0; i < all.length; i++) { const k = Math.min(3, Math.max(1, mid / Math.max(8, wide[i]))) ** .85; for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, raw[i * 3 + c] * k); } return out;
}
export const CLOTHES = {
  tshirt: { from: 'male_casualsuit06', keep: (p) => p.hi > 1.2, paint: unshaded },
  jeans: { from: 'mindfront_male_trousers_1', legs: true, pic: /^M_Trousers_01\.png/i },
  cargo_pants: { from: 'elvs_emt_uniform_pants_male', legs: true },
  work_pants: { from: 'mindfront_male_trousers_2', legs: true },
  flannel: { from: 'elvs_male_shirt_untucked_bd1' },
  combat_shirt: { from: 'male_casualsuit03', keep: (p) => p.hi > 1.2, pic: /diffuse/ },
  m65: { from: 'male_casualsuit05', keep: (p) => p.hi > 1.2, pic: /diffuse/ },
  hoodie: { from: 'elvs_hooded_sweat_jacket1', pic: /hoodietex/ },
  telogreika: { from: 'elvs_emt_uniform_jacket_male' },
  smock: { from: 'mindfront_knitted_sweater_01' },
  tactical_jacket: { from: 'elvs_male_coveralls_1' },
  stab_vest: { from: 'mindfront_tactical_vest_male' },
  tracksuit_jacket: { from: 'namuhekam_male_polo_shirt' },
  work_boots: { from: 'mindfront_shoes_biker_boots_male', shoe: true, pic: /Boots\.png/ },
};
