import { newSession, resumeSession, resumeToday, retryNight, step, type SavedSession, type Session, type Snapshot, type Today } from '../game/session';
import { GIFTS } from '../game/gifts';
import { TRADES } from '../game/crew';
import { STOPS } from '../game/stops';
import { LASTS, TWISTS } from '../game/twists';
import { challengeOf } from '../game/deal';
import { CAMPAIGN } from '../game/maps';
import { FLIPS } from '../game/flip';
import type { Building, MapDef, Vec2, Weather } from '../game/types';
import { answerStop, chartOf, chooseCoast, choicesOf, dreaming, lastOf, resumeRun, stepRun, summaryOf, type Run, type RunStage, type SavedRun } from '../game/run';
import { COST, DT, LENS, RUN, SHIP } from '../game/tuning';
import { allowedPrint, keepPrints } from '../themes/prints';
import type { Progress, Settings } from './view';

const KEY = 'lighthouse-coast:4';
const RUN_KEY = `${KEY}:run:6`;
/** Where runs were kept before they had gifts, before the way forked, and before coasts changed places. They cannot be played on. */
const OLD_RUN_KEYS = [`${KEY}:run`, `${KEY}:run:2`, `${KEY}:run:3`, `${KEY}:run:4`, `${KEY}:run:5`];

/** One key of the browser's storage as this tab knows it. The game may be open in another tab, writing there too. */
class Slot {
  private known: string | null = null;
  constructor(private readonly key: string) {}

  /** Another tab has written here since this one last looked. */
  get changed(): boolean {
    try {
      return localStorage.getItem(this.key) !== this.known;
    } catch {
      return false;
    }
  }
  read(): unknown {
    this.known = localStorage.getItem(this.key);
    return JSON.parse(this.known ?? 'null');
  }
  /** False when the browser would not take it: private browsing or a full disk. The game still plays, it just won't remember. */
  write(value: unknown): boolean {
    try {
      const text = value === null ? null : JSON.stringify(value);
      if (text === null) localStorage.removeItem(this.key);
      else localStorage.setItem(this.key, text);
      this.known = text;
      return true;
    } catch {
      return false;
    }
  }
}
export type { Slot };
export interface Slots {
  readonly file: Slot;
  readonly run: Slot;
  /** By the id of the campaign coast. */
  readonly challenges: ReadonlyMap<string, Slot>;
}
/** The run has a slot to itself, and so has the challenge of each coast: those are written often, and no slot can spoil another. */
export const openSlots = (): Slots => ({
  file: new Slot(KEY), run: new Slot(RUN_KEY),
  challenges: new Map(CAMPAIGN.map((m) => [m.id, new Slot(`${KEY}:challenge:${m.id}`)])),
});

/** A coast in progress: how the day began, and what has been built since. */
export interface Saved {
  readonly morning: Snapshot;
  readonly today: Today | null;
}
export interface SaveFile {
  progress: Progress;
  settings: Settings;
  /** One coast in progress per map. */
  coasts: Record<string, Saved>;
  /** The deal last played of each coast's challenge, so that the next is another. */
  dealt: Record<string, number>;
}

const fresh = (): SaveFile => ({
  progress: { marks: {}, challenges: {}, unlocked: 0, bestNights: 0, bestHome: 0, underway: {}, resume: null, last: 'coast', watches: [], told: [] },
  settings: {
    music: 0.7,
    effects: 0.8,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dimLight: false,
  },
  coasts: {},
  dealt: {},
});

export function load(slot: Slot): SaveFile {
  const base = fresh();
  try {
    const data = (slot.read() ?? {}) as Partial<SaveFile>;
    const progress = { ...base.progress, ...data.progress };
    progress.marks ??= {};
    progress.challenges ??= {};
    progress.underway ??= {};
    if (!Array.isArray(progress.printsSeen)) progress.printsSeen = [];
    if (!Array.isArray(progress.prints)) progress.prints = [];
    if (!Array.isArray(progress.told)) progress.told = [];
    progress.watches = (Array.isArray(progress.watches) ? progress.watches : [])
      .filter((w) => [w?.coasts, w?.home, w?.lost].every(Number.isFinite));
    keepPrints(progress);
    const settings = { ...base.settings, ...data.settings };
    settings.print = allowedPrint(settings.print, progress);
    return { progress, settings, coasts: data.coasts ?? {}, dealt: data.dealt ?? {} };
  } catch {
    return base;
  }
}

