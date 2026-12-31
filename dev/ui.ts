// UI harness: every state of the interface over a flat stand-in chart, on a real session.
// Pick a state from the list or the hash (dev/ui.html#dawn-gifts), and a print with ?print=chart.
// window.frame(n) renders on demand. With ?still nothing moves unless told to, for taking pictures.
import { nextUp, type Actions, type Progress, type View } from '../src/app/view';
import { watchOf, withWatch } from '../src/app/watches';
import { letterFor, pageFor, PAPERS } from '../src/app/story';
import type { HintDef, MapDef } from '../src/game/types';
import { CAMPAIGN } from '../src/game/maps';
import { DEALS } from '../src/game/maps/deals';
import { challengeId, challengeOf } from '../src/game/deal';
import {
  beginDay, hold, lash, lightLamps, newSession, place, quoteAt, rehearse, remove, retryNight, setCounter, setDark, setFacing, setLens, step, takeBoon, type Session,
} from '../src/game/session';
import type { GiftId } from '../src/game/gifts';
import { aheadOf, answerStop, chooseCoast, choicesOf, giveIn, leaveCoast, newRun, stepRun, wake, type Run } from '../src/game/run';
import type { ChoiceId, StopId } from '../src/game/stops';
import type { Place } from '../src/game/maps/run';
import { lastOf } from '../src/game/run';
import type { LastId, TwistId } from '../src/game/types';
import { TWIST_IDS } from '../src/game/twists';
import { COLS, DT, ROWS, WORLD_H, WORLD_W } from '../src/game/tuning';
import { createUi } from '../src/ui/ui';
import { FIRST_PRINT, PRINTS } from '../src/themes/prints';
import { worksAt } from '../src/game/world';
import { wearing } from './wearing';

const hints: HintDef[] = [
  { night: 0, when: 'day', text: 'Red bars show where ships will strike. Build a lighthouse where it can see them.', at: { x: 860, y: 540 } },
  { night: 0, when: 'placed', text: 'Drag the ring to choose where the light points at nightfall.', at: { x: 900, y: 340 } },
  { night: 0, when: 'night', text: 'Press and hold on the water to turn the light.', at: { x: 420, y: 560 } },
  { night: 0, when: 'aground', text: 'A ship is aground. Hold the light on it until it floats free.', at: { x: 700, y: 620 } },
];
const pts = (...n: number[]): { x: number; y: number }[] => Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }));
const rich: MapDef = {
  land: [
    pts(-10, -10, 1610, -10, 1610, 330, 1480, 300, 1300, 230, 1080, 250, 960, 370, 860, 390, 760, 280, 540, 210, 260, 260, -10, 220),
    pts(420, 1010, 520, 860, 760, 810, 980, 870, 1080, 1010),
  ],
  ridges: [pts(560, 60, 760, 90, 740, 170, 580, 150)], meadows: [pts(1000, 40, 1300, 40, 1300, 180, 1000, 180)],
  reefs: [{ x: 700, y: 640, r: 34 }, { x: 748, y: 660, r: 22 }, { x: 1160, y: 560, r: 30 }],
  harbour: { col: 37, row: 6 }, lanes: [{ name: 'The Approach', points: pts(0, 600, 420, 560, 860, 530, 1220, 460, 1500, 306) }],
  blurb: '', labels: [], stipend: 10, lives: 5, steadyLamps: 2, id: 'harness', name: 'Yellow Fields', opensAtNight: false, startOil: 160, hints,
  unlocks: ['lamp', 'mirror', 'buoy', 'field', 'twin', 'long'], preset: [],
  nights: [0, 1, 2, 3].map((i) => ({
    ships: [{ lane: 0, kind: 'sloop' as const, count: 4 }, { lane: 0, kind: 'packet' as const, count: 2 }, { lane: 0, kind: 'freighter' as const, count: 2 }],
    currentDir: 1.9, currentSpeed: 13, weather: (['clear', 'fog', 'gale', 'clear'] as const)[i]!,
  })),
};
const endless: MapDef = { ...rich, id: 'harness-endless', name: 'Watch Island', endless: true, hints: [] };

const PLATES = {
  day: { sea: '#D2E6E8', land: '#E2C67A', ridge: '#D1AE5C', reef: '#A7BF93', line: '#1D2B36' },
  night: { sea: '#123440', land: '#0B1E29', ridge: '#102834', reef: '#23493F', line: '#6F9CA0' },
};
let session: Session = newSession(rich);
let view: View;
const progress: Progress = { marks: {}, challenges: {}, unlocked: 0, bestNights: 0, bestHome: 0, underway: {}, resume: null, last: 'coast', watches: [], told: [] };
const freshView = (): View => ({
  screen: 'play', tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null, reach: null,
  paused: false, speed: 1, settings: { music: 0.7, effects: 0.8, reducedMotion: false, dimLight: false },
  run: null, count: Infinity, unsaved: false,
  print: PRINTS.find((p) => p.id === document.getElementById('ui')!.dataset['theme'])?.id ?? FIRST_PRINT,
});

const toScreen = (p: { x: number; y: number }): { x: number; y: number; scale: number } => {
  const scale = Math.min(innerWidth / WORLD_W, innerHeight / WORLD_H);
  return { x: (innerWidth - WORLD_W * scale) / 2 + p.x * scale, y: (innerHeight - WORLD_H * scale) / 2 + p.y * scale, scale };
};

