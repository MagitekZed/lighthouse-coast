// The keeper's record of finished runs, best first.
import { summaryOf, type Run } from '../game/run';

export interface Watch {
  /** Coasts kept to their last dawn. */
  readonly coasts: number;
  readonly home: number;
  readonly lost: number;
}
export const WATCHES_KEPT = 3;

export function watchOf(run: Run): Watch {
  const { home, lost } = summaryOf(run);
  const { phase } = run.session;
  // A coast lost for good has its books closed as well; one kept to its last dawn may not have been left yet.
  const coasts = run.accounts.length - (run.stage === 'over' && phase === 'lost' ? 1 : 0) + (run.stage === 'coast' && phase === 'won' ? 1 : 0);
  return { coasts, home, lost };
}

const better = (a: Watch, b: Watch): number => b.coasts - a.coasts || b.home - a.home || a.lost - b.lost;
/** One that kept no coast is not worth remembering. */
export const withWatch = (best: readonly Watch[], w: Watch): Watch[] =>
  (w.coasts === 0 ? [...best] : [...best, w].sort(better).slice(0, WATCHES_KEPT));
/** No run has done better than this one. */
export const isBest = (best: readonly Watch[], w: Watch): boolean => best[0] === undefined || better(best[0], w) >= 0;
