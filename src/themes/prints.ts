// The prints a player can own: what each is called, how it is earned, a scrap of it to look
// at, and where to load the rest from. Everything else about a theme stays unloaded until
// it is worn, so this file must not import one.
import type { Progress } from '../app/view';
import { CAMPAIGN } from '../game/maps';
import { CHART_SCRAP, LINOCUT_SCRAP, type Scrap } from './scraps';
import type { Theme } from './theme';

export type PrintId = 'linocut' | 'chart';
/** Everybody has this one. */
export const FIRST_PRINT: PrintId = 'linocut';

export interface PrintInfo {
  readonly id: PrintId;
  readonly name: string;
  /** Said of it while it is locked. */
  readonly earn: string;
  earned(progress: Readonly<Progress>): boolean;
  readonly scrap: Scrap;
  load(): Promise<Theme>;
}

export const PRINTS: readonly PrintInfo[] = [
  {
    id: 'linocut', name: 'Linocut', earn: '', earned: () => true, scrap: LINOCUT_SCRAP,
    load: async () => (await import('./linocut')).theme,
  },
  {
    id: 'chart', name: 'Sea Chart', earn: 'Finish the campaign to earn this print',
    // One already hung stays, however the campaign grows.
    earned: (p) => Boolean(p.prints?.includes('chart') || p.printsSeen?.includes('chart')) || CAMPAIGN.every((m) => p.marks[m.id]?.kept), scrap: CHART_SCRAP,
    load: async () => (await import('./chart')).theme,
  },
];

export const unlockedPrints = (progress: Readonly<Progress>): PrintId[] =>
  PRINTS.filter((p) => p.earned(progress)).map((p) => p.id);

/** Write down what is earned by now, so that it stays however the campaign grows. */
export function keepPrints(progress: Progress): void {
  // Finished when there were nine coasts, and never written down. Since there have been ten, keeping the ninth opens one more than this,
  // and whoever finished those ten had it written down at once.
  const tenth = CAMPAIGN.findIndex((m) => m.id === 'long-gallery');
  const finished = progress.unlocked === tenth - 1 && CAMPAIGN.slice(0, tenth).every((m) => progress.marks[m.id]?.kept);
  progress.prints = [...new Set([...unlockedPrints(progress).filter((id) => id !== FIRST_PRINT), ...(finished ? ['chart' as const] : [])])];
}

/** What to print in, whatever a save file or a button asks for. */
export function allowedPrint(wanted: unknown, progress: Readonly<Progress>): PrintId {
  return unlockedPrints(progress).find((id) => id === wanted) ?? FIRST_PRINT;
}