const advance = (): void => { if (view.run?.session === session) stepRun(view.run, DT); else step(session, DT); };
const run = (seconds: number): void => { for (let t = 0; t < seconds; t += DT) advance(); };
const until = (phase: Session['phase'], extra = 0): void => {
  for (let i = 0; i < 60 * 900 && session.phase !== phase; i++) advance();
  if (session.phase !== phase) throw new Error(`never reached ${phase}, stuck in ${session.phase}`);
  run(extra);
};
const must = (b: unknown): void => { if (!b) throw new Error('the harness could not build there'); };
function furnish(): void {
  must(place(session, 'lamp', { col: 22, row: 8 }, 1.4));
  must(place(session, 'lamp', { col: 17, row: 22 }, 4.6));
  place(session, 'buoy', { col: 17, row: 13 });
  place(session, 'field', { col: 27, row: 3 });
  place(session, 'field', { col: 28, row: 3 });
}
/** From one coast on to the next, or to the first, saying as little as may be on the way. */
function onward(run: Run, choice?: ChoiceId): void {
  chooseCoast(run, 0);
  const all = choicesOf(run).filter((c) => c.refusal === null);
  const answer = all.find((c) => c.choice === choice) ?? all.at(-1);
  if (answer) answerStop(run, answer.choice);
  session = run.session;
}
/** Take a run to the last dawn of its `leg`th coast, whatever becomes of the ships. */
function sail(leg: number, seed = 11, choice?: ChoiceId): void {
  const watch = newRun(seed);
  onward(watch);
  view.run = watch;
  for (let i = 0; ; i++) {
    session = watch.session;
    // Without a chart most of what there is to look at would be missing.
    const gift = session.boons.find((id) => id !== 'blind');
    if (gift) takeBoon(session, gift);
    session.oil += 200;
    for (const kind of ['lamp', 'field', 'buoy'] as const) {
      const want = kind === 'lamp' ? 5 : 2;
      for (let k = 0, n = 0; k < COLS * ROWS && n < want; k += 7) if (place(session, kind, { col: k % COLS, row: Math.floor(k / COLS) }, k)) n++;
    }
    session.oil = 52;
    for (let n = 0; n < 3; n++) {
      session.lives = 40;
      lightLamps(session);
      until(n < 2 ? 'dawn' : 'won');
      const more = session.boons.find((id) => id !== 'blind');
      if (more) takeBoon(session, more);
      if (n < 2) beginDay(session);
    }
    // The sea took what it liked, but the sheets should look like a fair run.
    session.lives = 4;
    Object.assign(watch.accounts[i] ?? {}, { lanterns: 4 });
    if (i === leg) return run(4.5);
    leaveCoast(watch);
    onward(watch, choice);
  }
}
/** A run's first morning, with these gifts taken and the coast's name said. */
function morning(...ids: GiftId[]): void {
  view.run = newRun(3);
  onward(view.run);
  session.clock = 4;
  for (const id of ids) hand(id);
}
/** The places a run comes to that always takes the first road. */
const firstWay = (run: Run): Place[] => run.ways.reduce<Place[]>((way, places) => [...way, places[way.at(-1)?.roads[0]!.to ?? 0]!], []);
const seedWhere = (test: (way: Place[]) => boolean): number => {
  let seed = 1;
  while (!test(firstWay(newRun(seed)))) seed++;
  return seed;
};
/** Bring a run to a stop of this kind, once two coasts are kept. */
function calling(stop: StopId): void {
  for (let seed = 1; ; seed++) {
    const i = firstWay(newRun(seed))[1]!.roads.findIndex((x) => x.stop === stop);
    if (i < 0) continue;
    sail(1, seed);
    leaveCoast(view.run!);
    chooseCoast(view.run!, i);
    return;
  }
}
/** A run that let the Rich Ship go on its first road, at the last dawn of its `leg`th coast. */
function letGo(leg: number): void {
  sail(leg, seedWhere((way) => way[0]!.roads[0]!.stop === 'rich'), 'still');
}
/** A run whose map the Old Pilot has marked on its first road, at the last dawn of its `leg`th coast. */
function mapped(leg: number): void {
  sail(leg, seedWhere((way) => way[0]!.roads[0]!.stop === 'pilot'), 'ask');
}
/** On the first morning of the second coast, with one of these carried off the wreck. */
function salvaged(choice: ChoiceId): void {
  sail(0, seedWhere((way) => way[0]!.roads[0]!.stop === 'hull'));
  leaveCoast(view.run!);
  // A crew that has learnt as much would leave it where it lies.
  Object.assign(view.run!.accounts[0]!, { crew: [] });
  onward(view.run!, choice);
  session.clock = 4;
}
/** On the first morning of a run whose first coast lies in this water. */
function inWater(water: Place['water']): void {
  view.run = newRun(seedWhere((way) => way[0]!.water === water));
  onward(view.run);
  session.boons = [];
}
/** On the last coast, with all that a run can have on its shelf: the ship it let go, a wager, a crew and five gifts. */
function laden(): void {
  sail(2, seedWhere((way) => way[0]!.roads[0]!.stop === 'rich' && way[2]!.roads[0]!.stop === 'quay'), 'still');
  leaveCoast(view.run!);
  onward(view.run!, 'back');
  session.clock = 4;
  hand('siren');
}
/** On the first morning of a second coast with this twist, or at the fork before it. */
function twisted(twist: TwistId, fork = false): void {
  sail(0, seedWhere((way) => way[1]!.twist === twist));
  leaveCoast(view.run!);
  if (fork) { view.choosing = true; return; }
  onward(view.run!);
  session.clock = 4;
}
const RULES_READ = TWIST_IDS.map((id) => `twist-${id}`);
const ends = (last: LastId, test: (way: Place[]) => boolean = () => true): number => {
  let seed = 1;
  while (lastOf(newRun(seed)) !== last || !test(firstWay(newRun(seed)))) seed++;
  return seed;
};
/** On the morning of a run's last night, with so many lamps standing, or on the day before. */
function lastDay(last: LastId, lamps = 4, eve = false, seed = ends(last)): void {
  sail(2, seed);
  leaveCoast(view.run!);
  onward(view.run!);
  session.oil = 400;
  for (let n = 0, k = 0; n < lamps; n++) k = lampAnywhere(n * 1.7, k) + (lamps > 5 ? 5 : 110);
  for (let i = 0; i < (eve ? 1 : 2); i++) {
    session.lives = 40;
    lightLamps(session);
    until('dawn');
    session.boons = [];
    beginDay(session);
  }
  session.lives = 4;
  progress.told = ['end', 'behind', 'parts'];
}
/** The last night over, or just at the moment its hour changes for the `n`th time. */
function lastNight(last: LastId, n: number | 'end', lamps = 4): void {
  lastDay(last, lamps);
  session.lives = 40;
  lightLamps(session);
  if (n === 'end') return until('won', 4.5);
  until('night');
  for (let i = 0; i < 60 * 400 && session.night!.hour < n; i++) advance();
  run(1);
  session.lives = 4 + session.night!.lost;
}
/** The night of the Great Ship, played on until something has just come of her. */
function herNight(now: () => boolean): void {
  lastDay('ship');
  session.lives = 40;
  lightLamps(session);
  until('night');
  frame();
  while (session.phase === 'night' && !now()) advance();
  frame(20);
  session.lives = 4 + session.night!.lost;
}
/** As if the Great Ship had fared so. */
function fared(liner: 'home' | 'scraped' | 'lost', others = 0): void {
  const lost = others + (liner === 'lost' ? 1 : 0);
  session.reports = [...session.reports.slice(0, -1), { ...session.reports.at(-1)!, liner, lost, scraped: liner === 'scraped' ? 1 : 0 }];
  session.lives = Math.max(1, 5 - others - (liner === 'lost' ? 3 : 0));
}
/** Give a gift whether or not it was on offer. */
function hand(id: GiftId): void {
  session.boons = [id];
  takeBoon(session, id);
}
/** Build a lamp on the first ground that will have it, past where the last one stands. */
function lampAnywhere(facing: number, from = 0): number {
  for (let k = from; k < COLS * ROWS; k++) if (place(session, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, facing)) return k;
  throw new Error('no ground');
}
/** A field, and a lamp beside it, with these gifts. */
function besideField(...ids: GiftId[]): { col: number; row: number } {
  morning(...ids);
  session.oil = 90;
  for (const k of session.world.meadowCells) {
    const cell = { col: k % COLS, row: Math.floor(k / COLS) };
    const next = { col: cell.col - 1, row: cell.row };
    if (quoteAt(session, 'field', cell).refusal || quoteAt(session, 'lamp', next).refusal) continue;
    place(session, 'field', cell);
    must(place(session, 'lamp', next, 1));
    return next;
  }
  throw new Error('no meadow');
}
const FIVE: readonly GiftId[] = ['counter', 'pair', 'lash', 'free', 'hall'];
/** One night on a coast of a run, in which the hand holds a lamp. */
function holding(...ids: GiftId[]): void {
  morning(...ids);
  session.oil = 90;
  lampAnywhere(1);
  lightLamps(session);
  until('night', 5);
  hold(session, { x: 700, y: 500 });
  run(1);
}
const pick = (kind: string): void => { view.selected = session.buildings.find((b) => b.kind === kind)?.id ?? null; };
const ghost = (col: number, row: number, facing = 1.5, kind: 'lamp' | 'mirror' = 'lamp'): void => {
  const cell = { col, row };
  const quote = quoteAt(session, kind, cell);
  view.tool = kind;
  view.ghost = { kind, cell, ...worksAt(kind, cell), facing, quote, aiming: false, forecast: quote.refusal ? null : rehearse(session, kind, cell, facing) };
};
const veteran = (): Progress => Object.assign(progress, {
  unlocked: 3, bestNights: 16, bestHome: 142, underway: {}, resume: { mapId: 'x', name: 'Yellow Fields', night: 3 },
  marks: { [CAMPAIGN[0]!.id]: { kept: true, allHome: true, clockwork: true, steadyHand: true }, [CAMPAIGN[1]!.id]: { kept: true, allHome: true, clockwork: false, steadyHand: false } },
});

