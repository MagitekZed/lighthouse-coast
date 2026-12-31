/// <reference types="vite/client" />
// Render harness: jump to any state and look at it. Not part of the game build.
//   lc.go('night')          build a state from the real simulation
//   lc.run(3)               advance the simulation by seconds, drawing as it goes
//   lc.frame(n)             draw n frames without the simulation
//   lc.play(true)           run live
//   lc.renderer.quality.hold(3)  print at one grade, 0 finest to 4; null lets go
//   lc.coast('haar', 3, 'down')  a coast of a run, as it lies on that leg turned that way; ?coast=haar,3,down starts at it.
//                                Then its water, if it is not fair, and gifts, if any: ?coast=haar,4,down,rough,horn,siren. On the last leg a derelict sails too
//                                A twist or the last night of the watch may be named there too: ?coast=haar,3,down,badOil
//   lc.twist('badOil', 'haar')  that twist on a coast of the third leg; lc.last('storm')  a last coast on that last morning
//   lc.part(1)              by day, show only that part of a night that changes; no argument for all of it
//   lc.hour(1)              sail on until that part of the night begins
//   lc.her('home')          the Great Ship at the very end of her way in; lc.her('lost') on the rocks, with no time left
//   lc.morning('haar', 3)   a coast of the campaign on the morning of that night, with its uncharted water
//   await lc.wear('chart')  change the print; ?print=chart starts in it
import { PixiRenderer } from '../src/render/PixiRenderer';
import type { View } from '../src/app/view';
import { COLS, DAWN_TIME, DT, DUSK_TIME, FOUNDER, ROWS } from '../src/game/tuning';
import { hold, lash, lightLamps, newSession, place, quoteAt, rehearse, release, setDark, setCounter, setFacing, setLens, step, type Session } from '../src/game/session';
import type { GiftId } from '../src/game/gifts';
import { pickLamp } from '../src/game/night';
import { CAMPAIGN, LONG_WATCH } from '../src/game/maps/index';
import { asLast, drawLeg, planOf, RUN_LEGS, runCoast, withDerelict } from '../src/game/maps/run';
import { CALDER } from '../src/game/maps/calder';
import { rng } from '../src/game/rng';
import { LAST_IDS, TWIST_IDS } from '../src/game/twists';
import type { BuildKind, Flip, LastId, LensKind, MapDef, Ship, TwistId, Vec2, WaterId, Weather } from '../src/game/types';
import { laneAt, worksAt } from '../src/game/world';
import { wearing } from './wearing';

