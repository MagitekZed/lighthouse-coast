// The Long Watch: a run up four coasts. It sits above the session, which plays one coast as it
// always has, and holds what carries from one coast to the next.
//
//   newRun -> takeBoon -> [ stepRun ... beginDay ] x 3 nights -> leaveCoast -> nextCoast -> ... -> leaveCoast -> over
//
// Day work goes straight to `run.session` through the commands in session.ts.
import { RUN } from './tuning';
import { rng } from './rng';
import { newSession, resumeSession, saveSession, step, type NightReport, type SavedSession, type Session } from './session';
import { drawRoute, runCoast, type Leg } from './maps/run';
import type { MapDef } from './types';
import type { GiftId } from './gifts';

/** `coast`: a coast is in play. `leaving`: it is kept and paid for, and the next lies ahead. */
export type RunStage = 'coast' | 'leaving' | 'over';

/** What the harbour pays on leaving, part by part. */
export interface Commission {
  /** For keeping the coast at all. */
  readonly kept: number;
  /** For ships brought home without a scrape. */
  readonly clean: number;
  /** For lanterns still lit. */
  readonly lanterns: number;
}

/** Oil brought in, by where it came from. */
export interface Income {
  readonly ships: number;
  readonly stipend: number;
  /** Fields on the coast itself. */
  readonly fields: number;
  /** Fields on coasts already left. */
  readonly sent: number;
  readonly commission: number;
}

/** The books of one coast. */
export interface Account {
  /** Id of the campaign coast it was sailed on. */
  readonly coast: string;
  readonly name: string;
  readonly nights: number;
  readonly home: number;
  /** Of those home, the ones that never touched rock. */
  readonly clean: number;
  readonly lost: number;
  readonly lanterns: number;
  readonly income: Income;
  readonly commission: Commission;
  /** Fields standing. Once the coast is left they send oil to the end of the run. */
  readonly fields: number;
  /** Gifts taken there. They sail on with the crew. */
  readonly gifts: readonly GiftId[];
  /** Oil left over, and how much of it sails on: all that the last dawn brought, and some of what was saved. */
  readonly unspent: number;
  readonly carried: number;
}

/** What carries between coasts. Plain data. */
interface RunState {
  readonly seed: number;
  /** Every leg of the way, drawn before setting out. */
  readonly route: readonly Leg[];
  stage: RunStage;
  /** The leg in play, or the one just finished; from 0. */
  leg: number;
  /** Closed books, one for each coast left or lost. */
  readonly accounts: Account[];
}
export interface Run extends RunState {
  /** The coast in play; while leaving and when over, the coast just finished. */
  session: Session;
}
/** A whole run, at any step of it and at any moment of a night. Plain JSON. */
export interface SavedRun extends RunState {
  readonly session: SavedSession;
}

const sum = <T>(xs: readonly T[], of: (x: T) => number): number => xs.reduce((n, x) => n + of(x), 0);

/** Oil that so many fields send each dawn, once their coast is left behind. */
export function sentBy(fields: number): number {
  const { full, left } = RUN.field;
  return Math.min(fields, full) * left.first + Math.max(0, fields - full) * left.rest;
}
/** Every gift the run holds, in the order they came. */
export const giftsOf = (run: Pick<Run, 'session'>): GiftId[] =>
  [...run.session.map.run!.gifts, ...run.session.gifts.map((g) => g.id as GiftId)];
export const totalOf = (c: Commission): number => c.kept + c.clean + c.lanterns;

/** The chart in play. Everything the run brings to it follows from the books of the coasts before. */
export function chartOf(run: Pick<RunState, 'route' | 'leg' | 'accounts'>): MapDef {
  const before = run.accounts.slice(0, run.leg);
  const last = before.at(-1);
  return runCoast(
    run.route[run.leg]!, run.leg,
    last ? last.carried + totalOf(last.commission) : RUN.startOil,
    sum(before, (a) => sentBy(a.fields)),
    // The first leg's seed was drawn for this run alone, so it can draw the gifts as well.
    { seed: run.route[0]!.seed, gifts: before.flatMap((a) => a.gifts) },
  );
}