const finished = (): void => {
  veteran();
  for (const m of CAMPAIGN) progress.marks[m.id] ??= { kept: true, allHome: false, clockwork: false, steadyHand: false };
};

/** A challenge of a coast that is kept, on its `night`th night, with a few lights standing. */
function dared(night = 0, i = 1): void {
  finished();
  progress.told = ['challenge'];
  const map = CAMPAIGN[i]!;
  session = newSession(challengeOf(map, DEALS[map.id]![0]!));
  session.oil = 150;
  session.lives = 40;
  for (let n = 0, k = 0; n < 4; n++) k = lampAnywhere(n * 1.7, k) + 90;
  for (let n = 0; n < night; n++) { lightLamps(session); until('dawn'); beginDay(session); }
  // The sea took what it liked, but this is about the sheets.
  session.reports = session.reports.map((r) => ({ ...r, lost: 0 }));
  session.lives = 5;
}
/** Show the night just gone as one that took so many ships. */
function took(lost: number): void {
  session.lives = Math.max(0, 5 - lost);
  session.reports = [...session.reports.slice(0, -1), { ...session.reports.at(-1)!, lost }];
}

const STATES: Record<string, () => void> = {
  'charts-challenge': () => {
    finished();
    progress.challenges = { [CAMPAIGN[0]!.id]: { kept: true, clean: true }, [CAMPAIGN[1]!.id]: { kept: true, clean: false } };
    progress.underway = { [challengeId(CAMPAIGN[1]!.id)]: 2, [challengeId(CAMPAIGN[4]!.id)]: 3, [CAMPAIGN[4]!.id]: 2 };
    view.screen = 'charts';
  },
  'challenge-new': () => { STATES['charts-challenge']!(); setTimeout(() => { (document.querySelectorAll('.dare')[1] as HTMLButtonElement).click(); frame(); }); },
  'challenge-day': () => { dared(1); },
  'challenge-paused': () => { dared(1); lightLamps(session); until('night', 6); session.night!.lost = 0; view.paused = true; },
  'challenge-paused-gone': () => { dared(1); took(1); lightLamps(session); until('night', 6); view.paused = true; },
  'challenge-dawn': () => { dared(1); session.lives = 40; lightLamps(session); until('dawn', 4.5); took(1); },
  'challenge-won': () => { dared(CAMPAIGN[1]!.nights.length - 1); session.lives = 40; lightLamps(session); until('won', 4.5); took(0); progress.challenges = { [CAMPAIGN[1]!.id]: { kept: true, clean: true } }; },
  'challenge-won-spoilt': () => { STATES['challenge-won']!(); took(2); session.twice = true; progress.challenges[CAMPAIGN[1]!.id] = { kept: true, clean: false }; },
  'challenge-lost': () => { dared(1); session.lives = 1; session.buildings = []; lightLamps(session); until('lost', 4); },
  'title-challenge': () => { finished(); progress.resume = { mapId: 'x', name: 'The Shifting Bar', night: 3, challenge: true }; view.screen = 'title'; },
  title: () => { veteran(); view.screen = 'title'; },
  'title-new': () => { view.screen = 'title'; },
  'title-earned': () => { finished(); view.screen = 'title'; },
  'title-night': () => { veteran(); view.screen = 'title'; lightLamps(session); run(9); },
  charts: () => { veteran(); progress.told = PAPERS.slice(0, 5).map((p) => p.id); view.screen = 'charts'; },
  'charts-new': () => { view.screen = 'charts'; },
  'day-empty': () => {},
  'day-first': () => { session = newSession({ ...rich, name: 'First Light', unlocks: ['lamp'], startOil: 12 }); },
  day: () => { furnish(); },
  'day-fog': () => { furnish(); lightLamps(session); until('dawn'); beginDay(session); },
  'card-lamp': () => { furnish(); pick('lamp'); },
  'card-mirror': () => { furnish(); place(session, 'mirror', { col: 34, row: 5 }, 2); pick('mirror'); },
  'card-field': () => { furnish(); pick('field'); },
  'card-buoy': () => { furnish(); pick('buoy'); },
  ghost: () => { ghost(22, 8); },
  'ghost-refused': () => { ghost(16, 3); },
  'ghost-edge': () => { ghost(39, 5); },
  'ghost-south-east': () => { ghost(22, 8, 0.7); },
  'ghost-mirror-dark': () => { ghost(22, 8, 1.5, 'mirror'); },
  'ghost-under': () => { ghost(23, 22); },
  dusk: () => { furnish(); lightLamps(session); run(1.5); },
  night: () => { furnish(); lightLamps(session); run(6); },
  'night-late': () => { furnish(); lightLamps(session); run(48); view.speed = 2; },
  'night-aground': () => { lightLamps(session); for (let i = 0; i < 60 * 300 && !session.night?.ships.some((s) => s.state === 'aground'); i++) step(session, DT); },
  'night-dry': () => { furnish(); lightLamps(session); run(4); for (let i = 0; i < 60 * 400 && session.oil > 0; i++) { hold(session, { x: 500, y: 560 }); step(session, DT); } },
  dawn: () => { furnish(); lightLamps(session); until('dawn', 4.5); },
  'dawn-counting': () => { furnish(); lightLamps(session); until('dawn', 3.1); },
  'dawn-lost': () => { session = newSession({ ...rich, lives: 12 }); lightLamps(session); until('dawn', 4.5); },
  'dawn-gifts': () => { session = newSession({ ...endless, lives: 8 }); session.lives = 60; for (let i = 0; i < 3; i++) { if (i === 2) session.lives = 6; if (i > 0) beginDay(session); if (i === 0) furnish(); lightLamps(session); until('dawn', 4.5); } },
  'watch-new': () => { view.screen = 'watch'; view.run = newRun(3); },
  'watch-marked': () => { STATES['watch-new']!(); view.fork = 1; },
  'watch-stop': () => { calling('yard'); view.screen = 'watch'; },
  'watch-leaving': () => { sail(0); leaveCoast(view.run!); view.screen = 'watch'; },
  'watch-pilot': () => { mapped(1); leaveCoast(view.run!); onward(view.run!); view.screen = 'watch'; },
  'watch-over': () => { STATES['run-lost']!(); view.screen = 'watch'; },
  'watch-waiting': () => { veteran(); sail(1); leaveCoast(view.run!); onward(view.run!); view.screen = 'watch'; progress.watches = [{ coasts: 4, home: 71, lost: 3 }, { coasts: 2, home: 30, lost: 9 }]; },
  'title-watch': () => { veteran(); morning(); view.screen = 'title'; },
  'title-watch-last': () => { veteran(); progress.last = 'run'; morning(); view.screen = 'title'; },
  'run-day': () => { morning(); hand('hall'); session.clock = 0; },
  'offer-morning': () => { morning(); },
  'offer-marked': () => { morning(); view.choice = session.boons[1]!; },
  'offer-aside': () => { morning(); view.aside = true; },
  'offer-dawn': () => { sail(1); leaveCoast(view.run!); onward(view.run!); session.lives = 40; lightLamps(session); until('dawn', 5.5); session.lives = 4; },
  // The most there is ever to say.
  'offer-dawn-long': () => { STATES['offer-dawn']!(); session.boons = ['great', 'blind', 'lash']; },
  'offer-new': () => { STATES['offer-dawn']!(); session.boons = ['fields', 'two', 'horn']; },
  'offer-new-2': () => { STATES['offer-dawn']!(); session.boons = ['siren', 'horn', 'luck']; },
  'offer-dawn-aside': () => { STATES['offer-dawn']!(); view.aside = true; },
  'shelf-1': () => { morning('glass'); },
  'shelf-5': () => { morning(...FIVE); },
  'card-counter': () => { morning('counter'); lampAnywhere(1); setCounter(session, session.buildings[0]!.id, true); pick('lamp'); },
  'card-pair': () => { morning('pair', 'counter'); session.oil = 90; lampAnywhere(4, lampAnywhere(4 - Math.PI) + 3); pick('lamp'); },
  'card-pair-none': () => { morning('pair'); lampAnywhere(1); pick('lamp'); },
  'card-mirror-hall': () => { morning('hall', 'afterglow'); session.oil = 90; const k = lampAnywhere(1); must(place(session, 'mirror', { col: (k % COLS) + 1, row: Math.floor(k / COLS) + 1 }, 2)); pick('mirror'); },
  'card-fields': () => { besideField('fields'); pick('lamp'); },
  'card-fields-none': () => { morning('fields', 'counter', 'pair'); lampAnywhere(1); pick('lamp'); },
  'card-field-feeds': () => { besideField('fields'); pick('field'); },
  'day-fields': () => { besideField('fields'); lampAnywhere(2); },
  'ghost-beside': () => { const { col, row } = besideField('fields'); remove(session, session.buildings.find((b) => b.kind === 'lamp')!.id); ghost(col, row); },
  'day-siren': () => { morning('siren'); },
  'day-horn': () => { morning('horn'); progress.told = ['behind']; },
  'shelf-new': () => { morning('fields', 'two', 'horn', 'siren', 'free'); },
  blind: () => { morning('blind'); lampAnywhere(1); },
  'great-day': () => { morning('great'); },
  'night-tie': () => { holding('lash', 'free'); },
  'night-two': () => { holding('two'); },
  'night-fields': () => { besideField('fields'); session.oil = 9; lightLamps(session); until('night', 5); },
  'night-fields-held': () => { STATES['night-fields']!(); hold(session, { x: 700, y: 500 }); run(1); },
  'night-free-dry': () => { holding('lash', 'free'); session.night!.oil = session.oil = 0; },
  'run-dawn': () => { STATES['offer-dawn']!(); session.boons = []; },
  'run-last-dawn': () => { sail(0); },
  landfall: () => { inWater('uncharted'); },
  'day-uncharted': () => { inWater('uncharted'); session.clock = 4; },
  'day-salvage': () => { salvaged('bell'); },
  'card-salvage': () => { salvaged('lens'); lampAnywhere(1); pick('lamp'); },
  'fork-2': () => { sail(0); leaveCoast(view.run!); view.choosing = true; },
  'fork-2-marked': () => { STATES['fork-2']!(); view.fork = 1; },
  'fork-last': () => { sail(2); leaveCoast(view.run!); view.choosing = true; },
  'fork-last-marked': () => { STATES['fork-last']!(); view.fork = 1; },
  'fork-pilot': () => { mapped(1); leaveCoast(view.run!); view.choosing = true; },
  fork: () => { sail(1); leaveCoast(view.run!); view.choosing = true; },
  'fork-marked': () => { STATES['fork']!(); view.fork = 0; },
  'stop-pilot': () => { calling('pilot'); },
  'stop-hull': () => { calling('hull'); },
  'stop-chandler': () => { calling('chandler'); },
  'stop-yard': () => { calling('yard'); },
  'stop-waiting': () => { calling('waiting'); },
  'stop-anchorage': () => { calling('anchorage'); },
  'stop-opposite': () => { calling('opposite'); },
  'stop-slack': () => { calling('slack'); },
  'stop-quay': () => { calling('quay'); view.answer = 'back'; },
  'stop-seed': () => { calling('seed'); },
  'stop-rich': () => { calling('rich'); },
  'stop-rich-again': () => { calling('rich'); view.run!.answers[0] = { stop: 'rich', choice: 'still', oil: 24, sends: 0 }; },
  'fork-derelict': () => { letGo(1); leaveCoast(view.run!); view.choosing = true; },
  'watch-derelict': () => { letGo(1); leaveCoast(view.run!); view.screen = 'watch'; },
  'eve-derelict': () => { letGo(2); leaveCoast(view.run!); onward(view.run!); session.lives = 40; for (let i = 0; i < 2; i++) { lightLamps(session); until('dawn'); session.boons = []; beginDay(session); } session.lives = 4; },
  'dawn-derelict': () => { letGo(3); },
  'dawn-dream': () => { calling('slack'); answerStop(view.run!, 'sleep'); session = view.run!.session; session.lives = 40; lightLamps(session); until('dawn', 5.5); session.lives = 4; },
  'dawn-dream-2': () => { STATES['dawn-dream']!(); session.boons = []; },
  'lost-dream': () => { calling('slack'); answerStop(view.run!, 'sleep'); session = view.run!.session; session.lives = 1; lightLamps(session); until('lost', 4); },
  'dawn-quay': () => { calling('quay'); answerStop(view.run!, 'advance'); session = view.run!.session; session.lives = 40; lightLamps(session); until('dawn', 5.5); session.lives = 3; session.boons = []; },
  'shelf-7': () => { calling('quay'); answerStop(view.run!, 'back'); session = view.run!.session; session.clock = 4; for (const id of ['glass', 'lash'] as const) hand(id); },
  'shelf-all': () => { laden(); },
  'twist-oil': () => { twisted('badOil'); session.oil = 200; for (let n = 0, k = 0; n < 3; n++) k = lampAnywhere(n * 1.7, k) + 110; progress.told = ['behind']; },
  'twist-oil-part': () => { STATES['twist-oil']!(); view.part = 1; progress.told = ['behind', ...RULES_READ, 'parts', 'crew']; },
  'twist-oil-card': () => { STATES['twist-oil-part']!(); const id = [...session.forecast.parts[1]!.hour.failing.keys()][0]!; view.selected = id; },
  'twist-oil-one': () => { twisted('badOil'); lampAnywhere(1); view.part = 1; pick('lamp'); progress.told = ['behind', ...RULES_READ, 'parts', 'crew']; },
  'twist-oil-ghost': () => { twisted('badOil'); session.oil = 200; lampAnywhere(1); view.part = 1; const k = lampAnywhere(2, 300); remove(session, session.buildings.at(-1)!.id); ghost(k % COLS, Math.floor(k / COLS)); },
  'twist-smoke': () => { twisted('smoke'); lampAnywhere(1); pick('lamp'); },
  'twist-green': () => { twisted('green'); lampAnywhere(1); },
  'twist-quarantine': () => { twisted('quarantine'); },
  'twist-landfall': () => { twisted('green'); session.clock = 1; session.boons = []; },
  'twist-night': () => { STATES['twist-oil']!(); lightLamps(session); until('night'); while (session.night!.hour < 1) advance(); run(1); },
  'quarantine-dawn': () => { twisted('quarantine'); session.lives = 40; lightLamps(session); until('dawn', 5.5); session.lives = 4; },
  'quarantine-left': () => { sail(1, seedWhere((way) => way[1]!.twist === 'quarantine')); leaveCoast(view.run!); },
  'fork-oil': () => { twisted('badOil', true); },
  'fork-smoke': () => { twisted('smoke', true); view.fork = 0; },
  'fork-quarantine': () => { twisted('quarantine', true); },
  'fork-storm': () => { sail(2, ends('storm')); leaveCoast(view.run!); view.choosing = true; },
  'fork-ship': () => { sail(2, ends('ship')); leaveCoast(view.run!); view.choosing = true; view.fork = 0; },
  'fork-dark-derelict': () => { sail(2, ends('dark', (way) => way[0]!.roads[0]!.stop === 'rich'), 'still'); leaveCoast(view.run!); view.choosing = true; },
  'watch-storm': () => { view.screen = 'watch'; view.run = newRun(ends('storm')); },
  'watch-dark': () => { view.screen = 'watch'; view.run = newRun(ends('dark')); },
  'watch-ship': () => { view.screen = 'watch'; view.run = newRun(ends('ship')); view.fork = 0; },
  'last-landfall': () => { sail(2, ends('storm')); leaveCoast(view.run!); onward(view.run!); session.clock = 1; session.boons = []; },
  'storm-eve': () => { lastDay('storm', 4, true); },
  'storm-day': () => { lastDay('storm'); },
  'storm-late': () => { lastDay('storm'); view.part = 1; },
  'storm-night': () => { lastNight('storm', 1); },
  'dark-day': () => { lastDay('dark'); },
  'dark-part': () => { lastDay('dark'); view.part = 2; },
  'dark-ten': () => { lastDay('dark', 10); view.part = 6; },
  'dark-one': () => { lastDay('dark', 1); view.part = 1; },
  'dark-card': () => { lastDay('dark'); view.part = 1; pick('lamp'); },
  'dark-none': () => { lastDay('dark', 0); },
  'dark-night': () => { lastNight('dark', 2); },
  'ship-day': () => { lastDay('ship'); },
  'ship-night': () => { herNight(() => session.night!.entered > session.night!.arrivals.findIndex((a) => a.kind === 'liner')); },
  'ship-night-home': () => { herNight(() => session.night!.liner !== undefined); },
  'ship-night-lost': () => { STATES['ship-night']!(); frame(); session.night!.liner = 'lost'; session.night!.lost++; },
  'ship-uncharted': () => { lastDay('ship'); session.forecast = { ...session.forecast, liner: null }; },
  'ship-dawn-home': () => { lastNight('ship', 'end'); fared('home'); },
  'ship-dawn-lost': () => { lastNight('ship', 'end'); fared('lost', 1); },
  'ship-won': () => { lastNight('ship', 'end'); fared('home'); leaveCoast(view.run!); },
  'ship-lost': () => { lastDay('ship'); session.lives = 1; lightLamps(session); until('lost', 4); },
  'storm-won': () => { lastNight('storm', 'end'); leaveCoast(view.run!); },
  'ship-lost-herself': () => { STATES['ship-lost']!(); session.reports = [...session.reports.slice(0, -1), { ...session.reports.at(-1)!, liner: 'lost', lost: 3 }]; },
  'shelf-laden': () => { laden(); for (const id of ['glass', 'lash'] as const) hand(id); },
  'leaving-2': () => { sail(0); leaveCoast(view.run!); view.count = 0; },
  'left-2': () => { sail(0); leaveCoast(view.run!); },
  'left-last': () => { sail(2); leaveCoast(view.run!); },
  leaving: () => { sail(1); leaveCoast(view.run!); view.count = 0; },
  left: () => { sail(1); leaveCoast(view.run!); },
  'run-end-dawn': () => { sail(3); },
  'run-won': () => { sail(3); leaveCoast(view.run!); progress.watches = withWatch([{ coasts: 2, home: 30, lost: 9 }], watchOf(view.run!)); },
  'run-lost': () => { sail(1); leaveCoast(view.run!); onward(view.run!); session.lives = 1; lightLamps(session); until('lost', 4); progress.watches = [{ coasts: 4, home: 71, lost: 3 }]; },
  'run-paused': () => { STATES['run-day']!(); view.paused = true; },
  letter: () => { view.reading = letterFor('first-light'); },
  'letter-long': () => { view.reading = letterFor('haar'); },
  page: () => { STATES['won']!(); view.reading = pageFor('haar'); },
  letters: () => { STATES['charts']!(); setTimeout(() => { (document.querySelector('.ways-out button') as HTMLButtonElement).click(); frame(); }); },
  'letters-all': () => { finished(); progress.told = PAPERS.map((p) => p.id); view.screen = 'charts'; setTimeout(() => { (document.querySelector('.ways-out button') as HTMLButtonElement).click(); frame(); }); },
  won: () => { session = newSession({ ...rich, nights: rich.nights.slice(0, 1), id: CAMPAIGN[0]!.id, name: 'First Light' }); furnish(); lightLamps(session); until('won', 4.5); },
  'won-last': () => { finished(); STATES['won']!(); },
  lost: () => { session.lives = 2; lightLamps(session); until('lost', 4); },
  'lost-endless': () => { session = newSession(endless); session.lives = 2; lightLamps(session); until('lost', 4); },
  paused: () => { furnish(); lightLamps(session); run(12); view.paused = true; },
  'paused-day': () => { furnish(); view.paused = true; },
};