/** Clear away a run from an earlier make of the game. */
export function dropOldRun(): void {
  try {
    for (const key of OLD_RUN_KEYS) localStorage.removeItem(key);
  } catch { /* Then there is nothing to be cleared. */ }
}

/** The run in progress; null when there is none, or it is damaged. */
export function loadRun(slot: Slot): Run | null {
  try {
    return readRun(slot.read() as SavedRun | null);
  } catch {
    return null;
  }
}
/** The challenge of a coast in progress; null when there is none, or it is damaged. */
export function loadChallenge(slot: Slot, coast: MapDef): Session | null {
  try {
    return readChallenge(coast, slot.read() as SavedSession | null);
  } catch {
    return null;
  }
}
/** Steps a saved run must be able to take before it is trusted: enough for every ship at sea to be sailed and lit. */
const TRIAL = 3;
/** Does each of these fields hold a number? */
const numbers = <T extends object>(x: T, ...keys: (keyof T)[]): boolean => keys.every((k) => Number.isFinite(x[k]));
const WEATHERS: readonly Weather[] = ['clear', 'fog', 'gale'];
const known = (id: string): boolean => Object.hasOwn(GIFTS, id);

/** The gifts taken here and on offer, and whether there is any time to take one. */
const soundGifts = ({ phase, gifts, boons, morning }: SavedSession): boolean =>
  [...gifts, ...morning.gifts].every((g) => known(g.id) && Number.isFinite(g.night)) && boons.every(known)
  && (boons.length === 0 || phase === 'day' || phase === 'dawn');

/** All that selling, lighting and drawing it will ask for. */
const soundBuilding = (b: Building): boolean => Object.hasOwn(COST, b.kind) && Object.hasOwn(LENS, b.lens) && typeof b.fuelled === 'boolean'
  && numbers(b, 'id', 'x', 'y', 'facing', 'paid', 'builtOn') && (b.base === undefined || numbers(b, 'base')) && (b.nights === undefined || numbers(b, 'nights')) && [b.cell, ...b.path].every((c) => numbers(c, 'col', 'row'));

/** Everything the night asks of a lamp, a bell or a ship, whether or not the next few steps would. */
function soundNight({ night: n, buildings }: SavedSession): boolean {
  if (!n) return true;
  const lamp = (id: number): boolean => n.emitters.some((e) => e.id === id && e.kind === 'lamp');
  const pointed = (x: { readonly emitter: number; readonly target: Vec2 } | null): boolean => x === null || (lamp(x.emitter) && numbers(x.target, 'x', 'y'));
  const count = (...kinds: string[]): number => buildings.filter((b) => kinds.includes(b.kind)).length;
  return n.emitters.length === count('lamp', 'mirror') && n.bells.length === count('buoy')
    && n.emitters.every((e) => buildings.some((b) => b.id === e.id && b.kind === e.kind) && Math.abs(e.spin) === 1 && typeof e.fed === 'boolean'
      && numbers(e, 'x', 'y', 'bearing', 'prevBearing', 'beams', 'halfArc', 'range', 'reach', 'grasp', 'ember', 'glow', 'free'))
    && n.bells.every((b) => numbers(b, 'x', 'y', 'awake'))
    && pointed(n.hold) && pointed(n.lashed) && pointed(n.minding) && (n.minding === null || numbers(n.minding, 'ship', 'left'))
    && (!n.flat || numbers(n.flat, 'x', 'y', 'r')) && (!n.lure || numbers(n.lure, 'ship', 'left'))
    && n.ships.every((v) => v.kind in SHIP && numbers(v, 's', 'x', 'y') && [v.lamps, v.since].every((p) => p.length === 2 && p.every(Number.isFinite)));
}

