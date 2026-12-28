// The game's screens, one address each, over a still of the world (2026-12-27: every screen to be judged and polished
// without the world, the graphics card or a server). The same picture every time: nothing here is by chance or by clock.
//
//   tools/screens.html?ui=play       the HUD as it is in play, a gun in the hands (&hurt=1 bleeding and hit, &ride=1 at a
//                                    wheel, &aim=1 through a scope, &chat=1 the chat open)
//            ?ui=menu|pause          the way in, and the pause       ?ui=queue   in line for a full server
//            ?ui=loading             the loading screen              ?ui=dead    killed, two beds to wake in
//            ?ui=map                 the map opened (makes the world: a few seconds more)
//            ?ui=menumap             the menu's map sheet            ?ui=howto   How to play
//            ?ui=set&page=video      Settings on a page of it (controls, audio, video, game, account)
//            ?ui=keypad ?ui=shop ?ui=store ?ui=guide ?ui=emotes ?ui=updates ?ui=fatal
//   and those of src/dev/sandbox-inventory.ts: ?ui=inventory&kit=heavy, &tab=craft, &open=rack, ?ui=wheel, ...
//   &bg=desert|snow|woods|dark       what is behind them             &touch=1   as a phone has it     &lang=de  a language
//
// All of them in one go, before and after: scripts/screens.mjs.

import { HUD, type HotbarEntry } from '../ui/hud';
import { ITEMS, makeItem } from '../sim/items';
import { freshVitals } from '../game/player';
import type { World } from '../world/worldgen';
import type { MenuSpot } from '../ui/hud';

type Frame = Parameters<HUD['update']>[0];

/** what the game says to the HUD in a quiet moment, a rifle in the hands */
const quiet = (hotbar: HotbarEntry[]): Frame => ({
  dt: 1 / 60, vitals: { ...freshVitals(), health: 86, energy: 71, water: 44, stamina: 100 }, drip: false, winded: false, boost: 0,
  prompt: null, acts: null, keys: null, stance: 'stand', touch: false, mark: null,
  weapon: { name: 'AK-74', ammo: { loaded: 24, reserve: 57, cap: 30, mags: 2 }, action: null, mode: 'auto', zero: 100 },
  glass: false, aiming: false, spread: 0.022, lag: [0, 0], arms: 1, ride: null, scoped: false, range: undefined, zoom: null, breath: null,
  hitMarker: 0, kill: false, head: false, hurt: 0, bleed: null, lowBlood: null, gas: null, fire: null,
  heading: 62, bearing: true, clock: '14:32', progress: null, hotbar, fps: 144, ping: 38, dead: false, deadText: '', hidden: false,
});

const KEYS: Frame['keys'] = {
  mode: 'gun', own: 6,
  rows: [
    { keys: [], text: 'Fire', mouse: 'l' }, { keys: [], text: 'Aim', mouse: 'r' }, { keys: ['R'], text: 'Reload' }, { keys: ['B'], text: 'Semi' },
    { keys: ['I'], text: 'Look it over' }, { keys: ['X'], text: 'Empty hands' }, { keys: ['Tab'], text: 'Inventory' }, { keys: ['M'], text: 'Map' },
    { keys: ['C'], text: 'Crouch' }, { keys: ['T'], text: 'Call out' },
  ],
};

/** the world, made once, for the screens that show it */
let made: Promise<World> | null = null;
const theWorld = () => (made ??= (async () => (await import('../world/caves-carved')).withCaves((await import('../world/worldgen')).generateWorld()))());