const coast: MapDef = {
  id: 'harness', name: 'Harness', blurb: '',
  land: [
    [{ x: -10, y: -10 }, { x: 1610, y: -10 }, { x: 1610, y: 330 }, { x: 1480, y: 300 }, { x: 1300, y: 210 }, { x: 1090, y: 230 }, { x: 980, y: 380 }, { x: 860, y: 400 }, { x: 770, y: 270 }, { x: 540, y: 210 }, { x: 260, y: 280 }, { x: 120, y: 190 }, { x: -10, y: 220 }],
    [{ x: 380, y: 1010 }, { x: 470, y: 850 }, { x: 740, y: 790 }, { x: 980, y: 850 }, { x: 1120, y: 1010 }],
    [{ x: 1290, y: 700 }, { x: 1400, y: 670 }, { x: 1450, y: 760 }, { x: 1370, y: 830 }, { x: 1280, y: 790 }],
  ],
  ridges: [
    [{ x: 560, y: 50 }, { x: 770, y: 70 }, { x: 790, y: 190 }, { x: 610, y: 165 }],
    [{ x: 880, y: 250 }, { x: 960, y: 260 }, { x: 950, y: 350 }, { x: 870, y: 350 }],
    [{ x: 620, y: 880 }, { x: 800, y: 855 }, { x: 880, y: 940 }, { x: 640, y: 960 }],
  ],
  meadows: [[{ x: 1030, y: 40 }, { x: 1290, y: 30 }, { x: 1300, y: 160 }, { x: 1040, y: 170 }]],
  reefs: [{ x: 640, y: 660, r: 34 }, { x: 690, y: 676, r: 22 }, { x: 1150, y: 560, r: 32 }, { x: 330, y: 470, r: 26 }],
  // One beside rocks and one across the way in, where a bell is worth having, and one out of everybody's way.
  banks: [
    { x: 540, y: 670, r: 46 }, { x: 590, y: 700, r: 34 }, { x: 960, y: 610, r: 50 }, { x: 1020, y: 596, r: 42 }, { x: 1072, y: 604, r: 28 },
    { x: 180, y: 690, r: 54 }, { x: 240, y: 712, r: 40 },
  ],
  harbour: { col: 37, row: 6 },
  lanes: [
    { name: 'The Approach', points: [{ x: 0, y: 600 }, { x: 420, y: 560 }, { x: 860, y: 530 }, { x: 1220, y: 460 }, { x: 1478, y: 306 }] },
    { name: 'South Channel', points: [{ x: 0, y: 860 }, { x: 260, y: 800 }, { x: 560, y: 740 }, { x: 1000, y: 700 }, { x: 1230, y: 560 }, { x: 1380, y: 420 }, { x: 1484, y: 306 }] },
  ],
  nights: ['clear', 'fog', 'gale'].map((weather) => ({
    ships: [
      { lane: 0, kind: 'sloop' as const, count: 5 }, { lane: 0, kind: 'freighter' as const, count: 3 },
      { lane: 1, kind: 'packet' as const, count: 5 },
    ],
    currentDir: 1.35, currentSpeed: 13, weather: weather as Weather,
  })),
  startOil: 400, stipend: 10, lives: 5, unlocks: ['lamp', 'mirror', 'buoy', 'field', 'twin', 'long'], steadyLamps: 2,
  labels: [
    { text: 'The Approach', x: 250, y: 660, kind: 'water' }, { text: 'Gull Head', x: 330, y: 160, kind: 'land' },
    { text: 'South Channel', x: 1050, y: 790, kind: 'water', size: 22 }, { text: 'Hob', x: 1362, y: 730, kind: 'land', size: 15 },
    { text: 'St Brannoc', x: 560, y: 925, kind: 'land', size: 17 },
  ],
  hints: [],
};

/** The same water, with a ship on it that nobody steers, over and over. */
const haunted: MapDef = {
  ...coast, id: 'harness-derelict',
  nights: [{ ...coast.nights[0]!, ships: [{ lane: 0, kind: 'derelict', count: 5 }, { lane: 0, kind: 'freighter', count: 1 }, { lane: 1, kind: 'derelict', count: 4 }, { lane: 1, kind: 'packet', count: 2 }] }],
};

const view: View = {
  screen: 'play', tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null, reach: null,
  paused: false, speed: 1, settings: { music: 0, effects: 0, reducedMotion: false, dimLight: false }, run: null, count: 0, unsaved: false,
};
const renderer = new PixiRenderer();
const wear = wearing((theme) => renderer.wear(theme));
let s: Session;

const put = (kind: BuildKind, col: number, row: number, facing = 0, lens: LensKind = 'standard'): number => {
  const id = place(s, kind, { col, row }, facing)?.id ?? -1;
  if (lens !== 'standard') setLens(s, id, lens);
  return id;
};

