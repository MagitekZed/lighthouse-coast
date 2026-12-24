import { newSession, resumeToday, type Session, type Snapshot, type Today } from '../game/session';
import type { MapDef } from '../game/types';
import { chartOf, nextCoast, resumeRun, stepRun, summaryOf, type Run, type SavedRun } from '../game/run';
import { DT, SHIP } from '../game/tuning';
import { allowedPrint } from '../themes/prints';
import type { Progress, Settings } from './view';

const KEY = 'lighthouse-coast:4';
const RUN_KEY = `${KEY}:run`;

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
export function readRun(saved: SavedRun | null): Run | null {
  if (!saved) return null;
  try {
    const { leg, stage, accounts, route, session: s } = saved;
    const closed = stage === 'coast' ? leg : leg + 1;
    const sound = ['coast', 'leaving', 'over'].includes(stage) && route[leg] !== undefined && accounts.length === closed
      && [s.seed, s.oil, s.lives, s.phaseT, s.clock, s.nextId].every(Number.isFinite)
      && route[leg].nights[s.nightIndex] !== undefined
      && ['day', 'dusk', 'night', 'dawn', 'won', 'lost'].includes(s.phase)
      && (s.night !== null || (s.phase !== 'dusk' && s.phase !== 'night'));
    // There is no such thing as nothing in the books or on the route: JSON writes a lost number so.
    if (!sound || JSON.stringify([accounts, route]).includes('null')) return null;
    // Damage can lie deeper than that. Better found on a copy, now, than in the middle of a night.
    const trial = resumeRun(saved);
    const { income, ...books } = summaryOf(trial);
    if (![...Object.values(income), ...Object.values(books)].every((x) => typeof x === 'boolean' || Number.isFinite(x))) return null;
    const charts = route.map((_, i) => chartOf({ route, leg: i, accounts: [] }));
    if (!charts.every((m) => m.lanes.every((l) => l.points) && m.nights.every((n) => n.ships.every((c) => m.lanes[c.lane])))) return null;
    // A ship aground or home is not asked everything by a few steps, so each is looked over too.
    const { lanes } = charts[leg]!;
    if (s.night && !s.night.ships.every((v) => v.kind in SHIP && lanes[v.lane] && [v.s, v.x, v.y].every(Number.isFinite))) return null;
    nextCoast(trial);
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