export function newRun(seed: number): Run {
  const start: RunState = { seed, route: drawRoute(rng(seed)), stage: 'coast', leg: 0, accounts: [] };
  return { ...start, session: newSession(chartOf(start), start.route[0]!.seed) };
}

export const lastLeg = (run: Pick<RunState, 'leg' | 'route'>): boolean => run.leg === run.route.length - 1;

/** The books of the coast in play as they stand, or would if it were left now. */
export function accountOf(run: Run): Account {
  const s = run.session;
  const { reports } = s;
  const clean = sum(reports, (r) => r.home - r.scraped);
  const moving = !lastLeg(run) && s.phase !== 'lost';
  const commission: Commission = moving
    ? { kept: RUN.commission.kept, clean: clean * RUN.commission.clean, lanterns: s.lives * RUN.commission.lantern }
    : { kept: 0, clean: 0, lanterns: 0 };
  // The run ends on its last dawn, before anything it brings could be spent. Only the ships have paid.
  const dawns = (of: (r: NightReport) => number): number =>
    sum(reports.filter((r) => !lastLeg(run) || r.night < s.map.nights.length - 1), of);
  const unspent = Math.floor(s.oil);
  const last = reports.at(-1);
  const brought = s.phase === 'won' && last ? last.earned + last.harvest + last.stipend + last.sent : 0;
  return {
    coast: run.route[run.leg]!.coast, name: s.map.name,
    nights: reports.length - (s.phase === 'lost' ? 1 : 0),
    home: sum(reports, (r) => r.home), clean, lost: sum(reports, (r) => r.lost), lanterns: s.lives,
    income: {
      ships: sum(reports, (r) => r.earned), stipend: dawns((r) => r.stipend), fields: dawns((r) => r.harvest),
      sent: dawns((r) => r.sent), commission: totalOf(commission),
    },
    commission,
    fields: s.buildings.filter((b) => b.kind === 'field').length,
    gifts: s.gifts.map((g) => g.id as GiftId),
    unspent, carried: moving ? brought + Math.min(RUN.carry, unspent - brought) : 0,
  };
}

function closeBooks(run: Run, stage: RunStage): void {
  run.accounts.push(accountOf(run));
  run.stage = stage;
}

/** Advance by one fixed step. The run is over when a coast is lost. */
export function stepRun(run: Run, dt: number): void {
  step(run.session, dt);
  if (run.stage === 'coast' && run.session.phase === 'lost') closeBooks(run, 'over');
}

/** After a coast's last dawn: leave the buildings, and take the commission. From the last coast there is only the end. */
export function leaveCoast(run: Run): boolean {
  if (run.stage !== 'coast' || run.session.phase !== 'won') return false;
  closeBooks(run, lastLeg(run) ? 'over' : 'leaving');
  return true;
}

/** Sail on, and wake on the first morning of the next coast. */
export function nextCoast(run: Run): boolean {
  if (run.stage !== 'leaving') return false;
  run.leg++;
  run.stage = 'coast';
  run.session = newSession(chartOf(run), run.route[run.leg]!.seed);
  return true;
}

export interface Summary extends Pick<Account, 'nights' | 'home' | 'clean' | 'lost' | 'income'> {
  readonly won: boolean;
}
/** The run so far, coast in play included. */
export function summaryOf(run: Run): Summary {
  const all = run.stage === 'coast' ? [...run.accounts, accountOf(run)] : run.accounts;
  const oil = (k: keyof Income): number => sum(all, (a) => a.income[k]);
  return {
    won: run.stage === 'over' && run.session.phase === 'won',
    nights: sum(all, (a) => a.nights), home: sum(all, (a) => a.home), clean: sum(all, (a) => a.clean), lost: sum(all, (a) => a.lost),
    income: { ships: oil('ships'), stipend: oil('stipend'), fields: oil('fields'), sent: oil('sent'), commission: sum(run.accounts, (a) => a.income.commission) },
  };
}

export const saveRun = (run: Run): SavedRun => {
  const { session, ...state } = run;
  return { ...structuredClone(state), session: saveSession(session) };
};

/** Take a run up again at the very step it was saved. Throws if the save is damaged. */
export function resumeRun(saved: SavedRun): Run {
  const { session, ...state } = saved;
  const run = structuredClone(state);
  return { ...run, session: resumeSession(chartOf(run), session) };
}