/** `gifts`: as on a later coast of a run, which arrives with them. */
function fresh(built = true, weather = 0, map: MapDef = coast, gifts: readonly GiftId[] = []): void {
  s = newSession({ ...map, nights: map.nights.slice(weather), ...(gifts.length > 0 && { run: { leg: 1, from: map.id, water: 'fair' as const, seed: 1, crew: [], pledge: null, ...map.run, gifts } }) });
  Object.assign(view, { part: null, tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null, reach: null, paused: false });
  if (!built) return;
  put('lamp', 8, 5, 1.2);
  put('lamp', 20, 6, 2.4, 'long');
  put('lamp', 13, 23, 4.6, 'twin');
  put('lamp', 34, 18, 3.6);
  put('mirror', 24, 6, 1.9);
  put('buoy', 25, 15);
  put('field', 28, 2);
  put('field', 29, 2);
  put('field', 29, 3);
}
/** `built`: what stands there, as lamps on their cells. */
function morning(id: string, night: number, ...built: readonly (readonly [col: number, row: number, facing: number])[]): void {
  const map = CAMPAIGN.find((m) => m.id === id)!;
  fresh(false, 0, map);
  s = newSession({ ...map, opensAtNight: false }, undefined, { ...s.dayStart, nightIndex: night - 1, oil: 200 });
  for (const [col, row, facing] of built) put('lamp', col, row, facing);
}
/** The Long Gallery with its light passed from ledge to ledge. */
function gallery(): void {
  fresh(false, 0, { ...CAMPAIGN.find((m) => m.id === 'long-gallery')!, startOil: 200 });
  put('lamp', 32, 15, 4.05);
  put('mirror', 25, 14, -2.64);
  put('mirror', 18, 7, 2.05);
}
/** The same coast with gifts, and the lamp it is about. */
const given = (...gifts: GiftId[]): void => fresh(true, 0, coast, gifts);
function ghost(kind: BuildKind, col: number, row: number, facing: number, aiming: boolean): void {
  const cell = { col, row };
  const quote = quoteAt(s, kind, cell);
  view.tool = kind;
  view.ghost = {
    kind, cell, ...worksAt(kind, cell), facing, quote, aiming,
    forecast: quote.refusal ? null : rehearse(s, kind, cell, facing),
  };
}
function run(seconds: number, draw = true): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(s, DT);
    if (s.night) {
      if (draw) renderer.events(s.night.events, s);
      s.night.events.length = 0;
      view.reach = view.pointer ? pickLamp(s.world, s.night, view.pointer) : null;
    }
    if (draw && i % 2 === 0) renderer.draw(s, view, 1, DT * 2);
  }
}
function frame(n = 1): void {
  for (let i = 0; i < n; i++) renderer.draw(s, view, 1, 1 / 60);
}
function toNight(seconds: number): void {
  frame();
  lightLamps(s);
  run(DUSK_TIME + seconds - 8, false);
  run(8);
}
/** Send a lamp's light somewhere for a while, as the keeper would. */
function point(p: Vec2, seconds: number, lamp?: number): void {
  view.pointer = p;
  hold(s, p, lamp);
  run(seconds);
}
function letGo(): void {
  release(s);
  view.pointer = null;
}
function until(test: () => boolean, max = 200): void {
  for (let i = 0; i < max * 4 && !test(); i++) run(0.25);
}

