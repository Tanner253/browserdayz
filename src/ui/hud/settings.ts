// Settings: the keys, the picture, the sound, and the account's own page.
// (Methods of HUD cut out of hud.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// HUD.prototype as the file loads. Nothing in them was changed but `this: HUD` said as the first parameter.)

import { wantFull, fullWanted } from '../../core/leave';
import { wantFigures, figuresWanted } from '../status-view';
import { langOf, LANGS } from '../../sim/langs';
import { setLang, lang } from '../../i18n';
import { type Controls, setControls, controls, ACTIONS, keyName, keyOf, KEY_GROUPS, SENS, AIM, PAD_SENS } from '../../core/keys';
import { type Mix, GROUPS } from '../../core/audio';
import { TOUCH } from '../../core/device';
import { VOICES } from '../../sim/survivor';
import { type Graphics, PRESETS, type PresetName, saveGraphics, presetOf, SCALES, MSAA, AO_MODES, LEVELS, DRAWS, FPS_LIMITS } from '../../core/settings';
import { MIX_ROWS, type SetTab, type HUD } from '../hud';

export const settingsMethods = {
  /** a hotbar slot was tapped or clicked: `key` is the number printed on it */
  onHotbar(this: HUD, cb: (key: string) => void) {
    this.hotbarTapped = cb;
  },

  /** what to do when the player puts a thing on another key, or moves the sensitivity */
  onControls(this: HUD, changed: (c: Controls) => void) {
    this.keysChanged = changed;
    this.renderKeys();
    this.renderGraphics();
  },

  setKeys(this: HUD, c: Controls) {
    setControls(c);
    this.keysChanged(c);
    this.renderKeys();
  },

  renderKeys(this: HUD) {
    const c = controls(), pane = this.root.querySelector('.kbs') as HTMLElement;
    const row = (a: (typeof ACTIONS)[number]) =>
      `<button type="button" class="kbs-row${this.binding === a.code ? ' on' : ''}${c.keys[a.code] ? ' set' : ''}" data-code="${a.code}"><span>${a.does}</span><kbd${keyName(keyOf(c, a.code)).length > 2 ? ' class="wide"' : ''}>${this.binding === a.code ? '…' : keyName(keyOf(c, a.code))}</kbd></button>`;
    pane.innerHTML =
      `<div class="kbs-top">${this.binding ? '<span>Press the key for it. <b>Esc</b> leaves it as it is.</span><div class="kbs-mouse">or press a mouse button here</div>' : '<span>Click a thing to put it on another key. Two things that want one key change places.</span>'}<button type="button" class="kbs-reset"${Object.keys(c.keys).length ? '' : ' disabled'}>Reset all</button></div>` +
      `<div class="kbs-cols">${KEY_GROUPS.filter((name) => name !== 'Admin' || this.role).map((name) => `<div class="kbs-group"><h4>${name}</h4>${ACTIONS.filter((a) => a.group === name).map(row).join('')}</div>`).join('')}</div>` +
      `<div class="kbs-fixed"><kbd class="wide">Esc</kbd> this menu <kbd class="wide">F3</kbd> performance <span>The wheel is the next weapon. Hold the left button to use what is in your hands.</span></div>`;
  },

  /** the current options, what to do when the player changes one, and a line describing what is rendered */
  bindGraphics(this: HUD, g: Graphics, changed: (g: Graphics) => void, info: () => string) {
    this.gfx = { ...g };
    this.gfxChanged = changed;
    this.gfxInfo = info;
    this.renderGraphics();
  },

  /** Settings' Account page, where the payout wallet is given (its contents are src/ui/rewards.ts's, not drawn here) */
  accountPane(this: HUD): HTMLElement {
    return this.root.querySelector('.set-account') as HTMLElement;
  },

  /** told each time the Account page is turned to, so what it says is fresh */
  onAccount(this: HUD, cb: () => void) {
    this.accountShown = cb;
  },

  setGraphic(this: HUD, key: string, value: string) {
    if (key === 'lang') return void setLang(langOf(value)).then(() => this.renderGraphics());
    const g = this.gfx;
    // (the numbers beside the status symbols are no setting of the picture's: kept by themselves, and nothing is drawn afresh for them)
    // (full screen, likewise: kept by itself, and asked for the next time the game is clicked into)
    if (key === 'full') {
      wantFull(value === '1');
      return this.renderGraphics();
    }
    // (the controller: kept with the controls, src/core/keys.ts)
    if (key === 'pad' || key === 'padInvert') {
      const c = { ...controls(), [key]: value === '1' };
      setControls(c);
      this.keysChanged(c);
      return this.renderGraphics();
    }
    if (key === 'voice') {
      this.callVoice = Number(value);
      this.onVoice(this.callVoice);
      return this.renderGraphics();
    }
    if (key === 'figures') {
      wantFigures(value === '1');
      this.status.figures = value === '1';
      return this.renderGraphics();
    }
    if (key === 'preset') Object.assign(g, PRESETS[value as PresetName]);
    else if (key === 'scale' || key === 'msaa' || key === 'fpsLimit' || key === 'volume' || key === 'draw') g[key] = Number(value);
    else if (key === 'ao') g.ao = value as Graphics['ao'];
    else if (key === 'grass') g.grass = value === '1';
    else if (key === 'shadows' || key === 'foliage') g[key] = value as Graphics['shadows'];
    saveGraphics(g);
    this.gfxChanged({ ...g });
    this.renderGraphics();
  },

  /** what to do when the player moves the volume, or one of the four groups under it: told as it is dragged */
  onSound(this: HUD, changed: (volume: number, mix: Mix) => void) {
    this.soundChanged = changed;
  },

  setTab(this: HUD, tab: SetTab) {
    this.padBinds.stop(false);
    // (a thing left waiting for a key is not left waiting on a page that is not shown)
    if (this.binding) {
      this.binding = null;
      this.renderKeys();
    }
    this.tab = tab;
    this.renderGraphics();
    (this.root.querySelector('.set-body') as HTMLElement).scrollTop = 0;
    if (tab === 'account') this.accountShown();
  },

  /** The settings pages (the keys are their own: see renderKeys; the account page is rewards.ts's), and which is shown. */
  renderGraphics(this: HUD) {
    const g = this.gfx, pane = this.root.querySelector('.start-gfx') as HTMLElement;
    const named = (label: string, hint = '') => `<span>${label}${hint ? `<small>${hint}</small>` : ''}</span>`;
    const row = (label: string, key: string, current: string | number | null, options: [string | number, string][], hint = '') =>
      `<div class="gfx-row">${named(label, hint)}<div class="gfx-opts">${options.map(([v, t]) => `<button data-k="${key}" data-v="${v}"${v === current ? ' class="on"' : ''}>${t}</button>`).join('')}</div></div>`;
    /** a slider and the number it is at. @param s what it sets (read where it is dragged, in the constructor) */
    const slide = (label: string, s: string, v: number, [least, most, step]: number[], said: string, hint = '') =>
      `<div class="gfx-row">${named(label, hint)}<div class="gfx-sens"><input type="range" class="gfx-range" data-s="${s}" min="${least}" max="${most}" step="${step}" value="${v}" aria-label="${label}"><b>${said}</b></div></div>`;
    const loud = (label: string, s: string, v: number, hint: string) => slide(label, s, Math.round(v * 100), [0, 100, 1], `${Math.round(v * 100)}%`, hint);
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
    const c = controls();
    const pages: Record<Exclude<SetTab, 'account'>, string> = {
      // (health, blood, food and water are symbols: whoever wants the numbers as well asks for them here)
      game:
        row('Language', 'lang', lang, LANGS.map(([c, name]) => [c, name]), 'The game, and what other players say in chat') +
        row('Status: exact figures', 'figures', figuresWanted() ? 1 : 0, [[0, 'Off'], [1, 'On']], 'The numbers beside health, blood, food and water') +
        (TOUCH ? '' : row('Full screen', 'full', fullWanted() ? 1 : 0, [[0, 'Off'], [1, 'On']], 'Fills the screen when you click in, and keeps Ctrl + W from closing the tab (Chrome and Edge)')),
      controls:
        `<h4 class="set-h">${TOUCH ? 'Look' : 'Mouse'}</h4>` +
        slide(TOUCH ? 'Look sensitivity' : 'Mouse sensitivity', 'sens', c.sens, [SENS.least, SENS.most, SENS.step], `${c.sens.toFixed(2)}×`) +
        slide('Sensitivity while aiming', 'aim', c.aim, [AIM.least, AIM.most, AIM.step], `${c.aim.toFixed(2)}×`, 'Through sights, a scope or binoculars: a multiple of the first') +
        `<h4 class="set-h">Controller</h4>` +
        row('Controller', 'pad', c.pad ? 1 : 0, [[0, 'Off'], [1, 'On']], 'A PlayStation or Xbox controller, its buttons as in Call of Duty') +
        (c.pad
          ? slide('Controller look speed', 'padSens', c.padSens, [PAD_SENS.least, PAD_SENS.most, PAD_SENS.step], `${c.padSens.toFixed(2)}×`) +
            row('Invert look', 'padInvert', c.padInvert ? 1 : 0, [[0, 'Off'], [1, 'On']], 'The right stick pushed up looks down') +
            this.padBinds.html(c)
          : ''),
      audio:
        loud('Master', 'volume', g.volume, 'Everything') +
        row('Your voice', 'voice', this.callVoice, VOICES.map((v, n) => [n, v.name]), 'What everybody hears you call out (hold T). Picked, it calls once') +
        `<h4 class="set-h">Mix</h4>` +
        GROUPS.map((id) => loud(MIX_ROWS[id][0], id, this.mix[id], MIX_ROWS[id][1])).join(''),
      video:
        row('Preset', 'preset', presetOf(g), (Object.keys(PRESETS) as PresetName[]).map((p) => [p, cap(p)])) +
        row('Resolution', 'scale', g.scale, SCALES.map((s) => [s, `${Math.round(s * 100)}%`])) +
        row('Anti-aliasing', 'msaa', g.msaa, MSAA.map((m) => [m, m ? `${m}×` : 'Off'])) +
        row('Ambient occlusion', 'ao', g.ao, AO_MODES.map((a) => [a, a === 'off' ? 'Off' : a === 'half' ? 'Standard' : 'High'])) +
        row('Shadows', 'shadows', g.shadows, LEVELS.map((l) => [l, cap(l)])) +
        row('Foliage', 'foliage', g.foliage, LEVELS.map((l) => [l, cap(l)])) +
        row('Grass', 'grass', g.grass ? 1 : 0, [[0, 'Off'], [1, 'On']]) +
        row('Draw distance', 'draw', g.draw, DRAWS.map((d) => [d, `${d} m`]), 'Nothing past it is drawn: the world closes in haze. Loot: 55 m') +
        row('Frame limit', 'fpsLimit', g.fpsLimit, FPS_LIMITS.map((f) => [f, f ? String(f) : 'Off'])) +
        `<div class="gfx-info">${this.gfxInfo()}</div>`,
    };
    for (const page of pane.querySelectorAll<HTMLElement>('.set-page')) {
      const id = page.dataset.set as SetTab;
      // (the keys are drawn into the controls' page by renderKeys, under its sliders: only the sliders are drawn here.
      // The account page is src/ui/rewards.ts's, and is never drawn over)
      if (id !== 'account') ((id === 'controls' ? page.querySelector('.set-rows') : page) as HTMLElement).innerHTML = pages[id];
      page.hidden = id !== this.tab;
    }
    for (const b of pane.querySelectorAll<HTMLButtonElement>('.set-tabs button')) {
      const on = b.dataset.set === this.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
  },
};
