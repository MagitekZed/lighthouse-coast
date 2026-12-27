// The Long Watch: a run up four coasts. It sits above the session, which plays one coast as it
// always has, and holds what carries from one coast to the next.
//
//   newRun -> chooseCoast -> takeBoon -> [ stepRun ... beginDay ] x 3 nights -> leaveCoast
//          -> chooseCoast -> answerStop -> [ ... ] -> leaveCoast -> ... -> over
//
// Day work goes straight to `run.session` through the commands in session.ts.
import { RUN, STOP } from './tuning';
import { rng } from './rng';
import { newSession, resumeSession, saveSession, step, type NightReport, type SavedSession, type Session } from './session';
import { drawWays, runCoast, withDerelict, type Leg } from './maps/run';
import { learntFrom, type TradeId } from './crew';
import { choicesAt, type Answer, type Choice, type ChoiceId, type StopId } from './stops';
import type { MapDef } from './types';
import type { GiftId } from './gifts';
import { payOf, RULES, type Rules } from './rules';

/**
 * `setting-out`: the first coast is still to be chosen. `coast`: one is in play. `leaving`: it is kept
 * and paid for, and the next is to be chosen. `stop`: that is done, and the run calls somewhere on the way.
 */
export type RunStage = 'setting-out' | 'coast' | 'leaving' | 'stop' | 'over';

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
  /** Settled with the man on the quay at dawns; less than nothing where he took. What passed on the quay itself is in the answer. */
  readonly quay: number;
  readonly commission: number;
}

/** The books of one coast. */
export interface Account {
  /** Id of the chart it was sailed on. */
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
  /** Trades the crew learnt there. */
  readonly crew: readonly TradeId[];
  /** Oil left over, and how much of it sails on: all that the last dawn brought, and some of what was saved. */
  readonly unspent: number;
  readonly carried: number;
}

/** What carries between coasts. Plain data. */
interface RunState {
  readonly seed: number;
  /** Leg by leg, every coast the run might call at. All of it is drawn before setting out. */
  readonly ways: readonly (readonly Leg[])[];
  /** Which of them was chosen on each leg, as far as that is settled. */
  readonly path: number[];
  /** What was answered at each stop, the first of them on the way to the second coast. */
  readonly answers: Answer[];
  /** The crew's one Dream has been used. */
  woken: boolean;
  stage: RunStage;
  /** The leg in play, or the one just finished; from 0. */
  leg: number;
  /** Closed books, one for each coast left or lost. */
  readonly accounts: Account[];
}
export interface Run extends RunState {
  /** The coast in play; before setting out, the first there is; and after one is kept or lost, still that one. */
  session: Session;
}
/** A whole run, at any step of it and at any moment of a night. Plain JSON. */
export interface SavedRun extends RunState {
  readonly session: SavedSession;
}

const sum = <T>(xs: readonly T[], of: (x: T) => number): number => xs.reduce((n, x) => n + of(x), 0);

/** Oil that so many fields send each dawn, once their coast is left behind. */
export function sentBy(fields: number, crew: readonly TradeId[] = []): number {
  const { full, left, growers } = RUN.field;
  return Math.min(fields, full) * (crew.includes('growers') ? growers : left.first) + Math.max(0, fields - full) * left.rest;
}
/** Was the Rich Ship let go? */
const letGo = ({ answers }: Pick<RunState, 'answers'>): boolean => answers.some((a) => a.choice === 'still');
/** The ways as they were drawn, but for a ship that was let go: she sails again on the run's last night. */
export const waysOf = (run: Pick<RunState, 'ways' | 'answers'>): RunState['ways'] =>
  (letGo(run) ? [...run.ways.slice(0, -1), run.ways.at(-1)!.map(withDerelict)] : run.ways);
/** The coast chosen for a leg; before any is, the first there is. */
export const legOf = (run: Pick<RunState, 'ways' | 'path' | 'answers'>, leg: number): Leg => waysOf(run)[leg]![run.path[leg] ?? 0]!;
/** The coasts to choose between next; none unless it is time to. */
export const aheadOf = (run: Pick<RunState, 'ways' | 'answers' | 'leg' | 'stage'>): readonly Leg[] =>
  (run.stage === 'setting-out' ? run.ways[0]! : run.stage === 'leaving' ? waysOf(run)[run.leg + 1]! : []);