const states: Record<string, () => void> = {
  empty: () => fresh(false),
  day: () => fresh(),
  select: () => { fresh(); view.selected = s.buildings[1]!.id; view.hover = s.buildings[3]!.id; },
  ghost: () => { fresh(); ghost('lamp', 30, 4, 2.2, true); },
  refused: () => { fresh(); ghost('lamp', 16, 3, 0, false); },
  field: () => { fresh(); ghost('field', 28, 3, 0, false); },
  buoy: () => { fresh(); ghost('buoy', 18, 15, 0, false); },
  dusk: () => { fresh(); frame(); lightLamps(s); run(1.6); },
  night: () => { fresh(); toNight(38); },
  hold: () => { fresh(); toNight(30); view.pointer = { x: 700, y: 560 }; hold(s, view.pointer); run(1.6); },
  aim: () => { fresh(); toNight(30); view.pointer = { x: 700, y: 560 }; run(0.1); },
  blocked: () => { fresh(true); s.buildings = s.buildings.filter((b) => b.id === 2); toNight(10); view.pointer = { x: 1010, y: 460 }; run(0.1); },
  aground: () => { fresh(false); toNight(10); until(() => s.night!.ships.some((x) => x.state === 'aground')); run(5); },
  foundered: () => { fresh(false); toNight(10); until(() => s.night!.wrecks.length > 0); run(0.1); },
  fog: () => { fresh(true, 1); frame(200); toNight(38); },
  fogday: () => { fresh(true, 1); frame(300); },
  gale: () => { fresh(true, 2); toNight(38); },
  derelict: () => { fresh(true, 0, haunted); toNight(38); },
  // Until one of them knows her course and another has lost hers.
  derelicts: () => {
    fresh(true, 0, haunted);
    toNight(20);
    const those = (test: (x: { fix: number }) => boolean): boolean => s.night!.ships.some((x) => x.kind === 'derelict' && x.state === 'sailing' && test(x));
    until(() => those((x) => x.fix > 1) && those((x) => x.fix === 0));
  },
  'derelict-aground': () => { fresh(false, 0, haunted); toNight(10); until(() => s.night!.ships.some((x) => x.kind === 'derelict' && x.state === 'aground')); run(5); },
  dawn: () => { fresh(); toNight(38); s.phase = 'dawn'; s.phaseT = 0; run(1.2); },
  dawned: () => { fresh(); toNight(38); s.phase = 'dawn'; s.phaseT = 0; run(DAWN_TIME + 1); },
  // What each gift adds to the chart, by day and by night.
  pair: () => { given('pair'); setFacing(s, 4, 1.2 + Math.PI); view.selected = 1; },
  pairing: () => { given('pair'); ghost('lamp', 30, 4, 1.2 + Math.PI, true); },
  counter: () => { given('counter'); setCounter(s, 2, true); setCounter(s, 4, true); view.selected = 2; },
  glass: () => { given('glass'); view.selected = 1; },
  burning: () => { given('glass'); toNight(20); point({ x: 900, y: 660 }, 1.6, 1); },
  grasping: () => { given('glass'); toNight(20); view.pointer = { x: 1000, y: 460 }; run(0.1); },
  blind: () => given('blind'),
  blinded: () => { given('blind'); frame(); lightLamps(s); run(1.6); },
  lashed: () => { given('lash'); toNight(20); point({ x: 700, y: 560 }, 1.6); lash(s); view.pointer = null; run(2); },
  retied: () => { given('lash'); toNight(20); point({ x: 700, y: 560 }, 1.6, 2); lash(s); point({ x: 1100, y: 640 }, 1, 4); },
  mirror: () => { given('afterglow'); toNight(20); point(s.buildings[4]!, 1.6, 2); },
  afterglow: () => { given('afterglow'); toNight(20); point(s.buildings[4]!, 1.6, 2); letGo(); until(() => !s.night!.emitters.at(-1)!.struck, 4); run(0.5); },
  embers: () => { states['afterglow']!(); run(1.7); },
  bell: () => { given('bells'); view.selected = 6; },
  bells: () => { given('bells'); toNight(20); point(s.buildings[5]!, 1.6, 4); letGo(); run(1); },
  crossed: () => {
    given('bearings');
    toNight(10);
    until(() => s.night!.ships.some((x) => x.crossed && x.state === 'sailing'));
    run(0.15);
  },
  hall: () => {
    given('hall', 'afterglow');
    setFacing(s, 5, -0.16);
    put('mirror', 30, 5, 0);
    put('mirror', 34, 5, 2.4);
    toNight(20);
    point(s.buildings[4]!, 1.6, 2);
  },
  // The first two lamps have fields beside them, and the third stands alone.
  fields: () => { fresh(false, 0, coast, ['fields']); put('field', 28, 3); put('field', 30, 1); put('lamp', 27, 4, 1.2); put('lamp', 31, 2, 3); put('lamp', 20, 6, 2.4); view.selected = 1; },
  feeding: () => { states['fields']!(); view.selected = null; ghost('lamp', 29, 4, 2, true); },
  fieldnight: () => { states['fields']!(); view.selected = null; toNight(20); },
  horn: () => { given('horn'); run(8.6); },
  hornrings: () => { given('horn'); run(9.6); },
  hornquiet: () => { given('horn'); run(6); },
  hornnight: () => { given('horn'); toNight(24.7); },
  hornedge: () => { given('horn'); toNight(25.5); },
  minding: () => { given('two'); toNight(20); const ship = s.night!.ships.find((x) => x.state === 'sailing')!; for (let i = 0; i < 100; i++) { hold(s, ship); run(DT); } letGo(); run(1.6); },
  mindinground: () => { fresh(false, 0, coast, ['two']); put('lamp', 13, 23, 4.6); toNight(10); until(() => s.night!.ships.some((x) => x.state === 'aground' && x.s < 900)); const ship = s.night!.ships.find((x) => x.state === 'aground')!; for (let i = 0; i < 100; i++) { hold(s, ship); run(DT); } letGo(); run(0.8); },
  siren: () => { fresh(true, 2, coast, ['siren']); toNight(38); },
  greatday: () => { fresh(false, 0, coast, ['great']); view.selected = put('lamp', 20, 6, 2); },
  great: () => { fresh(false, 0, coast, ['great']); put('lamp', 20, 6, 2); put('mirror', 24, 6, 1.9); toNight(21); },
  greathold: () => { states['great']!(); point({ x: 640, y: 740 }, 2.4); },
  gallery: () => { gallery(); },
  'gallery-night': () => { gallery(); toNight(26); },
  // Charted water, with ships in trouble on it and without, beside a channel that opens tonight.
  uncharted: () => { morning('two-clocks', 3); },
  'uncharted-held': () => { morning('two-clocks', 3, [21, 8, 1.2], [21, 11, 1.2 + Math.PI]); },
  'uncharted-dusk': () => { states['uncharted']!(); frame(); lightLamps(s); run(1.2); },
  first: () => { fresh(false, 0, CAMPAIGN[0]!); run(DUSK_TIME + 14); },
  // Flat water: a beam passing over it, and led by a light in the hand; then by day, with the lamp it lies by selected, and that lamp left dark.
  flat: () => { fresh(false, 0, CALDER); toNight(15.9); },
  flatled: () => { fresh(false, 0, CALDER); toNight(12); point({ x: 560, y: 470 }, 3); },
  flatday: () => { fresh(false, 0, CALDER); view.selected = 1; },
  flatdark: () => { fresh(false, 0, CALDER); view.selected = 1; setDark(s, 1, true); },
};

