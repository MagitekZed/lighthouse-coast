import { newSession, resumeToday, type Session, type Snapshot, type Today } from '../game/session';
import type { MapDef } from '../game/types';
import { allowedPrint } from '../themes/prints';
import type { Progress, Settings } from './view';

const KEY = 'lighthouse-coast:3';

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
  progress: { marks: {}, unlocked: 0, bestNights: 0, bestHome: 0, underway: {}, resume: null },
  settings: {
    music: 0.7,
    effects: 0.8,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dimLight: false,
  },
  coasts: {},
});

export function load(): SaveFile {
  const base = fresh();
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SaveFile>;
    const progress = { ...base.progress, ...data.progress };
    progress.marks ??= {};
    progress.underway ??= {};
    if (!Array.isArray(progress.printsSeen)) progress.printsSeen = [];
    const settings = { ...base.settings, ...data.settings };
    settings.print = allowedPrint(settings.print, progress);
    return { progress, settings, coasts: data.coasts ?? {} };
  } catch {
    return base;
  }
}

export function store(file: SaveFile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(file));
  } catch {
    // Private browsing or a full disk: the game still plays, it just won't remember.
  }
}

export const saveDay = (s: Session): Saved => ({
  morning: s.dayStart,
  today: s.phase === 'day' ? structuredClone({ oil: s.oil, buildings: s.buildings, nextId: s.nextId }) : null,
});

/** Null when the save is damaged or from an older version. */
export function restore(map: MapDef, saved: Saved): Session | null {
  try {
    const { mods } = saved.morning;
    if (![mods.stipend, mods.fixTime, mods.handOil, mods.upkeepOff].every(Number.isFinite)) return null;
    const s = newSession(map, saved.morning.seed, saved.morning);
    if (saved.today) resumeToday(s, saved.today);
    return s;
  } catch {
    return null;
  }
}
