import { newSession, resumeToday, retryNight, type SavedSession, type Session, type Snapshot, type Today } from '../game/session';
import { GIFTS } from '../game/gifts';
import { TRADES } from '../game/crew';
import { STOPS } from '../game/stops';
import { FLIPS } from '../game/flip';
import type { MapDef, Vec2 } from '../game/types';
import { answerStop, chartOf, chooseCoast, choicesOf, dreaming, resumeRun, stepRun, summaryOf, type Run, type RunStage, type SavedRun } from '../game/run';
import { DT, SHIP } from '../game/tuning';
import { allowedPrint } from '../themes/prints';
import type { Progress, Settings } from './view';

const KEY = 'lighthouse-coast:4';
const RUN_KEY = `${KEY}:run:4`;
/** Where runs were kept before they had gifts, before the way forked, and before coasts changed places. They cannot be played on. */
const OLD_RUN_KEYS = [`${KEY}:run`, `${KEY}:run:2`, `${KEY}:run:3`];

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
/** The run has a slot to itself: it is written often, and neither slot can spoil the other. */
export const openSlots = (): { file: Slot; run: Slot } => ({ file: new Slot(KEY), run: new Slot(RUN_KEY) });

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
}

const fresh = (): SaveFile => ({
  progress: { marks: {}, unlocked: 0, bestNights: 0, bestHome: 0, underway: {}, resume: null, last: 'coast', watches: [], told: [] },
  settings: {
    music: 0.7,
    effects: 0.8,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dimLight: false,
  },
  coasts: {},
});

export function load(slot: Slot): SaveFile {
  const base = fresh();
  try {
    const data = (slot.read() ?? {}) as Partial<SaveFile>;
    const progress = { ...base.progress, ...data.progress };
    progress.marks ??= {};
    progress.underway ??= {};
    if (!Array.isArray(progress.printsSeen)) progress.printsSeen = [];
    if (!Array.isArray(progress.told)) progress.told = [];
    progress.watches = (Array.isArray(progress.watches) ? progress.watches : [])
      .filter((w) => [w?.coasts, w?.home, w?.lost].every(Number.isFinite));
    const settings = { ...base.settings, ...data.settings };
    settings.print = allowedPrint(settings.print, progress);
    return { progress, settings, coasts: data.coasts ?? {} };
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
/** Steps a saved run must be able to take before it is trusted: enough for every ship at sea to be sailed and lit. */
const TRIAL = 3;
/** Does each of these fields hold a number? */
const numbers = <T extends object>(x: T, ...keys: (keyof T)[]): boolean => keys.every((k) => Number.isFinite(x[k]));
const known = (id: string): boolean => Object.hasOwn(GIFTS, id);

/** The gifts taken here and on offer, and whether there is any time to take one. */
const soundGifts = ({ phase, gifts, boons, morning }: SavedSession): boolean =>
  [...gifts, ...morning.gifts].every((g) => known(g.id) && Number.isFinite(g.night)) && boons.every(known)
  && (boons.length === 0 || phase === 'day' || phase === 'dawn');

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
    && n.ships.every((v) => v.kind in SHIP && numbers(v, 's', 'x', 'y') && [v.lamps, v.since].every((p) => p.length === 2 && p.every(Number.isFinite)));
}

/** At each stage of a run: how many books are closed, and coasts chosen, beyond the legs already sailed. */
const STAGES: Readonly<Record<RunStage, readonly [closed: number, chosen: number]>> = {
  'setting-out': [0, 0], coast: [0, 1], leaving: [1, 1], stop: [1, 2], over: [1, 1],
};

/** Every coast the run may still call at, each a chart that can be sailed. */
function soundWays({ ways }: SavedRun): boolean {
  if (!ways.every((coasts, leg) => coasts.length > 0 && coasts.every((l) => l.leg === leg && FLIPS.includes(l.flip) && (leg === 0 ? l.stop === null : Object.hasOwn(STOPS, l.stop!))))) return false;
  return ways.every((coasts, leg) => coasts.every((_, i) => {
    const m = chartOf({ ways, path: ways.map((_l, k) => (k === leg ? i : 0)), leg, accounts: [], answers: [] });
    return m.lanes.every((l) => l.points) && m.nights.every((n) => n.ships.length > 0 && n.ships.every((c) => m.lanes[c.lane] && Object.hasOwn(SHIP, c.kind) && Number.isFinite(c.count)));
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
  numbers(m, 'seed', 'nightIndex', 'oil', 'lives', 'nextId') && Array.isArray(m.buildings) && Array.isArray(m.reports);

/** Do the books of a run add up to numbers? */
function sums(run: Run): boolean {
  const { income, ...books } = summaryOf(run);
  return [...Object.values(income), ...Object.values(books)].every((x) => typeof x === 'boolean' || Number.isFinite(x));
}

export function readRun(saved: SavedRun | null): Run | null {
  if (!saved) return null;
  try {
    const { leg, stage, accounts, ways, path, answers, woken, session: s } = saved;
    const [closed, chosen] = STAGES[stage].map((n) => leg + n) as [number, number];
    const here = ways[leg]?.[path[leg] ?? 0];
    const sound = here !== undefined && accounts.length === closed && path.length === chosen && answers.length === leg
      && path.every((i, k) => ways[k]?.[i] !== undefined) && typeof woken === 'boolean'
      && [s.seed, s.oil, s.lives, s.phaseT, s.clock, s.nextId].every(Number.isFinite)
      && here.nights[s.nightIndex] !== undefined
      && ['day', 'dusk', 'night', 'dawn', 'won', 'lost'].includes(s.phase)
      && (s.night !== null || (s.phase !== 'dusk' && s.phase !== 'night'));
    // There is no such thing as nothing in the books or on the way, but that no stop lies before the first coast: JSON writes a lost number so.
    if (!sound || JSON.stringify([accounts, answers, ways.map((l) => l.map((x) => ({ ...x, stop: 0 })))]).includes('null')) return null;
    if (!accounts.every((a) => a.gifts.every(known) && a.crew.every((id) => Object.hasOwn(TRADES, id)))) return null;
    if (!soundWays(saved) || !soundMorning(s) || !soundGifts(s) || !soundNight(s)) return null;
    // Damage can lie deeper than that. Better found on a copy, now, than in the middle of a night.
    const trial = resumeRun(saved);
    if (!sums(trial)) return null;
    if (s.night && !s.night.ships.every((v) => trial.session.map.lanes[v.lane])) return null;
    if (dreaming(trial) && !sums({ ...trial, session: retryNight(trial.session) })) return null;
    sailOn(trial);
    for (let i = 0; i < TRIAL; i++) stepRun(trial, DT);
    return Number.isFinite(trial.session.oil) ? resumeRun(saved) : null;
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
