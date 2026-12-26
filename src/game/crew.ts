// What the crew of The Long Watch learns. Nobody chooses a trade: it comes of what stands on a coast
// when it is left, and it leans the next coast the way the last one was kept.
import type { BuildKind } from './types';
import { CREW, RUN } from './tuning';
import type { Rules } from './rules';

export type TradeId = 'lampwrights' | 'glaziers' | 'bellfounders' | 'growers';

export interface TradeDef {
  readonly name: string;
  readonly text: string;
  /** What teaches it. */
  readonly kind: BuildKind;
  readonly rules: Partial<Rules>;
}

export const TRADES: Readonly<Record<TradeId, TradeDef>> = {
  lampwrights: { name: 'Lampwrights', kind: 'lamp', rules: { firstLens: true }, text: 'The first lens you fit on each coast is free.' },
  glaziers: { name: 'Glaziers', kind: 'mirror', rules: { mirrorTrack: false }, text: 'Mirrors need no track.' },
  bellfounders: { name: 'Bellfounders', kind: 'buoy', rules: { firstBuoy: true }, text: 'The first bell buoy on each coast is free.' },
  // Fields that have been left are the run's to count, not the coast's: see `sentBy`.
  growers: {
    name: 'Growers', kind: 'field', rules: {},
    text: `Each of the first ${RUN.field.full} fields left on a coast sends ${RUN.field.growers} oil a dawn, not ${RUN.field.left.first}.`,
  },
};
export const TRADE_IDS = Object.keys(TRADES) as TradeId[];

export const withTrade = (r: Rules, id: TradeId): Rules => ({ ...r, ...TRADES[id].rules });

/** The trades this coast teaches a crew that knows these already. */
export const learntFrom = (built: readonly { readonly kind: BuildKind }[], known: readonly TradeId[]): TradeId[] =>
  TRADE_IDS.filter((id) => !known.includes(id) && built.filter((b) => b.kind === TRADES[id].kind).length >= CREW[TRADES[id].kind]);