/** At each stage of a run: how many books are closed, and coasts chosen, beyond the legs already sailed. */
const STAGES: Readonly<Record<RunStage, readonly [closed: number, chosen: number]>> = {
  'setting-out': [0, 0], coast: [0, 1], leaving: [1, 1], stop: [1, 2], over: [1, 1],
};

/** Were these answers to be had at the stops they were given at? What each was worth is as it was agreed, whatever is asked today. */
const soundAnswers = (saved: SavedRun): boolean => saved.answers.every((a, k) => a.stop === saved.calls[k] && numbers(a, 'oil', 'sends')
  && choicesOf({ ...saved, leg: k, stage: 'stop', answers: saved.answers.slice(0, k) } as unknown as Run)
    .some((c) => c.choice === a.choice && c.learns === a.learns && c.gives === a.gives && c.takes === a.takes));

/** Every coast the run may still call at, each a chart that can be sailed, and every road between them. */
function soundWays({ ways }: SavedRun): boolean {
  if (!ways.every((coasts, leg) => coasts.length > 0 && coasts.every((l) => l.leg === leg && Number.isFinite(l.seed) && FLIPS.includes(l.flip) && Object.hasOwn(RUN.waters, l.water) && (l.twist === undefined || Object.hasOwn(TWISTS, l.twist))
    && (leg === ways.length - 1 ? l.roads.length === 0 : l.roads.length > 0 && l.roads.every((x) => Number.isInteger(x.to) && ways[leg + 1]![x.to] !== undefined && Object.hasOwn(STOPS, x.stop)))))) return false;
  if (!Object.hasOwn(LASTS, lastOf({ ways }))) return false;
  return ways.every((coasts, leg) => coasts.every((_, i) => {
    const m = chartOf({ ways, path: ways.map((_l, k) => (k === leg ? i : 0)), leg, accounts: [], answers: [] });
    return m.lanes.every((l) => l.points) && m.nights.every((n) => numbers(n, 'currentDir', 'currentSpeed') && WEATHERS.includes(n.weather) && n.ships.length > 0 && n.ships.every((c) => m.lanes[c.lane] && Object.hasOwn(SHIP, c.kind) && Number.isFinite(c.count)));
  }));
}

/** From a run that is between coasts, sail on by the first way there is, so that the coast it leads to is tried as well. */
function sailOn(trial: Run): void {
  chooseCoast(trial, 0);
  const answer = choicesOf(trial).find((c) => c.refusal === null);
  if (answer) answerStop(trial, answer.choice);
}

/** The morning a day is begun again from, or a Dream woken to. */
const soundMorning = ({ morning: m }: SavedSession): boolean =>
  numbers(m, 'seed', 'nightIndex', 'oil', 'lives', 'nextId') && m.buildings.every(soundBuilding) && Array.isArray(m.reports);

const PHASES = ['day', 'dusk', 'night', 'dawn', 'won', 'lost'];
/** Can a coast left at any moment be played on from there? `nights` are those of its chart. */
const soundSession = (s: SavedSession, { nights, lanes }: Pick<MapDef, 'nights' | 'lanes'>): boolean =>
  numbers(s, 'seed', 'oil', 'lives', 'phaseT', 'clock', 'nextId') && nights[s.nightIndex] !== undefined && PHASES.includes(s.phase)
  && (Boolean(s.night) || (s.phase !== 'dusk' && s.phase !== 'night')) && s.buildings.every(soundBuilding) && soundMorning(s) && soundGifts(s) && soundNight(s)
  && (!s.night || (s.night.ships.every((v) => lanes[v.lane]) && s.night.arrivals.every((a) => lanes[a.lane] && Object.hasOwn(SHIP, a.kind) && Number.isFinite(a.t))));

/** Do the books of a run add up to numbers? */
function sums(run: Run): boolean {
  const { income, ...books } = summaryOf(run);
  return [...Object.values(income), ...Object.values(books)].every((x) => typeof x === 'boolean' || Number.isFinite(x));
}