/** the screen `name`, drawn into `ui`; false where it is none of these */
export async function gameScreen(name: string, q: URLSearchParams, icons: Record<string, string>, hot: HotbarEntry[], ui: HTMLElement): Promise<boolean> {
  const touch = q.get('touch') === '1';
  if (name === 'loading') {
    // (the page's own markup, from the page itself: it is written nowhere else)
    const page = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html');
    const el = document.importNode(page.getElementById('loading')!, true);
    document.body.appendChild(el);
    const { LoadingScreen } = await import('../ui/loading-screen'), { hangSign } = await import('../ui/loading-sign');
    const load = new LoadingScreen(el);
    load.stage('props 31/64');
    (await hangSign(el, { t: 6 }))?.say({ at: Number(q.get('at') ?? 0.6), torch: null });
    // (its lines are drawn by lot: one of each held, and every loop stopped at the same moment)
    await new Promise((r) => setTimeout(r, 1700));
    load.stop();
    el.querySelector('.load-label')!.textContent = 'Seating the rocks…';
    Object.assign(el.querySelector('.load-tip span') as HTMLElement, { textContent: 'Crouch near the infected. They see what is in front of them and hear a run.' }).style.opacity = '1';
    for (const a of document.getAnimations()) (a.pause(), (a.currentTime = 5200));
    return true;
  }
  if (name === 'store') {
    const { openStore } = await import('../ui/store/panel');
    await openStore();
    await new Promise((r) => setTimeout(r, 400));
    return true;
  }
  const known = ['play', 'menu', 'pause', 'queue', 'dead', 'map', 'menumap', 'howto', 'set', 'keypad', 'shop', 'guide', 'emotes', 'updates', 'fatal'];
  if (!known.includes(name)) return false;

  const hud = new HUD(icons);
  (window as unknown as { hud: HUD }).hud = hud;
  const s = quiet(hot);
  if (touch) {
    s.touch = true;
    const { TouchControls } = await import('../ui/touch');
    const none = new Proxy({}, { get: () => () => undefined });
    const tc = new TouchControls(none as never, none as never);
    tc.update(name === 'play', false, true, { g: 'Fuel', aiming: false, lamp: true, lit: false, talk: true });
  }
  // (the corner's map, as the game has it: only where it is what is looked at, for the world is seconds to make)
  const corner = async () => {
    const { Minimap } = await import('../ui/minimap'), { assets } = await import('../core/assets');
    const world = await theWorld(), mm = new Minimap(world);
    hud.root.insertBefore(mm.root, hud.root.firstChild);
    assets.up();
    await Promise.race([mm.painted, new Promise((r) => setTimeout(r, 15000))]);
    mm.update(40, 60, 0.6);
    return { world, mm };
  };

  if (name === 'play') {
    if (q.get('map') !== '0') await corner();
    s.keys = KEYS;
    s.prompt = '<kbd>F</kbd> Take AK magazine <small>12 rounds</small>';
    s.mark = [0.515, 0.505];
    hud.setNet('server');
    if (q.get('offline')) hud.setOffline(true);
    else hud.setOnline(12, 60);
    hud.setBoard([['Kasia', 14, 6], ['Orlov', 11, 4, 1], ['Mira', 9, 4], ['Tomasz', 7, 2], ['Yuri', 6, 1]], 7, [3, 1], 'Wanderer');
    hud.setTags([{ name: 'Orlov', clock: '12:40' }]);
    const { Party } = await import('../game/party'), { Scene } = await import('three');
    if (q.get('party')) new Party(new Scene()).set([{ id: 2, name: 'Mira' }, { id: 3, name: 'Tomasz' }, { id: null, name: 'Yuri' }], 1);
    hud.feed('Kasia killed Yuri · AK-74 · 142 m');
    hud.feed('Wanderer killed Orlov · Colt 1911 · 18 m', true);
    hud.note('Your magazine is full', 'info');
    hud.note('Supply drop near Pokrov: there for 10 min, marked on the map (M)', 'good');
    hud.chatLine('global', 'Mira', 'anyone near the quarry?');
    hud.chatLine('near', 'Tomasz', 'friendly, not armed', 'mod');
    hud.chatLine('system', '', 'Kasia cashed in a dog tag');
    if (q.get('chat')) hud.openChat();
    if (q.get('hurt')) {
      Object.assign(s.vitals, { health: 27, blood: 3900, bleeding: true, bleed: 14, energy: 18, water: 7, stamina: 22, broken: true });
      s.bleed = { rate: 14, left: 60, hint: '<kbd>4</kbd> Bandage the wound' };
      s.hurt = 0.5;
      s.hitMarker = 1;
      s.progress = { label: 'Bandaging', t: 0.62 };
      s.arms = 0.4;
      hud.hitFrom(1.1);
      hud.zone(18, 2);
    }
    if (q.get('ride')) Object.assign(s, { weapon: null, keys: null, prompt: null, mark: null, stance: null, ride: { kmh: 64, fuel: 0.55, hp: 0.32, driver: true, seats: [{ name: 'Driver', who: 'Wanderer', me: true }, { name: 'Front', who: 'Kasia', me: false }, { name: 'Back left', who: null, me: false }] } });
    if (q.get('aim')) Object.assign(s, { scoped: true, aiming: true, reticle: 'mildot', range: 412, zoom: 6, breath: 0.7, prompt: null, mark: null });
    if (q.get('area')) hud.area('Pokrov');
    for (let i = 0; i < 30; i++) hud.update({ ...s, dt: 0.1 });
    // (the flash of a hit, the arc and the lines that fade are held where they are)
    for (const a of document.getAnimations()) (a.pause(), (a.currentTime = 160));
    return true;
  }
  if (name === 'dead') {
    s.dead = true;
    s.keys = null;
    s.deadText = 'Killed by Kasia with AK-74, 142 m away, in the head. Your body and gear are where you fell.';
    const { SpawnMap } = await import('../ui/spawn-map'), { ReportForm } = await import('../ui/report');
    const world = await theWorld(), { BigMap } = await import('../ui/bigmap');
    const map = new BigMap(world, [], [], [], () => ({ jeeps: [], wells: [], traders: [], drops: [], pings: [] }));
    ui.appendChild(map.root);
    const beds = new SpawnMap((g, W, H, x, z, k) => map.paintSheet(g, W, H, x, z, k)), btn = hud.root.querySelector('.hud-dead .dead-btn')!;
    btn.before(beds.root);
    btn.after(new ReportForm(() => true).root);
    for (let i = 0; i < 4; i++) hud.update(s);
    // (the sheet is painted a piece at a time: drawn until it stands)
    for (let i = 0; i < 40; i++) {
      beds.draw([{ key: '1:1', x: -180, z: 90, name: 'Bed', ready: true, state: 'Ready · 2 left' }, { key: '1:2', x: 260, z: -240, name: 'Sleeping bag', ready: false, state: '3:20' }], { x: 40, z: 60 });
      await new Promise((r) => setTimeout(r, 100));
    }
    return true;
  }
  if (name === 'fatal') {
    hud.fatal('The server closed the connection: this page is of an older version. Reload to go on.');
    return true;
  }
  if (name === 'keypad') {
    s.keys = KEYS;
    hud.update(s);
    const { Keypad } = await import('../ui/keypad');
    const pad = new Keypad();
    if (!pad.el.isConnected) ui.appendChild(pad.el);
    pad.open({ title: 'Code lock', status: 'Locked · 2 people know its code', code: 'Enter its code', actions: [{ id: 'a', label: 'Change the code' }, { id: 'b', label: 'Unlock' }] });
    if (!pad.el.isConnected) document.body.appendChild(pad.el);
    return true;
  }
  if (name === 'shop') {
    const { ShopUI } = await import('../ui/shop'), { STALLS } = await import('../sim/camp');
    const stall = Object.values(STALLS)[0], wares = ['beans', 'bandage', 'colt', 'flask'].filter((id) => ITEMS[id]).map((id, i) => ({ item: makeItem(id), pays: [4, 6, 38, 5][i] }));
    const shop = new ShopUI({
      stall: () => stall as never, scrap: () => 128, wares: () => wares, soldLeft: () => 340,
      stock: () => stall.sells.slice(0, 9).map((x, i) => ({ id: x.id, n: x.n ?? 1, price: x.price, left: i === 2 ? 0 : 3 })),
      jobs: () => [{ id: 'a', text: 'Bring 4 cans of beans', n: 4, have: 4, pays: 30, paid: false }, { id: 'b', text: 'Kill 6 of the infected', n: 6, have: 2, pays: 45, paid: false }, { id: 'c', text: 'Bring a toolbox', n: 1, have: 1, pays: 25, paid: true }],
      icon: (id: string) => icons[id], buy: () => null, sell: () => null, handIn: () => null, closed: () => {},
    } as never);
    (shop as unknown as { open(): void }).open();
    return true;
  }

  // ---- the way in, and what opens from it
  // (behind the menu the game puts the HUD away)
  hud.update({ ...s, weapon: null, hotbar: [], keys: null, stance: null, heading: null, hidden: true });
  hud.setName('Wanderer');
  hud.setLive(true);
  hud.menuScene('New · Two hunters cross the pass', 0);
  if (name === 'queue') {
    hud.showStart(true, false, 'In line');
    hud.setQueue({ pos: 3, of: 9, max: 60 });
  } else hud.showStart(true, name === 'pause' || (name === 'set' && q.get('paused') === '1'), '');
  await new Promise((r) => setTimeout(r, 500));
  if (name === 'menumap') {
    const { world, mm } = await corner();
    const spots: MenuSpot[] = world.pois.slice(1, 16).map((p, i) => ({ x: p.x, z: p.z, name: p.name, tip: 'A house, a barn and a shed. Something to fight with is always left here.', kind: (['town', 'police', 'army', 'site', 'trader'] as const)[i % 5], label: i % 3 === 0, tier: ((i % 5) + 1) as 1, finds: 'Pistols and 9 mm' }));
    hud.setMenuMap(mm.poster(), 2048, spots, []);
    mm.root.remove();
    (hud as unknown as { sheet(t: string): void }).sheet('map');
    hud.root.querySelector<HTMLElement>('.mm-spot')?.click();
  }
  if (name === 'howto') hud.howTo(true);
  if (name === 'emotes') hud.emotes.toggle(true);
  if (name === 'updates') hud.root.querySelector<HTMLElement>('.sm-news.shut header button')?.click();
  if (name === 'guide') {
    const { Guide } = await import('../ui/guide');
    new Guide().open(+(q.get('step') ?? 0));
  }
  if (name === 'set') {
    const page = q.get('page') ?? 'controls';
    if (page === 'account') {
      const { RewardsModal } = await import('../ui/rewards');
      new RewardsModal(hud.accountPane(), () => 'Wanderer', () => {}, true);
    }
    const { loadGraphics } = await import('../core/settings');
    hud.bindGraphics(loadGraphics(), () => {}, () => 'ANGLE (NVIDIA) · 2560 × 1440');
    (hud as unknown as { renderKeys(): void }).renderKeys();
    hud.root.querySelector<HTMLButtonElement>('.start-tabs button[data-tab="gfx"]')?.click();
    hud.root.querySelector<HTMLButtonElement>(`.set-tabs button[data-set="${page}"]`)?.click();
  }
  if (name === 'map') {
    hud.showStart(false);
    const { world, mm } = await corner(), { BigMap } = await import('../ui/bigmap');
    const spots: MenuSpot[] = world.pois.slice(1).map((p, i) => ({ x: p.x, z: p.z, name: p.name, tip: 'A house, a barn and a shed.', kind: (['town', 'police', 'army', 'site', 'trader'] as const)[i % 5], label: i % 2 === 0, tier: ((i % 5) + 1) as 1, finds: 'Pistols and 9 mm' }));
    const points = world.buildings.map((b, i) => ({ x: b.x, z: b.z, tier: ((i % 4) + 1) as 1, usage: ['Village'], building: b.id }));
    const map = new BigMap(world, points as never, spots, [], () => mm.live);
    ui.appendChild(map.root);
    map.show(40, 60);
    for (let i = 0; i < 60; i++) {
      map.update(40, 60 + (i % 2), 0.6);
      await new Promise((r) => setTimeout(r, 80));
    }
    return true;
  }
  await new Promise((r) => setTimeout(r, 900));
  return true;
}