/** Where the run is calling; null unless it is. */
export const stopOf = (run: Pick<RunState, 'ways' | 'path' | 'answers' | 'leg' | 'stage'>): StopId | null =>
  (run.stage === 'stop' ? legOf(run, run.leg + 1).stop : null);
/** Every trade the crew has learnt, in the order they came. */
export const crewOf = (run: Pick<RunState, 'accounts'>): TradeId[] => run.accounts.flatMap((a) => a.crew);
/** Every gift the run holds, in the order they came. */
export const giftsOf = (run: Pick<Run, 'session'>): GiftId[] =>
  [...run.session.map.run!.gifts, ...run.session.gifts.map((g) => g.id as GiftId)];
/** The ships a leg sees in its three nights, and the oil they would pay if every one came home clean. */
export function tradeOf({ nights }: Leg, { payTimes }: Pick<Rules, 'payTimes'> = RULES): { ships: number; oil: number } {
  const all = nights.flatMap((n) => n.ships);
  return { ships: sum(all, (c) => c.count), oil: sum(all, (c) => c.count * payOf(c.kind, { pay: RUN.pay, bonus: RUN.ease.ship, payTimes })) };
}
export const totalOf = (c: Commission): number => c.kept + c.clean + c.lanterns;

/** What the coasts left behind, and the answers given on the way, bring to a leg: oil to begin it with, and at an ordinary dawn. */
function brought({ accounts, answers }: Pick<RunState, 'accounts' | 'answers'>, leg: number): { aboard: number; sent: number } {
  const before = accounts.slice(0, leg);
  const last = before.at(-1);
  const crew = before.flatMap((a) => a.crew);
  return {
    aboard: (last ? last.carried + totalOf(last.commission) : RUN.startOil) + (answers[leg - 1]?.oil ?? 0),
    sent: sum(before, (a) => sentBy(a.fields, crew)) + sum(answers.slice(0, leg), (a) => a.sends),
  };
}

/** The chart in play. Everything the run brings to it follows from the books of the coasts before, and what was answered since. */
export function chartOf(run: Pick<RunState, 'ways' | 'path' | 'leg' | 'accounts' | 'answers'>): MapDef {
  const { leg } = run;
  const at = legOf(run, leg);
  const before = run.accounts.slice(0, leg);
  const { aboard, sent } = brought(run, leg);
  const answer = run.answers[leg - 1]?.choice;
  const { sends, dawns } = STOP.row;
  return runCoast(
    at, aboard, at.nights.map((_, i) => sent + (answer === 'row' && i < dawns ? sends : 0)),
    {
      // The first leg's seed was drawn for this run alone, so it can draw the gifts as well, whichever way is taken.
      seed: run.ways[0]![0]!.seed, gifts: before.flatMap((a) => a.gifts), crew: before.flatMap((a) => a.crew),
      pledge: answer === 'back' || answer === 'advance' ? answer : null, ...(letGo(run) && { letGo: true as const }),
    },
  );
}

const land = (run: RunState): Session => newSession(chartOf(run), legOf(run, run.leg).seed);

export function newRun(seed: number): Run {
  const start: RunState = {
    seed, ways: drawWays(rng(seed)), path: [], answers: [], woken: false, stage: 'setting-out', leg: 0, accounts: [],
  };
  return { ...start, session: land(start) };
}

/** Settle which coast comes next. The first is begun at once; on the way to any other there is a stop. */
export function chooseCoast(run: Run, i: number): boolean {
  if (!aheadOf(run)[i]) return false;
  run.path.push(i);
  if (run.stage === 'leaving') {
    run.stage = 'stop';
    return true;
  }
  run.stage = 'coast';
  run.session = land(run);
  return true;
}

/** Oil the next coast would be begun with, as things stand between two of them. */
export const purseOf = (run: Run): number => brought(run, run.leg + 1).aboard;

/** What may be answered where the run is calling; nothing anywhere else. */
export function choicesOf(run: Run): Choice[] {
  const stop = stopOf(run);
  if (!stop) return [];
  const next = run.leg + 1;
  const { aboard, sent } = brought(run, next);
  return choicesAt(stop, {
    aboard, sent, slept: run.answers.some((a) => a.choice === 'sleep'), letGo: letGo(run), last: next === run.ways.length - 1,
    // What the run's very last dawn brings can no longer be spent.
    dawns: sum(run.ways.slice(next), (coasts) => coasts[0]!.nights.length) - 1,
  });
}