let lastPlate = '';
function drawChart(): void {
  const plate = document.getElementById('ui')!.dataset['plate'] === 'night' ? 'night' : 'day';
  if (plate === lastPlate) return;
  lastPlate = plate;
  const c = PLATES[plate];
  document.body.style.background = c.sea;
  const d = (ps: Session['world']['land']): string => ps.map((p) => `M${p.map((q) => `${q.x} ${q.y}`).join('L')}Z`).join('');
  const w = session.world;
  document.getElementById('chart')!.innerHTML = `<g stroke="${c.line}" stroke-width="2"><path d="${d(w.land)}" fill="${c.land}"/><path d="${d(w.ridges)}" fill="${c.ridge}"/>`
    + w.reefs.map((r) => `<circle cx="${r.x}" cy="${r.y}" r="${r.r}" fill="${c.reef}"/>`).join('')
    + `<path d="M${w.lanes[0]!.points.map((p) => `${p.x} ${p.y}`).join('L')}" fill="none"/></g>`
    + (plate === 'night' ? '<path d="M900 340L1300 480L1230 610Z" fill="#fff3cf"/><path d="M620 900L120 300L300 180Z" fill="#fff3cf"/>' : '');
}

const actions: Actions = {
  openCharts: () => { view.screen = 'charts'; view.paused = false; },
  openTitle: () => { view.screen = 'title'; view.paused = false; },
  openWatch: () => { view.screen = 'watch'; view.paused = false; },
  playMap: (map) => { session = newSession(map); view = freshView(); },
  playChallenge: (map) => { session = newSession(challengeOf(map, DEALS[map.id]![0]!)); view = freshView(); },
  resume: () => {
    if (nextUp(progress, view.run) === 'run') return actions.playRun();
    session = newSession(rich);
    view = freshView();
  },
  playRun: () => { if (!view.run) return actions.newRun(); session = view.run.session; view.screen = 'play'; },
  newRun: () => { view = { ...freshView(), run: newRun(Date.now()), screen: 'watch' }; },
  giveUpRun: () => actions.newRun(),
  leaveCoast: () => { if (view.run && leaveCoast(view.run)) view.count = 0; },
  skipCount: () => { view.count = Infinity; },
  lookAhead: () => { if (view.run && aheadOf(view.run).length === 1) { view.fork = 0; actions.sailOn(); } else view.choosing = true; },
  chooseCoast: (i) => { view.fork = i; },
  sailOn: () => {
    if (!view.run || !chooseCoast(view.run, view.fork ?? -1)) return;
    Object.assign(view, { fork: null, choosing: false, screen: 'play' });
    session = view.run.session;
  },
  chooseAnswer: (id) => { view.answer = id; },
  answer: () => {
    if (!view.run || !view.answer || !answerStop(view.run, view.answer)) return;
    view.answer = null;
    session = view.run.session;
  },
  wake: () => { if (view.run && wake(view.run)) session = view.run.session; },
  giveIn: () => { if (view.run) giveIn(view.run); },
  putAway: () => { view.reading = null; },
  tell: (note) => { progress.told = [...progress.told, note]; },
  chooseTool: (kind) => { view.tool = kind; view.selected = null; view.ghost = null; },
  select: (id) => { view.selected = id; },
  setLens: (id, lens) => { setLens(session, id, lens); },
  remove: (id) => { remove(session, id); view.selected = null; },
  turn: (id, by) => { const b = session.buildings.find((x) => x.id === id); if (b) setFacing(session, id, b.facing + by); },
  lightLamps: () => { lightLamps(session); view.selected = null; view.tool = null; view.ghost = null; },
  beginDay: () => { beginDay(session); },
  choose: (id) => { view.choice = id; view.aside = false; },
  takeGift: () => {
    if (!view.choice) return;
    takeBoon(session, view.choice);
    view.choice = null;
    if (session.phase === 'dawn') beginDay(session);
  },
  setAside: (aside) => { view.aside = aside; },
  showPart: (part) => { view.part = part && session.def.last === 'dark' ? part - session.forecast.parts.length : part; },
  setCounter: (id, counter) => { setCounter(session, id, counter); },
  setDark: (id, dark) => { setDark(session, id, dark); },
  lash: () => { lash(session); },
  retryNight: () => { session = retryNight(session); view.paused = false; },
  restartCoast: () => { session = newSession(session.map); view.paused = false; },
  setPaused: (p) => { view.paused = p; },
  setSpeed: (n) => { view.speed = n; },
  setSettings: (next) => {
    Object.assign(view.settings, next);
    if (next.print) {
      view.print = next.print;
      void wear(next.print);
    }
  },
  seePrint: (id) => { progress.printsSeen = [...(progress.printsSeen ?? []), id]; },
};
const ui = createUi(document.getElementById('ui')!, actions, toScreen);
const wear = wearing((theme) => ui.wear(theme));
await wear();