for (const map of [...CAMPAIGN, LONG_WATCH, CALDER]) {
  states[map.id] = () => fresh(false, Math.max(0, Math.min(2, map.nights.length - 1)), { ...map, opensAtNight: false });
}

type More = WaterId | GiftId | TwistId | LastId;
/** A coast of a run on the last morning there, with a few lighthouses that would do it some good. */
function coastOf(id: string, no: number, flip: Flip = 'plain', ...more: More[]): void {
  const water = (['fair', 'rough', 'uncharted'] as const).find((x) => more.includes(x)) ?? 'fair';
  const twist = TWIST_IDS.find((x) => more.includes(x));
  const ending = LAST_IDS.find((x) => more.includes(x));
  const gifts = more.filter((x): x is GiftId => ![water, twist, ending].includes(x as WaterId));
  const leg = no - 1;
  const plan = planOf({ coast: id, leg });
  const plain = { ...drawLeg(plan, leg, water, rng(1), flip), ...(twist && { twist }) };
  const drawn = ending ? asLast(plain, ending) : plain;
  const last = leg === RUN_LEGS.length - 1;
  fresh(false, plan.nights.length - 1, runCoast(last ? withDerelict(drawn) : drawn, 200, [], { seed: 1, gifts, crew: [], pledge: null, ...(last && { letGo: true as const }) }), gifts);
  if (s.rules.fieldLights) for (const k of [...s.world.meadowCells].slice(0, 3)) put('field', k % COLS, Math.floor(k / COLS));
  const lanes = s.world.lanes.flatMap((l) => l.points);
  for (let k = 0; k < COLS * ROWS && s.buildings.filter((b) => b.kind === 'lamp').length < 4; k += 3) {
    const cell = { col: k % COLS, row: Math.floor(k / COLS) };
    const { x, y } = worksAt('lamp', cell);
    const near = lanes.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b));
    if (Math.hypot(near.x - x, near.y - y) > 200 || s.buildings.some((b) => b.kind === 'lamp' && Math.hypot(b.x - x, b.y - y) < 260)) continue;
    if (!quoteAt(s, 'lamp', cell).refusal) put('lamp', cell.col, cell.row, Math.atan2(near.y - y, near.x - x));
  }
}

let live = false;
let last = 0;
function loop(now: number): void {
  if (!live) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  run(dt);
  requestAnimationFrame(loop);
}