export function readRun(saved: SavedRun | null): Run | null {
  if (!saved) return null;
  try {
    const { leg, stage, accounts, ways, path, calls, answers, woken, session: s } = saved;
    const [closed, chosen] = STAGES[stage].map((n) => leg + n) as [number, number];
    const here = ways[leg]?.[path[leg] ?? 0];
    const sound = here !== undefined && accounts.length === closed && path.length === chosen && answers.length === leg
      && calls.length === Math.max(0, chosen - 1) && path.every((i, k) => ways[k]?.[i] !== undefined)
      && calls.every((stop, k) => ways[k]![path[k]!]!.roads.some((x) => x.to === path[k + 1] && x.stop === stop)) && typeof woken === 'boolean'
      && here.nights[s.nightIndex] !== undefined;
    // There is no such thing as nothing in the books or on the way: JSON writes a lost number so.
    if (!sound || JSON.stringify([accounts, answers, ways]).includes('null')) return null;
    if (!Number.isFinite(saved.seed)) return null;
    if (!accounts.every((a) => a.gifts.every(known) && a.crew.every((id) => Object.hasOwn(TRADES, id)) && numbers(a, 'fields', 'carried') && numbers(a.commission, 'kept', 'clean', 'lanterns'))) return null;
    if (!soundWays(saved) || !soundAnswers(saved) || !soundSession(s, { nights: here.nights, lanes: chartOf(saved).lanes })) return null;
    // Damage can lie deeper than that. Better found on a copy, now, than in the middle of a night.
    const trial = resumeRun(saved);
    if (!sums(trial)) return null;
    if (dreaming(trial) && !sums({ ...trial, session: retryNight(trial.session) })) return null;
    sailOn(trial);
    for (let i = 0; i < TRIAL; i++) stepRun(trial, DT);
    return Number.isFinite(trial.session.oil) ? resumeRun(saved) : null;
  } catch {
    return null;
  }
}

/** What a night brought, every part of it a number. */
const soundReport = (r: SavedSession['reports'][number]): boolean => numbers(r, 'night', 'home', 'scraped', 'lost', 'earned', 'harvest', 'stipend', 'held') && Array.isArray(r.wrecks);

/** The coast is dealt again from the seed it was dealt by. */
export function readChallenge(coast: MapDef, saved: SavedSession | null): Session | null {
  if (!saved) return null;
  try {
    const { seed, morning: m } = saved;
    if (!Number.isSafeInteger(seed) || saved.phase === 'won') return null;
    const map = challengeOf(coast, seed);
    const sound = [saved, m].every((x) => x.mapId === map.id && x.seed === seed && x.nightIndex === saved.nightIndex && typeof x.twice === 'boolean' && x.reports.every(soundReport));
    if (!sound || !soundSession(saved, map)) return null;
    // As with a run: better found on a copy.
    for (const trial of [resumeSession(map, saved), retryNight(resumeSession(map, saved))]) {
      for (let i = 0; i < TRIAL; i++) step(trial, DT);
      if (!Number.isFinite(trial.oil + trial.forecast.trouble)) return null;
    }
    return resumeSession(map, saved);
  } catch {
    return null;
  }
}

export const saveDay = (s: Session): Saved => ({
  morning: s.dayStart,
  today: s.phase === 'day' ? structuredClone({ oil: s.oil, buildings: s.buildings, nextId: s.nextId }) : null,
});

/** Null when the save is damaged or from an older version. */
export function restore(map: MapDef, saved: Saved): Session | null {
  try {
    const { seed, nightIndex, oil, lives, gifts } = saved.morning;
    if (![seed, nightIndex, oil, lives].every(Number.isFinite) || !Array.isArray(gifts)) return null;
    const s = newSession(map, saved.morning.seed, saved.morning);
    if (saved.today) resumeToday(s, saved.today);
    return s;
  } catch {
    return null;
  }
}