function frame(steps = 0): void {
  for (let i = 0; i < steps && !view.paused; i++) advance();
  view.count += steps * DT;
  ui.update(session, view, progress);
  drawChart();
}
const still = new URLSearchParams(location.search).has('still');
if (still) document.head.append(Object.assign(document.createElement('style'), { textContent: '* { animation: none !important; transition: none !important; }' }));
const select = document.getElementById('states') as HTMLSelectElement;
select.append(...Object.keys(STATES).map((k) => new Option(k)));
function enter(): void {
  const name = location.hash.slice(1) || 'title';
  session = newSession(rich);
  view = freshView();
  Object.assign(progress, { marks: {}, challenges: {}, unlocked: 0, bestNights: 0, bestHome: 0, resume: null, last: 'coast', watches: [], told: [], printsSeen: [], underway: {} });
  STATES[name]?.();
  select.value = name;
  frame();
}
select.addEventListener('change', () => { location.hash = select.value; });
addEventListener('hashchange', enter);
enter();
Object.assign(window, { frame, wear, dev: { states: Object.keys(STATES), get session() { return session; }, get view() { return view; } } });

let last = performance.now();
const loop = (now: number): void => {
  if (!still) frame(Math.min(12, Math.round((now - last) / 1000 / DT)) * view.speed);
  last = now;
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