const lc = {
  states: Object.keys(states), view, renderer, run, frame, release: () => release(s), session: () => s,
  go(name: string): string {
    states[name]!();
    frame(s.phase === 'day' ? 40 : 2);
    return `${name}: ${s.phase} ${s.phaseT.toFixed(1)}`;
  },
  coast(id: string, no: number, flip?: Flip, ...more: More[]): void { coastOf(id, no, flip, ...more); frame(40); },
  twist(id: TwistId, on = 'haar', flip?: Flip, ...more: More[]): void { coastOf(on, 3, flip, id, ...more); frame(40); },
  last(id: LastId, on = RUN_LEGS.at(-1)![0]!.chart.id, flip?: Flip, ...more: More[]): void { coastOf(on, RUN_LEGS.length, flip, id, ...more); frame(40); },
  part(i?: number): void { view.part = i ?? null; frame(60); },
  hour(i: number): void {
    if (s.phase === 'day') toNight(1);
    until(() => s.night!.hour >= i || s.phase !== 'night');
  },
  her(how: 'home' | 'lost', on?: string, flip?: Flip): void {
    this.last('ship', on, flip);
    toNight(1);
    const her = (): Ship | undefined => s.night!.ships.find((x) => x.kind === 'liner');
    until(() => her() !== undefined);
    const ship = her()!;
    const lane = s.world.lanes[ship.lane]!;
    if (how === 'home') Object.assign(ship, { s: lane.length - 40, offX: 0, offY: 0, fix: 9 });
    else {
      const { x, y } = laneAt(lane, lane.length * 0.55);
      Object.assign(ship, { state: 'aground', x, y, px: x, py: y, groundT: FOUNDER - 0.1, refloatT: 0 });
    }
    s.night!.emitters.forEach((e) => { if (how === 'lost') e.on = false; });
    until(() => s.night!.liner !== undefined || s.phase !== 'night', 20);
  },
  ghost, put, toNight, until,
  /** Magnify around a world point; no arguments to go back. */
  look(x?: number, y = 0, scale = 3): void {
    const app = document.querySelector<HTMLElement>('#app')!;
    if (x === undefined) { app.style.transform = ''; return; }
    const p = renderer.toScreen({ x, y });
    app.style.transformOrigin = '0 0';
    app.style.transform = `translate(${innerWidth / 2 - p.x * scale}px,${innerHeight / 2 - p.y * scale}px) scale(${scale})`;
  },
  wear,
  play(on: boolean): void {
    live = on;
    last = performance.now();
    if (on) requestAnimationFrame(loop);
  },
  /** Mean CPU ms per draw, and per draw with the GPU made to finish. */
  bench(n = 120): { cpu: number; total: number } {
    const gl = (document.querySelector('#app canvas') as HTMLCanvasElement).getContext('webgl2')!;
    const px = new Uint8Array(4);
    let cpu = 0;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      step(s, DT);
      const t = performance.now();
      renderer.draw(s, view, 1, DT);
      cpu += performance.now() - t;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    return { cpu: cpu / n, total: (performance.now() - t0) / n };
  },
};
// Edits elsewhere must not wipe the state being looked at; reload by hand instead.
import.meta.hot?.on('vite:beforeFullReload', () => { throw new Error('harness: reload held'); });

declare global { interface Window { lc: typeof lc } }

const t0 = performance.now();
await renderer.init(document.querySelector<HTMLElement>('#app')!);
await wear();
for (const name of lc.states) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => { lc.go(name); lc.play(true); };
  document.querySelector('#bar')!.append(b);
}
if (location.hash.includes('bare')) document.body.classList.add('bare');
window.lc = lc;
const t1 = performance.now();
const asked = new URLSearchParams(location.search);
const [id, no, flip, ...more] = (asked.get('coast') ?? '').split(',');
if (id) lc.coast(id, Number(no), flip as Flip | undefined, ...more as More[]); else lc.go('day');
if (asked.has('night')) { toNight(Number(asked.get('night'))); frame(2); }
console.log(`init ${Math.round(t1 - t0)} ms, first state ${Math.round(performance.now() - t1)} ms, page ${Math.round(performance.now())} ms`);