/** Give an answer, sail on, and wake on the first morning of the next coast. */
export function answerStop(run: Run, id: ChoiceId): boolean {
  const answer = choicesOf(run).find((c) => c.choice === id);
  if (!answer || answer.refusal !== null) return false;
  const { stop, choice, oil, sends } = answer;
  run.answers.push({ stop, choice, oil, sends });
  run.leg++;
  run.stage = 'coast';
  run.session = land(run);
  return true;
}

export const lastLeg = (run: Pick<RunState, 'leg' | 'ways'>): boolean => run.leg === run.ways.length - 1;

/** The crew slept at Slack Water, and has not woken since. */
export const dreaming = (run: Pick<RunState, 'answers' | 'woken'>): boolean => !run.woken && run.answers.some((a) => a.choice === 'sleep');
/** May the night just gone be taken for a dream? The run's last night never is. */
export const canWake = (run: Run): boolean => run.stage === 'coast' && dreaming(run) && ['dawn', 'won', 'lost'].includes(run.session.phase)
  && !(lastLeg(run) && run.session.nightIndex === run.session.map.nights.length - 1);
/** Wake on the morning before it, with all as it stood then. */
export function wake(run: Run): boolean {
  if (!canWake(run)) return false;
  run.woken = true;
  // What was only dreamt has not been played twice.
  run.session = newSession(run.session.map, run.session.seed, run.session.dayStart);
  return true;
}
/** Let a lost coast be lost, though the crew could still have woken. */
export function giveIn(run: Run): boolean {
  if (run.stage !== 'coast' || run.session.phase !== 'lost') return false;
  closeBooks(run, 'over');
  return true;
}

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
  const dawned = s.phase === 'won' && last ? last.earned + last.harvest + last.stipend + last.sent : 0;
  return {
    coast: legOf(run, run.leg).coast, name: s.map.name,
    nights: reports.length - (s.phase === 'lost' ? 1 : 0),
    home: sum(reports, (r) => r.home), clean, lost: sum(reports, (r) => r.lost), lanterns: s.lives,
    income: {
      ships: sum(reports, (r) => r.earned), stipend: dawns((r) => r.stipend), fields: dawns((r) => r.harvest),
      sent: dawns((r) => r.sent), quay: dawns((r) => r.quay), commission: totalOf(commission),
    },
    commission,
    fields: s.buildings.filter((b) => b.kind === 'field').length,
    gifts: s.gifts.map((g) => g.id as GiftId),
    crew: moving ? learntFrom(s.buildings, s.map.run!.crew) : [],
    unspent, carried: moving ? dawned + Math.min(RUN.carry, unspent - dawned) : 0,
  };
}

function closeBooks(run: Run, stage: RunStage): void {
  run.accounts.push(accountOf(run));
  run.stage = stage;
}

/** Advance by one fixed step. The run is over when a coast is lost, unless the crew can still wake. */
export function stepRun(run: Run, dt: number): void {
  if (run.stage === 'setting-out') return;
  step(run.session, dt);
  if (run.session.phase === 'lost' && !canWake(run)) giveIn(run);
}

/** After a coast's last dawn: leave the buildings, and take the commission. From the last coast there is only the end. */
export function leaveCoast(run: Run): boolean {
  if (run.stage !== 'coast' || run.session.phase !== 'won') return false;
  closeBooks(run, lastLeg(run) ? 'over' : 'leaving');
  return true;
}

export interface Summary extends Pick<Account, 'nights' | 'home' | 'clean' | 'lost' | 'income'> {
  readonly won: boolean;
}
/** The run so far, coast in play included. */
export function summaryOf(run: Run): Summary {
  const all = run.stage === 'coast' || run.stage === 'setting-out' ? [...run.accounts, accountOf(run)] : run.accounts;
  const oil = (k: keyof Income): number => sum(all, (a) => a.income[k]);
  return {
    won: run.stage === 'over' && run.session.phase === 'won',
    nights: sum(all, (a) => a.nights), home: sum(all, (a) => a.home), clean: sum(all, (a) => a.clean), lost: sum(all, (a) => a.lost),
    income: { ships: oil('ships'), stipend: oil('stipend'), fields: oil('fields'), sent: oil('sent'), quay: oil('quay'), commission: sum(run.accounts, (a) => a.income.commission) },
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
