// The count on leaving a coast: what is told when, and how much oil is aboard by then. The
// controller keeps its time and sounds it, the leaving sheet shows it, and both read this list.
import type { Account } from '../game/run';

export type Part = 'income' | 'dawn' | 'oil' | 'kept' | 'ship' | 'lantern' | 'behind' | 'ahead';
export interface Beat {
  /** Seconds after the sheet has opened. */
  readonly at: number;
  readonly part: Part;
  /** Which one of its part this is, from 0. */
  readonly step: number;
  /** Oil to begin the next coast with, as far as it has been counted. */
  readonly aboard: number;
}

/** The oil this coast brought in while it was kept, by where it came from. Sources that gave nothing are left out. In `quarantine` the harbour pays only once, on arrival. */
export const incomeOf = ({ income }: Account, quarantine = false): (readonly [string, number])[] => ([
  ['Paid by ships', income.ships], ['Fields here', income.fields], ['Fields elsewhere', income.sent], [quarantine ? 'Paid on arrival' : 'Harbour stipend', income.stipend],
  ['The man on the quay', income.quay],
] as const).filter(([k, n]) => (k === 'The man on the quay' ? n !== 0 : n > 0));

/** However many ships came home, telling them takes no longer than this. */
const SHIPS = 1.4;

export function beatsOf(a: Account): Beat[] {
  const { kept, clean, lanterns } = a.commission;
  const out: Beat[] = [];
  let at = 0.6;
  let aboard = a.unspent;
  const tell = (part: Part, step: number, to: number, wait: number): void => {
    out.push({ at, part, step, aboard: to });
    at += wait;
  };
  /** Told one by one, but the last always lands on the whole sum. */
  const each = (part: Part, n: number, oil: number, gap: number): void => {
    for (let i = 0; i < n; i++) tell(part, i, aboard + Math.round((oil * (i + 1)) / n), gap);
    aboard += oil;
    if (n > 0) at += 0.35;
  };
  incomeOf(a).forEach((_, i) => tell('income', i, aboard, 0.3));
  at += 0.35;
  tell('dawn', 0, aboard, 0.55);
  aboard = a.carried;
  tell('oil', 0, aboard, 0.75);
  aboard += kept;
  tell('kept', 0, aboard, 0.7);
  each('ship', a.clean, clean, Math.min(0.14, SHIPS / Math.max(1, a.clean)));
  each('lantern', a.lanterns, lanterns, 0.26);
  tell('behind', 0, aboard, 0.9);
  tell('ahead', 0, aboard, 0);
  return out;
}

export interface Told {
  /** How many of each part have been told. */
  readonly told: Readonly<Record<Part, number>>;
  readonly aboard: number;
  /** Nothing more to come. */
  readonly done: boolean;
}
export function toldBy(a: Account, seconds: number): Told {
  const beats = beatsOf(a);
  const told: Record<Part, number> = { income: 0, dawn: 0, oil: 0, kept: 0, ship: 0, lantern: 0, behind: 0, ahead: 0 };
  let aboard = a.unspent;
  let n = 0;
  for (const b of beats) {
    if (b.at > seconds) break;
    told[b.part]++;
    aboard = b.aboard;
    n++;
  }
  return { told, aboard, done: n === beats.length };
}
