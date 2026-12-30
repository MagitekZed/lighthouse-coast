// The stops between the coasts of a run: what is offered, what each answer does, and the Dream that
// a night's sleep brings.
import { describe, expect, it } from 'vitest';
import type { Building, BuildKind, MapDef, RunTerms, Ship, ShipKind, WaterId } from './types';
import { COLS, DT, GIFT, LENS, ROWS, RUN, STOP } from './tuning';
import { rng } from './rng';
import {
  accountOf, aheadOf, answerStop, canWake, chartOf, chooseCoast, choicesOf, crewOf, dreaming, giftsOf, giveIn, isSeen, lastLeg, leaveCoast, legOf, newRun,
  purseOf, resumeRun, saveRun, stepRun, stopOf, summaryOf, totalOf, tradeOf, wake, waysOf, type Run,
} from './run';
import { clash, GIFT_IDS, GIFTS, offersOf, withGift, type GiftId } from './gifts';
import { TRADE_IDS, TRADES, type TradeId } from './crew';
import { payOf, rulesOf, type Rules } from './rules';
import { unchartedLanes } from './forecast';
import { makeEmitters } from './light';
import { RUN_LEGS, withDerelict } from './maps/run';
import { beginDay, hold, lensPrice, lightLamps, newSession, place, release, setLens, step, takeBoon, type Session } from './session';
import { askable, choicesAt, forfeit, settle, STOP_IDS, STOPS, type Call, type ChoiceId, type Pledge, type StopId } from './stops';
import { seaOf } from './hours';
import { makeNight } from './night';
import { makeShip, sail } from './ships';
import { at, building, calm, coast, decline, json, until } from './testkit';
import { buildWorld } from './world';

interface Touched { readonly scraped?: number; readonly lost?: number }
type Three = readonly [StopId, StopId, StopId];

/** A run that calls at these stops, whichever way it takes. Unless told otherwise no ship ever sails on it. */
function setOut(stops: Three, { ships = false, seed = 1, water }: { ships?: boolean; seed?: number; water?: WaterId | undefined } = {}): Run {
  const drawn = newRun(seed);
  const ways = drawn.ways.map((places, leg) => places.map((p) => ({
    ...p, roads: p.roads.map((x) => ({ ...x, stop: stops[leg]! })), nights: ships ? p.nights : p.nights.map((n) => ({ ...n, ships: [] })), ...(water && { water }),
  })));
  const run: Run = { ...drawn, ways };
  chooseCoast(run, 0);
  decline(run.session);
  return run;
}
/** A night on which these ships touch bottom: some pulled off, some lost. */
function night(run: Run, { scraped = 0, lost = 0 }: Touched = {}): void {
  lightLamps(run.session);
  Object.assign(run.session.night!, { home: scraped, scraped, lost });
  for (let i = 0; i < 9999 && ['dusk', 'night'].includes(run.session.phase); i++) stepRun(run, DT);
  decline(run.session);
}
/** Sleep through the rest of a coast on which ships sail, as if none did. */
function idle(run: Run): Run {
  while (run.session.phase !== 'won') {
    if (run.session.phase === 'dawn') beginDay(run.session);
    lightLamps(run.session);
    run.session.night = { ...run.session.night!, arrivals: [] };
    until(run.session, 'dawn', 'won');
    decline(run.session);
  }
  return run;
}
/** The rest of a coast, to its last dawn. */
function keep(run: Run, ...nights: readonly Touched[]): Run {
  for (let i = 0; run.session.phase !== 'won'; i++) {
    if (run.session.phase === 'dawn') beginDay(run.session);
    night(run, nights[i]);
  }
  return run;
}
/** Leave a kept coast for the next stop. */
const call = (run: Run): Run => {
  expect([leaveCoast(run), chooseCoast(run, 0), run.stage]).toEqual([true, true, 'stop']);
  return run;
};
const answer = (run: Run, id: ChoiceId): Run => {
  expect(answerStop(run, id), id).toBe(true);
  return run;
};
const copy = (run: Run): Run => resumeRun(json(saveRun(run)));
let cells = 0;
/** Set these up without paying for them, out of the way of everything. */
const stand = (run: Run, kind: BuildKind, count: number): Run => {
  for (let i = 0; i < count; i++) run.session.buildings.push(building(kind, at(cells++ % 40, 2 + (Math.floor(cells / 40) % 20))));
  return run;
};
const choice = (run: Run, id: ChoiceId) => choicesOf(run).find((c) => c.choice === id)!;
const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);

/** What a run at a stop brings aboard with this answer, and then at every dawn to its end. */
function course(from: Run, id: ChoiceId, ...nights: readonly Touched[]): { aboard: number; dawns: number[]; sent: number; quay: number } {
  const run = answer(copy(from), id);
  const aboard = run.session.oil;
  const dawns: number[] = [];
  for (let n = 0; ; n++) {
    const before = run.session.oil;
    night(run, nights[n]);
    dawns.push(run.session.oil - before);
    if (run.session.phase === 'dawn') { beginDay(run.session); continue; }
    leaveCoast(run);
    if (run.stage === 'over') break;
    chooseCoast(run, 0);
    answer(run, 'pass');
  }
  const { sent, quay } = summaryOf(run).income;
  return { aboard, dawns, sent, quay };
}
/** The same against an answer that changes nothing. */
function against(from: Run, id: ChoiceId, ...nights: readonly Touched[]): ReturnType<typeof course> {
  const [a, b] = [course(from, id, ...nights), course(from, 'pass', ...nights)];
  return { aboard: a.aboard - b.aboard, dawns: a.dawns.map((d, i) => d - b.dawns[i]!), sent: a.sent - b.sent, quay: a.quay - b.quay };
}

/** A run that has kept so many coasts with so many fields on each, and calls at its next stop. */
function calling(stop: StopId, fields: readonly number[], answers: readonly ChoiceId[] = []): Run {
  const stops = ['quay', 'quay', 'quay'] as StopId[];
  answers.forEach((id, i) => { if (id !== 'pass') stops[i] = stop; });
  stops[fields.length - 1] = stop;
  const run = setOut(stops as unknown as Three);
  fields.forEach((count, i) => {
    if (i > 0) answer(run, answers[i - 1] ?? 'pass');
    call(keep(stand(run, 'field', count)));
  });
  return run;
}

interface Stopping {
  readonly kept?: number;
  readonly gifts?: readonly GiftId[];
  readonly crew?: readonly TradeId[];
  readonly water?: WaterId;
  readonly ships?: boolean;
  readonly seed?: number;
}
/** A run that has kept so many coasts, holds these gifts and knows these trades, and calls at its next stop. */
function stopping(stop: StopId, { kept = 1, gifts = [], crew = [], water, ships = false, seed = 1 }: Stopping = {}, { fields = 0 } = {}): Run {
  const stops = [0, 1, 2].map((i) => (i === kept - 1 ? stop : 'quay')) as unknown as Three;
  const run = setOut(stops, { ships, seed, water });
  for (let i = 0; i < kept; i++) {
    if (i > 0) answer(run, 'pass');
    if (i === 0) stand(run, 'field', fields);
    leaveCoast(idle(run));
    if (i === 0) Object.assign(run.accounts[0]!, { gifts, crew });
    expect(chooseCoast(run, 0)).toBe(true);
  }
  expect(stopOf(run)).toBe(stop);
  return run;
}
/** The first run of its kind of which this is true. */
function drawn(make: (seed: number) => Run, right: (run: Run) => boolean): Run {
  const first = make(0);
  // Only the seed decides what is held out, so the coasts need not be sailed again for each.
  for (let seed = 0; seed < 5000; seed++) {
    const run = { ...first, seed };
    if (right(run)) return copy(run);
  }
  throw new Error('no such run');
}
/** Three gifts as a run on this seed might hold them. */
const offered = (seed: number): GiftId[] => [0, 1, 2].reduce<GiftId[]>((held, i) => [...held, offersOf(seed, held)[(seed + i) % 3]!], []);
/** Build one wherever this chart first has room for it; undefined if that is nowhere. */
function open(s: Session, kind: BuildKind): Building | undefined {
  for (let k = 0; k < COLS * ROWS; k++) {
    const b = place(s, kind, at(k % COLS, Math.floor(k / COLS)));
    if (b) return b;
  }
  return undefined;
}
const ground = (s: Session, kind: BuildKind): Building => {
  const b = open(s, kind);
  if (!b) throw new Error(`no room for a ${kind}`);
  return b;
};
const PLENTY: Call = { aboard: 100, slept: false, letGo: false, sent: 6, dawns: 8, last: false, gifts: [], crew: [], uncharted: false, seed: 1 };

describe('every stop', () => {

  it('always leaves something that can be answered, each choice once and by a name of its own', () => {
    expect(STOP_IDS).toEqual(Object.keys(STOPS));
    for (const stop of STOP_IDS) for (const aboard of [0, 100]) for (const slept of [false, true]) for (const letGo of [false, true]) for (const sent of [0, 6]) for (const last of [false, true]) {
      const choices = choicesAt(stop, { ...PLENTY, aboard, slept, letGo, sent, last, dawns: last ? 2 : 8, gifts: last ? ['great', 'siren'] : [], crew: letGo ? TRADE_IDS : [] });
      expect(choices.some((c) => c.refusal === null)).toBe(true);
      expect(new Set(choices.map((c) => c.choice)).size).toBe(choices.length);
      expect(new Set(choices.map((c) => c.name)).size).toBe(choices.length);
      for (const c of choices) {
        expect(c.stop).toBe(stop);
        expect(c.refusal === null || c.refusal.length > 0).toBe(true);
        if (c.refusal === null) expect(aboard + c.oil).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('refuses what there is not the oil for, to the last cask', () => {
    const refusal = (stop: StopId, id: ChoiceId, aboard: number): string | null =>
      choicesAt(stop, { ...PLENTY, aboard }).find((c) => c.choice === id)!.refusal;
    const price = -choicesAt('seed', PLENTY).find((c) => c.choice === 'dress')!.oil;
    expect(price).toBeGreaterThan(0);
    for (const [stop, id, costs] of [['quay', 'back', STOP.back.stake], ['seed', 'row', STOP.row.costs], ['seed', 'dress', price]] as const) {
      expect([refusal(stop, id, costs), refusal(stop, id, costs - 1)], id).toEqual([null, 'You have not the oil for it']);
    }
  });

  it('counts what is aboard as the next coast will find it', () => {
    const run = call(keep(setOut(['quay', 'quay', 'quay'])));
    const [a] = run.accounts;
    const aboard = a!.carried + totalOf(a!.commission);
    expect(answer(run, 'pass').session.oil).toBe(aboard);
  });

  it('leaves the run as it was when an answer is refused', () => {
    for (const [stop, dear] of [['seed', 'row'], ['quay', 'back']] as const) {
      const run = calling(stop, [4]);
      // A purse as no coast would really leave it.
      Object.assign(run.accounts[0]!, { carried: 3, commission: { kept: 5, clean: 0, lanterns: 0 } });
      const before = JSON.stringify(saveRun(run));
      expect(choice(run, dear).refusal).toBe('You have not the oil for it');
      for (const id of [dear, 'sell', 'sleep'] as const) expect(answerStop(run, id), id).toBe(false);
      expect(JSON.stringify(saveRun(run))).toBe(before);
      expect([run.stage, answerStop(run, 'pass'), run.session.oil]).toEqual(['stop', true, 8]);
    }
  });

  it('keeps with the run what was answered, and nothing of how it was put', () => {
    const run = answer(calling('quay', [0]), 'back');
    expect(run.answers).toEqual([{ stop: 'quay', choice: 'back', oil: -STOP.back.stake, sends: 0 }]);
  });
});

describe('Slack Water', () => {
  it('gives sleep and no oil, or oil and no sleep', () => {
    const run = call(keep(setOut(['slack', 'quay', 'quay'])));
    const aboard = run.accounts[0]!.carried + totalOf(run.accounts[0]!.commission);
    const [slept, watched] = [course(run, 'sleep'), course(run, 'watch')];
    expect([slept.aboard, watched.aboard]).toEqual([aboard, aboard + STOP.watch]);
    expect(watched.dawns).toEqual(slept.dawns);
    expect(numbers(choice(run, 'watch').text)).toEqual([12]);
    expect([dreaming(answer(copy(run), 'sleep')), dreaming(answer(copy(run), 'watch'))]).toEqual([true, false]);
  });

  it('lets the crew sleep once in a run, used or not, and keep watch as often as they like', () => {
    const run = answer(call(keep(setOut(['slack', 'slack', 'slack']))), 'sleep');
    const woken = copy(run);
    night(woken);
    expect(wake(woken)).toBe(true);
    for (const r of [run, woken]) {
      call(keep(r));
      expect(choice(r, 'sleep').refusal).toBe('The crew has slept once already');
      expect(answerStop(r, 'sleep')).toBe(false);
      answer(r, 'watch');
      call(keep(r));
      expect(answerStop(r, 'sleep')).toBe(false);
      answer(r, 'watch');
    }
    const late = answer(call(keep(answer(call(keep(setOut(['slack', 'slack', 'quay']))), 'watch'))), 'sleep');
    expect(dreaming(late)).toBe(true);
  });
});

describe('the Man on the Quay', () => {
  const quay = calling('quay', [0]);

  it('pays the bet at the second dawn if no ship has touched by then, and never otherwise', () => {
    const [stake, wins] = numbers(choice(quay, 'back').text);
    expect([stake, wins]).toEqual([15, 30]);
    expect(against(quay, 'back')).toEqual({ aboard: -15, dawns: [0, 30, 0, 0, 0, 0, 0, 0, 0], sent: 0, quay: 30 });
    for (const nights of [[{ scraped: 1 }], [{ lost: 1 }], [{}, { scraped: 1 }], [{}, { lost: 1 }], [{ scraped: 1 }, { lost: 2 }]]) {
      expect(against(quay, 'back', ...nights), JSON.stringify(nights)).toMatchObject({ aboard: -15, dawns: [0, 0, 0, 0, 0, 0, 0, 0, 0], quay: 0 });
    }
    // The third night is none of his business.
    expect(against(quay, 'back', {}, {}, { scraped: 2, lost: 1 }).dawns).toEqual([0, 30, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('takes his advance back ship by ship, at two dawns, up to the most he said', () => {
    expect(numbers(choice(quay, 'advance').text)).toEqual([10, 8, 24]);
    const taken = (...nights: Touched[]): number[] => {
      const { aboard, dawns, quay: sum } = against(quay, 'advance', ...nights);
      expect([aboard, sum]).toEqual([10, dawns.reduce((a, b) => a + b, 0)]);
      expect(dawns.slice(2)).toEqual([0, 0, 0, 0, 0, 0, 0]);
      return dawns.slice(0, 2).map((d) => d || 0);
    };
    expect(taken()).toEqual([0, 0]);
    expect(taken({ scraped: 1 })).toEqual([-8, 0]);
    expect(taken({}, { lost: 1 })).toEqual([0, -8]);
    expect(taken({ scraped: 1, lost: 1 }, { scraped: 2 })).toEqual([-16, -8]);
    expect(taken({ scraped: 4 }, { scraped: 4 })).toEqual([-24, 0]);
    expect(taken({}, {}, { scraped: 3, lost: 1 })).toEqual([0, 0]);
  });

  it('settles every pattern of ships on two nights as he said he would', () => {
    for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) {
      const nights = [a, b].map((n) => ({ scraped: n % 5, lost: Math.floor(n / 5) }));
      const [first, second] = nights as [Required<Touched>, Required<Touched>];
      const all = nights.reduce((n, t) => n + t.scraped + t.lost, 0);
      const paid = (pledge: Pledge): number[] => [settle(pledge, [], first), settle(pledge, [first], second), settle(pledge, [first, second], second)];
      const back = paid('back');
      const advance = paid('advance');
      expect(back).toEqual([0, all === 0 ? 30 : 0, 0]);
      expect(advance[0]! + advance[1]!).toBe(0 - Math.min(24, 8 * all));
      for (const x of [...back, ...advance]) expect(Object.is(x, -0)).toBe(false);
      expect(Math.max(...advance)).toBeLessThanOrEqual(0);
      expect(advance[2]).toBe(0);
      expect([forfeit([]), forfeit([first]), forfeit(nights), forfeit([first, second, { scraped: 9, lost: 9 }])])
        .toEqual([false, first.scraped + first.lost > 0, all > 0, all > 0]);
      expect(forfeit(nights)).toBe(back[1] === 0);
    }
  });

  it('is on nobody\'s chart but the next, and only when something was signed', () => {
    const pledges = (id: ChoiceId): (Pledge | null)[] => {
      const run = answer(copy(quay), id);
      const now = run.session.map.run!.pledge;
      answer(call(keep(run)), 'pass');
      return [now, run.session.map.run!.pledge];
    };
    expect([pledges('back'), pledges('advance'), pledges('pass')]).toEqual([['back', null], ['advance', null], [null, null]]);
  });

  describe('with an empty store', () => {
    const poor = (touched: Touched): Session => {
      const run = answer(copy(quay), 'advance');
      run.session.oil = 3;
      night(run, touched);
      return run.session;
    };

    it('never leaves less than nothing', () => {
      expect(poor({ scraped: 1 }).oil).toBe(3 + RUN.stipend - 8);
      for (let ships = 1; ships < 6; ships++) expect(poor({ scraped: ships }).oil).toBe(0);
    });

    it('has no more to ask for than the ships that touched bottom leave him', () => {
      expect([[], [{ scraped: 1, lost: 0 }], [{ scraped: 1, lost: 1 }], [{ scraped: 3, lost: 0 }, { scraped: 4, lost: 0 }]].map(askable)).toEqual([24, 16, 8, 0]);
    });

    it('has written down what he took, and not what he would have liked', () => {
      const s = poor({ scraped: 3 });
      const r = s.reports[0]!;
      expect(3 + r.earned + r.harvest + r.stipend + r.sent + r.quay).toBe(s.oil);
    });
  });

  it('can be met before the last coast, where both his dawns still count', () => {
    const run = answer(call(keep(answer(call(keep(answer(call(keep(setOut(['quay', 'quay', 'quay']))), 'pass'))), 'pass'))), 'back');
    expect(lastLeg(run)).toBe(true);
    keep(run);
    leaveCoast(run);
    expect(summaryOf(run)).toMatchObject({ won: true, income: { quay: 30 } });
  });
});

describe('the Seed Ship', () => {
  it('dresses the fields for a price, and they send what she promised', () => {
    // Fields on each coast so far, what they send, the price, the extra and what it comes to.
    for (const [fields, sent, price, adds, total] of [
      [[1], 2, 5, 1, 8], [[2], 4, 11, 2, 16], [[4], 10, 27, 5, 40], [[1, 1], 4, 7, 2, 10], [[2, 3], 15, 27, 8, 40],
    ] as const) {
      const run = calling('seed', fields);
      const dress = choice(run, 'dress');
      const where = fields.join();
      expect(numbers(dress.text), where).toEqual([price, adds, total]);
      expect([dress.oil, dress.sends], where).toEqual([-price, adds]);
      const { aboard, dawns, sent: brings } = against(run, 'dress');
      expect(aboard, where).toBe(-price);
      expect(dawns, where).toEqual(dawns.map(() => adds));
      expect(dawns, where).toHaveLength((4 - fields.length) * 3);
      // The run's last dawn brings its share too, but nobody will spend it, and she does not count it.
      expect(brings, where).toBe(total);
      expect(answer(run, 'pass').session.map.sent, where).toEqual([sent, sent, sent]);
    }
  });

  it('dresses them twice over, the second time for what they send by then', () => {
    const run = calling('seed', [2, 0], ['dress']);
    // Four, and two more for the first dressing.
    expect(choice(run, 'dress')).toMatchObject({ sends: 3, oil: -10 });
    expect(against(run, 'dress').dawns).toEqual([3, 3, 3, 3, 3, 3]);
    expect(answer(run, 'dress').session.map.sent).toEqual([9, 9, 9]);
  });

  it('buys the harvest before the last coast, and then the fields send nothing', () => {
    for (const [fields, answers, sent, now] of [[[1, 0, 0], [], 2, 3], [[2, 2, 1], [], 10, 13], [[4, 3, 0], [], 19, 25], [[2, 0, 0], ['dress'], 6, 8]] as const) {
      const run = calling('seed', fields, answers);
      const sell = choice(run, 'sell');
      expect(numbers(sell.text)).toEqual([now, sent * 2]);
      const { aboard, dawns, sent: brings } = against(run, 'sell');
      expect([aboard, dawns, brings]).toEqual([now, [-sent, -sent, -sent], -sent * 2]);
      expect(answer(run, 'sell').session.map.sent).toEqual([0, 0, 0]);
    }
  });

  it('buys only where one coast is left, and dresses only where there are more', () => {
    const offers = (fields: readonly number[]): ChoiceId[] => choicesOf(calling('seed', fields)).map((c) => c.choice);
    expect([offers([1]), offers([1, 1]), offers([1, 1, 1])]).toEqual([['dress', 'row', 'pass'], ['dress', 'row', 'pass'], ['sell', 'row', 'pass']]);
  });

  it('has nothing to say to a run with no fields behind it but a planted row', () => {
    for (const fields of [[0], [0, 0], [0, 0, 0]]) {
      const run = calling('seed', fields);
      expect(choicesOf(run).map((c) => c.refusal)).toEqual(['You have no fields behind you', null, null]);
      expect([answerStop(run, 'dress'), answerStop(run, 'sell')]).toEqual([false, false]);
    }
  });

  it('plants a row that sends for two dawns, wherever it is bought, and is then spent', () => {
    for (const fields of [[0], [2, 0], [0, 1, 0]]) {
      const run = calling('seed', fields);
      expect(numbers(choice(run, 'row').text)).toEqual([15, 9]);
      const { aboard, dawns, sent } = against(run, 'row');
      expect([aboard, dawns.slice(0, 3), sent]).toEqual([-15, [9, 9, 0], 18]);
      expect(dawns.slice(3).every((d) => d === 0)).toBe(true);
    }
  });
});

describe('the Rich Ship', () => {
  /** A run that has kept so many coasts and calls at her, however it answered before. */
  const hailed = (kept = 1): Run => calling('rich', Array.from({ length: kept }, () => 0));
  const ships = (run: Run, leg: number): number[] => legOf(run, leg).nights.map((n) => n.ships.reduce((a, c) => a + c.count, 0));
  /** On through the run, past every stop, to the last morning of all. */
  const lastDay = (run: Run): Run => {
    for (;;) {
      if (lastLeg(run) && run.session.nightIndex === 2) return run;
      night(run);
      if (run.session.phase === 'dawn') beginDay(run.session);
      else answer(call(run), 'pass');
    }
  };
  /** The run's last night with nobody to help her. */
  const sailLast = (run: Run, each: (s: Session) => void = () => {}): Session => {
    lightLamps(run.session);
    while (['dusk', 'night'].includes(run.session.phase)) {
      each(run.session);
      stepRun(run, DT);
    }
    return run.session;
  };

  it('pays a little for being lit in, or a lot for being left, and nothing at any dawn after', () => {
    const run = hailed();
    const { oil } = run.accounts.map((a) => ({ oil: a.carried + totalOf(a.commission) }))[0]!;
    expect(choicesOf(run).map((c) => [c.choice, c.refusal])).toEqual([['guide', null], ['still', null]]);
    for (const id of ['guide', 'still'] as const) {
      expect(numbers(choice(run, id).text)).toEqual([STOP.rich[id]]);
      const there = answer(copy(run), id);
      expect(there.session.oil).toBe(oil + STOP.rich[id]);
      expect(there.session.map.sent).toEqual([0, 0, 0]);
    }
    expect(STOP.rich.still).toBeGreaterThan(STOP.rich.guide);
  });

  it('sails again on the last night of the run, wherever she was let go, and is on the way from that moment', () => {
    for (const kept of [1, 2, 3]) {
      const run = hailed(kept);
      const drawn = JSON.stringify(run.ways);
      expect([ships(run, 3), run.session.map.run!.letGo]).toEqual([[0, 0, 0], undefined]);
      answer(run, 'still');
      expect([ships(run, 3), run.session.map.run!.letGo]).toEqual([[0, 0, 1], true]);
      expect(tradeOf(waysOf(run)[3]![0]!)).toEqual({ ships: 1, oil: 0 });
      expect(waysOf(run).slice(0, 3)).toEqual(run.ways.slice(0, 3));
      expect(JSON.stringify(run.ways)).toBe(drawn);
      while (!lastLeg(run)) {
        keep(run);
        leaveCoast(run);
        const next = waysOf(run)[run.leg + 1]!;
        expect(aheadOf(run).map((a) => a.leg)).toEqual(legOf(run, run.leg).roads.map((x) => next[x.to]));
        expect([chooseCoast(run, 0), answerStop(run, 'pass')]).toEqual([true, true]);
      }
      expect(run.session.map.nights.map((n) => n.ships.map((c) => c.kind))).toEqual([[], [], ['derelict']]);
      const s = sailLast(lastDay(run));
      expect(s.reports.map((r) => r.derelict)).toEqual([undefined, undefined, 'lost']);
      expect([s.phase, s.reports[2]!.lost, s.lives, s.reports[2]!.earned]).toEqual(['won', 1, 4, 0]);
    }
  });

  it('never comes to whoever lit her in', () => {
    const run = answer(hailed(), 'guide');
    expect(waysOf(run)).toEqual(run.ways);
    expect(sailLast(lastDay(run)).reports.map((r) => r.derelict)).toEqual([undefined, undefined, undefined]);
  });

  it('sails down a lane that other ships use that night, the same one every time it is asked', () => {
    const lanes = new Map(RUN_LEGS[3]!.map((c) => [c.chart.id, new Set<number>()]));
    for (let seed = 0; seed < 90; seed++) {
      const [leg] = newRun(seed).ways[3]!;
      const there = withDerelict(leg!);
      const [before, now] = [leg!.nights[2]!.ships, there.nights[2]!.ships];
      expect(now.slice(0, -1)).toEqual(before);
      const she = now.at(-1)!;
      expect(she).toMatchObject({ kind: 'derelict', count: 1 });
      expect(before.map((c) => c.lane)).toContain(she.lane);
      expect(there.nights.slice(0, 2)).toEqual(leg!.nights.slice(0, 2));
      expect(withDerelict(leg!)).toEqual(there);
      lanes.get(leg!.coast)!.add(she.lane);
    }
    for (const c of RUN_LEGS[3]!) expect(lanes.get(c.chart.id)!.size, c.chart.name).toBe(c.ways[0]!.lanes.length);
  });

  it('can be let go once in a run, and lit in as often as she is met', () => {
    const run = calling('rich', [0, 0], ['still']);
    expect(choice(run, 'still').refusal).toBe('You have let her go once already');
    expect([answerStop(run, 'still'), answerStop(run, 'guide')]).toEqual([false, true]);
    expect(ships(run, 3)).toEqual([0, 0, 1]);
    expect(choice(calling('rich', [0, 0], ['guide']), 'still').refusal).toBeNull();
  });

  it('is there again, step for step, when the run is put down in the middle of her night', () => {
    const run = lastDay(answer(hailed(3), 'still'));
    const there: Run[] = [];
    const s = sailLast(run, ({ night: n }) => { if (n && [3, 20, 30].some((t) => Math.abs(n.t - t) < DT / 2)) there.push(copy(run)); });
    expect(there).toHaveLength(3);
    for (const again of there) {
      expect(again.session.night!.ships.map((x) => x.kind)).toEqual(again.session.night!.entered > 0 ? ['derelict'] : []);
      while (['dusk', 'night'].includes(again.session.phase)) stepRun(again, DT);
      expect(json(saveRun(again))).toEqual(json(saveRun(run)));
    }
    expect(s.reports[2]!.derelict).toBe('lost');
  });

  it('is still to come for a crew that wakes from a dream on the last coast', () => {
    const run = answer(call(keep(answer(call(keep(answer(call(keep(setOut(['slack', 'rich', 'quay']))), 'sleep'))), 'still'))), 'pass');
    night(run);
    beginDay(run.session);
    night(run, { lost: 5 });
    expect(wake(run)).toBe(true);
    expect(sailLast(lastDay(run)).reports.map((r) => r.derelict)).toEqual([undefined, undefined, 'lost']);
  });
});

/** What each of the seven that deal in more than oil does to the coast after it, and to the ones after that. */
describe('an answer at the later stops', () => {
  type Change = (plain: MapDef) => Partial<MapDef>;
  const rules = (over: Partial<Rules>): Change => (m) => ({ rules: { ...m.rules, ...over } });
  const lives = (n: number): Change => () => ({ lives: n });
  const tide = (times: number): Change => (m) => ({ nights: m.nights.map((n) => ({ ...n, currentSpeed: n.currentSpeed * times })) });
  const convoy = (night: number, kind: ShipKind, count: number): Change => (m) => ({
    nights: m.nights.map((n, i) => (i === night ? { ...n, ships: [...n.ships, { lane: 0, kind, count }] } : n)),
  });
  const { pilot, hull, chandler, tide: water, convoy: more } = STOP;
  const ANSWERS: readonly (readonly [StopId, ChoiceId, number, Change])[] = [
    ['pilot', 'ask', 0, () => ({})],
    ['pilot', 'chart', -pilot.chart, rules({ uncharted: 'none' })],
    ['pilot', 'log', pilot.log, () => ({})],
    ['hull', 'casks', hull.casks, () => ({})],
    ['hull', 'lens', 0, rules({ firstLens: true })],
    ['hull', 'bell', -hull.bell, rules({ firstBuoy: true })],
    ['chandler', 'lantern', -chandler.sells, lives(RUN.lanterns + 1)],
    ['chandler', 'pawn', chandler.buys, lives(RUN.lanterns - 1)],
    ['chandler', 'pass', 0, () => ({})],
    ['yard', 'pass', 0, () => ({})],
    ['waiting', 'neap', -water.berth, tide(water.neap)],
    ['waiting', 'spring', water.first, rules({ current: water.spring })],
    ['waiting', 'pass', 0, () => ({})],
    ['anchorage', 'sloops', more.sloops.pays, convoy(1, 'sloop', 4)],
    ['anchorage', 'freighters', more.freighters.pays, convoy(2, 'freighter', 2)],
    ['anchorage', 'pass', 0, () => ({})],
    ['opposite', 'pass', 0, () => ({})],
  ];
  /** The charts of the next coast and of the one after it, if there is one, but for which gifts are held out there. What oil is left by then depends on what was spent. */
  const charts = (from: Run, id: ChoiceId): MapDef[] => {
    const run = answer(copy(from), id);
    const chart = ({ run: { offered: _, ...terms } = {} as RunTerms, ...map }: MapDef): MapDef => ({ ...map, run: terms });
    const now = chart(run.session.map);
    if (lastLeg(run)) return [now];
    answer(call(keep(run)), 'pass');
    return [now, { ...chart(run.session.map), startOil: 0 }];
  };

  it.each(ANSWERS)('%s, %s: does what it says to the next coast, nothing else, and nothing at all after', (stop, id, oil, change) => {
    // The pilot never waits before the last coast.
    for (const kept of stop === 'pilot' ? [1, 2] : [1, 2, 3]) {
      const water: WaterId = id === 'chart' ? 'uncharted' : 'rough';
      const held = { kept, water, gifts: ['luck', 'horn'] as GiftId[] };
      const [now, after] = charts(stopping(stop, held), id);
      const [plain, plainAfter] = charts(stopping('quay', held), 'pass');
      expect(now, `${kept}`).toEqual({ ...plain!, startOil: plain!.startOil + oil, ...change(plain!) });
      expect(after, `${kept}`).toEqual(plainAfter);
    }
  });

  it('says the numbers it goes by, and no others', () => {
    const said = (stop: StopId, id: ChoiceId): number[] => numbers(choice(stopping(stop, { water: 'uncharted', gifts: ['luck'] }), id).text);
    expect([said('pilot', 'ask'), said('pilot', 'chart'), said('pilot', 'log')]).toEqual([[], [12], [10]]);
    expect([said('hull', 'casks'), said('hull', 'lens'), said('hull', 'bell')]).toEqual([[8], [], [11]]);
    expect([said('chandler', 'lantern'), said('chandler', 'pawn')]).toEqual([[7, 6, 5], [7, 4, 5]]);
    expect([said('waiting', 'neap'), said('waiting', 'spring')]).toEqual([[16], [18]]);
    // "A sixth weaker" and "a sixth stronger", "second night" and "last night".
    expect([STOP.tide.neap, STOP.tide.spring]).toEqual([1 - 1 / 6, 1 + 1 / 6]);
    expect([said('anchorage', 'sloops'), said('anchorage', 'freighters')]).toEqual([[6, 4], [10, 2]]);
    expect([STOP.convoy.sloops.night, STOP.convoy.freighters.night]).toEqual([1, 2]);
    const asks: Readonly<Record<TradeId, number>> = { bellfounders: 16, lampwrights: 14, glaziers: 10, growers: 10 };
    for (const c of choicesOf(stopping('yard')).slice(0, 2)) expect(c.text).toBe(`Pay ${asks[c.learns!]} oil. ${TRADES[c.learns!].text}`);
  });

  it('is refused for want of oil to the last cask, and for nothing else', () => {
    const yard = choicesAt('yard', { ...PLENTY, gifts: ['luck'] }).filter((c) => c.learns).map((c) => ['yard', c.choice, c.oil, null] as const);
    expect(yard).toHaveLength(2);
    for (const [stop, id, oil] of [...ANSWERS, ...yard]) {
      const asked = (aboard: number): string | null =>
        choicesAt(stop, { ...PLENTY, aboard, uncharted: true, gifts: ['luck'] }).find((c) => c.choice === id)!.refusal;
      expect(asked(Math.max(0, -oil)), id).toBeNull();
      if (oil < 0) expect(asked(-oil - 1), id).toBe('You have not the oil for it');
    }
  });
});

describe('the Old Pilot', () => {
  it('marks the whole map, and it stays marked', () => {
    const run = stopping('pilot');
    const hidden = (r: Run): number => r.ways.flatMap((places, leg) => places.filter((_, i) => !isSeen(r, leg, i))).length;
    expect(hidden(run)).toBeGreaterThan(0);
    const told = answer(copy(run), 'ask');
    expect(hidden(told)).toBe(0);
    expect([hidden(copy(told)), hidden(call(keep(told)))]).toEqual([0, 0]);
    for (const id of ['log', 'chart'] as const) {
      if (choice(run, id).refusal === null) expect(hidden(answer(copy(run), id)), id).toBeGreaterThan(0);
    }
  });

  it('sells soundings that chart every channel from the first night, and the ships pay as they would have', () => {
    for (let seed = 1; seed < 6; seed++) {
      const run = stopping('pilot', { water: 'uncharted', ships: true, seed });
      const [sounded, blank] = [answer(copy(run), 'chart').session, answer(copy(run), 'log').session];
      sounded.map.nights.forEach((def, i) => {
        expect(unchartedLanes(sounded.map, i, def, sounded.rules)).toEqual([]);
        expect(blank.map.nights[i]).toEqual(def);
      });
      expect([sounded.forecast.uncharted, sounded.forecast.unknown]).toEqual([[], 0]);
      expect(sounded.forecast.lanes.length).toBeGreaterThan(0);
      expect(blank.forecast).toMatchObject({ lanes: [], ships: 0, unknown: sounded.forecast.ships });
      expect(sounded.rules.bonus).toBe(blank.rules.bonus);
      expect(sounded.rules.bonus).toBe(RUN.ease.ship + RUN.waters.uncharted);
    }
  });

  it('has no soundings to sell of charted water, nor to whoever gave up their charts', () => {
    for (const water of ['fair', 'rough'] as const) expect(choice(stopping('pilot', { water }), 'chart').refusal).toBe('The next coast is charted already');
    const blind = stopping('pilot', { water: 'uncharted', gifts: ['blind'] });
    expect([choice(blind, 'chart').refusal, answerStop(blind, 'chart')]).toEqual(['You have given up your charts', false]);
  });

  it('cannot help a crew that gives up its charts afterwards', () => {
    const run = answer(stopping('pilot', { water: 'uncharted', ships: true }), 'chart');
    lightLamps(run.session);
    run.session.lives = 99;
    until(run.session, 'dawn');
    run.session.boons = ['blind'];
    takeBoon(run.session, 'blind');
    beginDay(run.session);
    expect(run.session.rules.uncharted).toBe('all');
    expect(run.session.forecast.lanes).toEqual([]);
  });
});

describe('the Hull on the Bar', () => {
  it('has a lens and a bell that are free once, and only on the next coast', () => {
    const cost = (id: ChoiceId): number[] => {
      const run = answer(stopping('hull'), id);
      const prices: number[] = [];
      for (let i = 0; i < 2; i++) {
        const s = run.session;
        s.oil = 900;
        const lamps = [ground(s, 'lamp'), ground(s, 'lamp')];
        for (const b of lamps) { prices.push(lensPrice(s, b, 'long')); setLens(s, b.id, 'long'); }
        for (let k = 0; k < 2; k++) prices.push(ground(s, 'buoy').paid);
        // Two bells left standing would teach the crew to lay the next for nothing.
        s.buildings = [];
        if (i === 0) answer(call(keep(run)), 'pass');
      }
      return prices;
    };
    const [lens, bell] = [LENS.long.cost, RUN.cost.buoy];
    // Lens, lens, bell, bell: there, and on the coast after.
    expect(cost('casks')).toEqual([lens, lens, bell, bell, lens, lens, bell, bell]);
    expect(cost('lens')).toEqual([0, lens, bell, bell, lens, lens, bell, bell]);
    expect(cost('bell')).toEqual([lens, lens, 0, bell, lens, lens, bell, bell]);
  });

  it('offers nobody what they have, or cannot use', () => {
    const refusals = (over: Stopping): (string | null)[] => choicesOf(stopping('hull', over)).map((c) => c.refusal);
    expect(refusals({})).toEqual([null, null, null]);
    expect(refusals({ crew: ['lampwrights'] })).toEqual([null, 'Your lampwrights do as much already', null]);
    expect(refusals({ crew: ['bellfounders'] })).toEqual([null, null, 'Your bellfounders do as much already']);
    expect(refusals({ gifts: ['great'] })).toEqual([null, 'The great light takes no other lens', null]);
    expect(refusals({ gifts: ['great'], crew: ['glaziers', 'growers', 'bellfounders'] })).toEqual([null, 'The great light takes no other lens', 'Your bellfounders do as much already']);
  });
});

describe('the Chandler', () => {
  it('sells a lantern that stands one more loss, and buys one that is missed', () => {
    for (const [id, lanterns] of [['lantern', 6], ['pass', 5], ['pawn', 4]] as const) {
      const run = answer(stopping('chandler'), id);
      expect(run.session.lives).toBe(lanterns);
      const kept = copy(run);
      night(kept, { lost: lanterns - 1 });
      expect([kept.session.phase, kept.session.lives]).toEqual(['dawn', 1]);
      night(run, { lost: lanterns });
      expect([run.stage, run.session.phase]).toEqual(['over', 'lost']);
    }
  });

  it('is reckoned with when the lanterns are counted on leaving, and then all is as it was', () => {
    for (const [id, lanterns] of [['lantern', 6], ['pawn', 4]] as const) {
      const run = call(keep(answer(stopping('chandler'), id)));
      expect(run.accounts[1]).toMatchObject({ lanterns, commission: { lanterns: lanterns * RUN.commission.lantern } });
      expect(answer(run, 'pass').session.lives).toBe(RUN.lanterns);
    }
  });

  it('keeps a pawned lantern through a dream: the crew wakes to four, not to five', () => {
    const run = answer(call(keep(answer(call(keep(setOut(['slack', 'chandler', 'quay']))), 'sleep'))), 'pawn');
    night(run, { lost: 4 });
    expect([run.stage, run.session.phase, canWake(run)]).toEqual(['coast', 'lost', true]);
    const again = copy(run);
    for (const r of [run, again]) {
      expect(wake(r)).toBe(true);
      expect([r.session.lives, r.session.map.lives]).toEqual([4, 4]);
      night(r, { lost: 4 });
      expect([r.stage, r.session.phase]).toEqual(['over', 'lost']);
    }
  });
});

describe('the Yard', () => {
  const learns = (run: Run): (TradeId | undefined)[] => choicesOf(run).map((c) => c.learns);

  it('teaches two trades that the crew has not got, by name, and has nothing for one that knows them all', () => {
    const met = new Set<TradeId>();
    for (let seed = 0; seed < 300; seed++) {
      const r = rng(seed);
      const crew = TRADE_IDS.filter(() => r() < 0.4);
      const choices = choicesAt('yard', { ...PLENTY, crew, seed });
      const taught = choices.flatMap((c) => c.learns ?? []);
      expect(taught).toHaveLength(Math.min(2, 4 - crew.length));
      expect(new Set([...taught, ...crew]).size).toBe(taught.length + crew.length);
      expect(choices.map((c) => c.choice)).toEqual([...['learn', 'learn2'].slice(0, taught.length), 'pass']);
      for (const c of choices.slice(0, -1)) expect(c.name).toBe(`Learn from the ${TRADES[c.learns!].name.toLowerCase()}`);
      taught.forEach((id) => met.add(id));
    }
    expect(met.size).toBe(4);
    expect(choicesOf(stopping('yard', { crew: TRADE_IDS })).map((c) => c.choice)).toEqual(['pass']);
  });

  it('never teaches what could be of no use any more', () => {
    for (let seed = 0; seed < 200; seed++) {
      const taught = (over: Partial<Call>): (TradeId | undefined)[] => choicesAt('yard', { ...PLENTY, seed, ...over }).map((c) => c.learns);
      expect(taught({ gifts: ['great'] })).not.toContain('lampwrights');
      expect(taught({ last: true, sent: 0 })).not.toContain('growers');
      // Two are left even then.
      expect(taught({ last: true, sent: 0, gifts: ['great'] }).slice(0, 2).sort()).toEqual(['bellfounders', 'glaziers']);
    }
    const some = (over: Partial<Call>): boolean => Array.from({ length: 40 }, (_, seed) => choicesAt('yard', { ...PLENTY, seed, ...over })).flat().some((c) => c.learns === 'growers');
    expect([some({ last: true }), some({ sent: 0 })]).toEqual([true, true]);
  });

  it('teaches a trade that works from the next morning to the end of the run, and that no coast teaches again', () => {
    for (const id of TRADE_IDS) {
      const run = drawn(() => stopping('yard', {}, { fields: 2 }), (r) => learns(r)[0] === id || learns(r)[1] === id);
      const { rules } = answer(copy(run), 'pass').session;
      const [plain] = answer(copy(run), 'pass').session.map.sent!;
      const aboard = purseOf(run);
      answer(run, choicesOf(run).find((c) => c.learns === id)!.choice);
      expect([run.session.oil, crewOf(run), run.session.map.run!.crew]).toEqual([aboard - STOP.yard[id], [id], [id]]);
      expect(run.session.rules, id).toEqual({ ...rules, ...TRADES[id].rules });
      expect(plain).toBe(2 * RUN.field.left.first);
      expect(run.session.map.sent, id).toEqual(Array(3).fill(id === 'growers' ? 2 * RUN.field.growers : plain));
      stand(run, TRADES[id].kind, 3);
      expect(accountOf(run).crew).toEqual([]);
      answer(call(keep(copy(run))), 'pass');
      const on = answer(call(keep(run)), 'pass');
      expect([crewOf(on), on.session.map.run!.crew]).toEqual([[id], [id]]);
      expect(on.session.rules).toMatchObject(TRADES[id].rules);
      expect(crewOf(copy(on))).toEqual([id]);
    }
  });

  it('holds out the same two however often it is asked', () => {
    const run = stopping('yard');
    expect([choicesOf(run), choicesOf(copy(run))]).toEqual([choicesOf(copy(run)), choicesOf(run)]);
  });
});

describe('the Waiting Ground', () => {
  const pull = (run: Run): number[] => run.session.map.nights.map((n) => { const w = seaOf(n, run.session.rules); return Math.hypot(w.currentX, w.currentY); });

  it('changes how hard the water runs, on all three nights and in any weather', () => {
    for (const water of ['fair', 'rough'] as const) for (const kept of [1, 2, 3]) {
      const run = stopping('waiting', { water, kept });
      const [neap, plain, spring] = (['neap', 'pass', 'spring'] as const).map((id) => pull(answer(copy(run), id)));
      plain!.forEach((speed, i) => {
        expect(neap![i]).toBeCloseTo(speed * 5 / 6, 9);
        expect(spring![i]).toBeCloseTo(speed * 7 / 6, 9);
      });
    }
  });

  it('sells nobody on the siren coast a harder tide, but a weaker one', () => {
    const run = stopping('waiting', { gifts: ['siren'] });
    expect(choicesOf(run).map((c) => c.refusal)).toEqual([null, 'No tide runs harder than yours already does', null]);
    expect(answerStop(run, 'spring')).toBe(false);
    const [neap, plain] = (['neap', 'pass'] as const).map((id) => pull(answer(copy(run), id)));
    const still = pull(answer(stopping('waiting'), 'pass'));
    plain!.forEach((speed, i) => {
      expect(speed).toBeCloseTo(still[i]! * 4 / 3, 9);
      expect(neap![i]).toBeCloseTo(speed * 5 / 6, 9);
    });
  });
});

describe('the Anchorage', () => {
  const tally = (run: Run, i: number): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const c of run.session.map.nights[i]!.ships) out[c.kind] = (out[c.kind] ?? 0) + c.count;
    return out;
  };

  it('sends the ships it says on the night it says, down a lane that is open, and they arrive', () => {
    for (let seed = 1; seed < 4; seed++) for (const kept of [1, 2, 3]) {
      const run = stopping('anchorage', { ships: true, kept, seed });
      const plain = answer(copy(run), 'pass');
      for (const [id, i, kind, count] of [['sloops', 1, 'sloop', 4], ['freighters', 2, 'freighter', 2]] as const) {
        const led = answer(copy(run), id);
        for (const n of [0, 1, 2]) {
          const was = tally(plain, n);
          expect(tally(led, n), `${seed} ${kept} ${id} ${n}`).toEqual(n === i ? { ...was, [kind]: (was[kind] ?? 0) + count } : was);
        }
        const [def, before] = [led, plain].map((r) => r.session.map.nights[i]!);
        expect(before!.ships.map((c) => c.lane)).toContain(def!.ships.at(-1)!.lane);
        expect(makeNight([], def!, { seed: 1, oil: 0 }).arrivals.length - makeNight([], before!, { seed: 1, oil: 0 }).arrivals.length).toBe(count);
        // They pay like any others, in this water as well.
        const [more, less] = [led, plain].map((r) => tradeOf(legOf(r, r.leg)));
        expect(led.session.rules).toEqual(plain.session.rules);
        expect([more!.ships - less!.ships, more!.oil - less!.oil]).toEqual([count, count * payOf(kind, led.session.rules)]);
      }
    }
  });

  it('may lead freighters into the very night on which the Rich Ship sails again', () => {
    const run = setOut(['rich', 'quay', 'anchorage'], { ships: true });
    for (const id of ['still', 'pass', 'freighters'] as const) answer(call(idle(run)), id);
    const last = run.session.map.nights[2]!.ships;
    expect(last.slice(-2).map((c) => [c.kind, c.count])).toEqual([['freighter', 2], ['derelict', 1]]);
    expect(last.slice(0, -2)).toEqual(run.ways[3]![0]!.nights[2]!.ships);
    expect(json(saveRun(copy(run)))).toEqual(json(saveRun(run)));
    run.session.nightIndex = 1;
    Object.assign(run.session, { phase: 'dawn', lives: 99 });
    beginDay(run.session);
    lightLamps(run.session);
    until(run.session, 'won');
    const [r] = run.session.reports;
    expect([r!.home + r!.lost, r!.derelict !== undefined]).toEqual([last.reduce((n, c) => n + c.count, 0), true]);
  });
});

describe('the Light Opposite', () => {
  const SPOILED: readonly GiftId[] = ['bearings', 'pair', 'glass', 'blind', 'lash', 'fields'];
  const clashes = (held: readonly GiftId[]): boolean => held.includes('great') && held.some((g) => SPOILED.includes(g));
  const swaps = (run: Run) => choicesOf(run).filter((c) => c.gives);

  it('asks for two different gifts of those held, and sends two others that go with the rest', () => {
    const pairs = new Set<string>();
    for (let seed = 0; seed < 3000; seed++) {
      const r = rng(seed ^ 0x5bd1);
      const gifts: GiftId[] = [];
      const count = 1 + Math.floor(r() * 5);
      while (gifts.length < count) {
        const g = GIFT_IDS[Math.floor(r() * GIFT_IDS.length)]!;
        if (!gifts.includes(g) && !clashes([...gifts, g])) gifts.push(g);
      }
      const call = { ...PLENTY, gifts, seed };
      const choices = choicesAt('opposite', call);
      expect(choicesAt('opposite', { ...call })).toEqual(choices);
      const out = choices.filter((c) => c.gives);
      expect(out).toHaveLength(Math.min(2, count));
      expect(choices.map((c) => c.choice)).toEqual([...['swap', 'swap2'].slice(0, out.length), 'pass']);
      expect(new Set(out.flatMap((c) => [c.gives, c.takes])).size).toBe(out.length * 2);
      for (const c of out) {
        expect(gifts).toContain(c.gives);
        expect(gifts).not.toContain(c.takes);
        expect(clashes([...gifts.filter((g) => g !== c.gives), c.takes!])).toBe(false);
        expect([c.oil, c.sends, c.refusal, c.name]).toEqual([0, 0, null, `Send ${GIFTS[c.gives!].name}`]);
        expect(c.text).toBe(`${GIFTS[c.takes!].name} comes back. ${GIFTS[c.takes!].text}`);
        if (c.gives === 'great') pairs.add(SPOILED.includes(c.takes!) ? 'great for one it would spoil' : 'great for another');
        if (c.takes === 'great') pairs.add(SPOILED.includes(c.gives!) ? 'one it would spoil for great' : 'another for great');
      }
    }
    expect(pairs.size).toBe(4);
  });

  it('has nothing to ask of a run without gifts', () => {
    expect(choicesOf(stopping('opposite')).map((c) => c.choice)).toEqual(['pass']);
  });

  it('sends a gift away for good, and the one that comes back works on every coast after', () => {
    for (const [gives, takes] of [['great', 'glass'], ['lash', 'great'], ['siren', 'hall'], ['hall', 'afterglow'], ['horn', 'siren']] as const) {
      const run = drawn((seed) => ({ ...stopping('opposite', { gifts: ['luck', gives, 'counter'] }), seed }), (r) => swaps(r).some((c) => c.gives === gives && c.takes === takes));
      const { rules } = answer(copy(run), 'pass').session;
      answer(run, swaps(run).find((c) => c.gives === gives)!.choice);
      const held: GiftId[] = ['luck', 'counter', takes];
      const right = held.reduce(withGift, rulesOf(run.session.map));
      expect(rules).not.toEqual(right);
      for (const r of [run, copy(run)]) expect([giftsOf(r), r.session.rules]).toEqual([held, right]);
      expect(run.session.rules).toMatchObject(GIFTS[takes].rules);
      // The books still say where each was given.
      expect(run.accounts[0]!.gifts).toEqual(['luck', gives, 'counter']);
      answer(call(keep(run)), 'pass');
      expect([giftsOf(run), run.session.rules]).toEqual([held, held.reduce(withGift, rulesOf(run.session.map))]);
    }
  });

  it('lets the great light come and go with all that hangs on it', () => {
    const towers = (gives: GiftId, takes: GiftId): unknown[] => {
      const run = drawn((seed) => ({ ...stopping('opposite', { gifts: [gives] }), seed }), (r) => swaps(r).some((c) => c.takes === takes));
      answer(run, 'swap');
      const s = run.session;
      s.oil = 900;
      const first = ground(s, 'lamp');
      const second = open(s, 'lamp');
      return [second !== undefined, setLens(s, first.id, 'long'), makeEmitters([first], calm(), s.rules)[0]!.range === GIFT.greatReach];
    };
    expect(towers('lash', 'great')).toEqual([false, false, true]);
    expect(towers('great', 'lash')).toEqual([true, true, false]);
  });

  it('leaves the gifts held out later three that are new and go with those now held', () => {
    let great = 0;
    for (let seed = 0; seed < 1500; seed++) {
      const gifts = offered(seed);
      for (const { gives, takes } of choicesAt('opposite', { ...PLENTY, gifts, seed })) {
        if (!gives || !takes) continue;
        const held = [...gifts.filter((g) => g !== gives), takes];
        const three = offersOf(seed, gifts, [{ at: gifts.length, gives, takes }]);
        expect(new Set([...three, ...held]).size).toBe(3 + held.length);
        // Neither the one just sent away nor any that was turned down at the last offer.
        for (const id of [gives, ...offersOf(seed, gifts.slice(0, -1))]) expect(three).not.toContain(id);
        for (const b of three) expect(clashes([...held, b]), `${seed} ${b}`).toBe(false);
        if (held.includes('great')) great++;
      }
    }
    expect(great).toBeGreaterThan(50);
    // And those are the ones that the next first dawn brings.
    const run = stopping('opposite', { gifts: ['luck', 'horn', 'two'] });
    for (const c of swaps(run)) {
      const there = answer(copy(run), c.choice);
      lightLamps(there.session);
      while (there.session.phase !== 'dawn') stepRun(there, DT);
      expect(there.session.boons).toEqual(offersOf(run.ways[0]![0]!.seed, ['luck', 'horn', 'two'], [{ at: 3, gives: c.gives!, takes: c.takes! }]));
      expect(there.session.boons).not.toContain(c.gives);
      expect(copy(there).session.boons).toEqual(there.session.boons);
    }
  });

  it('never holds out the harder tide on a coast where the spring tide was paid for, and may again after it', () => {
    let [shut, later] = [0, 0];
    for (let seed = 0; seed < 400; seed++) {
      const taken = offered(seed);
      if (offersOf(seed, taken).includes('siren')) shut++;
      const there = offersOf(seed, taken, [{ at: 3, shut: 'siren' }]);
      expect(there).not.toContain('siren');
      if (offersOf(seed, [...taken, there[0]!], [{ at: 3, shut: 'siren' }]).includes('siren')) later++;
    }
    expect([shut > 20, later > 20]).toEqual([true, true]);
    const run = answer(stopping('waiting', { gifts: ['luck', 'horn', 'two'] }), 'spring');
    expect(run.session.map.run!.offered).toEqual({ taken: ['luck', 'horn', 'two'], turns: [{ at: 3, shut: 'siren' }] });
  });

  it('holds out the same swaps however often it is asked, and each way they are given by itself', () => {
    const run = stopping('opposite', { gifts: ['luck', 'horn', 'two'] });
    const before = choicesOf(run);
    expect([choicesOf(run), choicesOf(copy(run)), choicesOf(copy(copy(run)))]).toEqual([before, before, before]);
  });
});

describe('any run at all', () => {
  /** From end to end, taking whatever comes. One ship a night is on the books, though none ever arrives. */
  function wander(seed: number, look: (run: Run) => Run): Run {
    const r = rng(seed + 9000);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
    const from = newRun(seed);
    let run = look({ ...from, ways: from.ways.map((places) => places.map((p) => ({ ...p, nights: p.nights.map((n) => ({ ...n, ships: [{ ...n.ships[0]!, count: 1 }] })) }))) });
    // Numbered by this run alone, so that two that go the same way can be held against each other.
    let id = 1000;
    const built = (kind: BuildKind): void => { run.session.buildings.push({ ...building(kind, at(id % 40, 2 + (Math.floor(id / 40) % 20))), id: id++ }); };
    const gift = (): void => { if (run.session.boons.length > 0) { takeBoon(run.session, pick(run.session.boons)); run = look(run); } };
    for (;;) {
      expect(chooseCoast(run, Math.floor(r() * aheadOf(run).length))).toBe(true);
      run = look(run);
      if (run.stage === 'stop') {
        answer(run, pick(choicesOf(run).filter((c) => c.refusal === null)).choice);
        run = look(run);
      }
      gift();
      for (const kind of ['lamp', 'mirror', 'buoy', 'field'] as const) if (r() < 0.4) for (let i = 0; i < 3; i++) built(kind);
      for (;;) {
        lightLamps(run.session);
        Object.assign(run.session.night!, { arrivals: [], scraped: Math.floor(r() * 2) });
        while (['dusk', 'night'].includes(run.session.phase)) stepRun(run, DT);
        run = look(run);
        gift();
        if (run.session.phase !== 'dawn') break;
        beginDay(run.session);
        run = look(run);
      }
      expect(leaveCoast(run)).toBe(true);
      run = look(run);
      if (run.stage === 'over') return run;
    }
  }

  it('holds together at every step, whatever is answered, and is the same when put down at each', () => {
    const met = new Set<string>();
    for (let seed = 0; seed < 24; seed++) {
      const whole = wander(seed, (run) => {
        const gifts = giftsOf(run);
        const crew = crewOf(run);
        const at = `${seed} ${run.stage} ${run.leg}`;
        expect([new Set(gifts).size, new Set(crew).size, new Set(run.calls).size], at).toEqual([gifts.length, crew.length, run.calls.length]);
        expect(gifts.some((a) => gifts.some((b) => clash(a, b))), at).toBe(false);
        expect(Number.isInteger(run.session.oil) && run.session.oil >= 0, at).toBe(true);
        expect(run.session.map.startOil, at).toBeGreaterThanOrEqual(0);
        for (const oil of run.session.map.sent!) expect(oil, at).toBeGreaterThanOrEqual(0);
        expect(run.calls.every((stop, k) => run.ways[k]![run.path[k]!]!.roads.some((x) => x.stop === stop && x.to === run.path[k + 1])), at).toBe(true);
        for (const a of run.answers) met.add(a.choice);
        return run;
      });
      if (seed % 3 === 0) expect(JSON.stringify(saveRun(wander(seed, copy)))).toBe(JSON.stringify(saveRun(whole)));
      expect(whole.answers.map((a) => a.stop)).toEqual(whole.calls);
    }
    // Enough runs that nearly every answer has been given in one.
    expect(met.size).toBeGreaterThan(18);
  }, 120_000);
});

describe('a derelict at sea', () => {
  /** A shelf all along the lane, too long to drift past. */
  const reefs = Array.from({ length: 12 }, (_, i) => ({ x: 300 + i * 70, y: 585, r: 40 }));
  const alone = (lamps: number): Session => {
    const s = newSession(coast({ reefs, nights: [calm({ ships: [{ lane: 0, kind: 'derelict', count: 1 }] })] }));
    for (let i = 0; i < lamps; i++) s.buildings.push(building('lamp', at(12 + 8 * i, 7)));
    lightLamps(s);
    until(s, 'night');
    return s;
  };

  it('keeps her course for half as long as any other ship, by light, by bell and off the rocks', () => {
    const w = buildWorld(coast());
    const sea = seaOf(calm());
    const after = (kind: ShipKind, over: Partial<Ship>): number => {
      const ship = { ...makeShip(w, 1, kind, 0), s: 400, fix: 0, ...over };
      sail(w, sea, ship, DT);
      return ship.fix;
    };
    for (const told of [{ lit: true }, { heard: true }, { state: 'aground' as const, lit: true, refloatT: 9 }]) {
      expect(after('derelict', told)).toBeCloseTo(after('freighter', told) / 2, 9);
    }
  });

  it('goes down where nobody lights her, and puts out a lantern', () => {
    const s = alone(0);
    until(s, 'won');
    expect(s.reports[0]).toMatchObject({ home: 0, lost: 1, earned: 0, derelict: 'lost' });
    expect(s.lives).toBe(4);
  });

  it('can be brought in by a hand from the start, or pulled off the rocks, and pays nothing either way', () => {
    for (const [from, fate] of [['sailing', 'home'], ['aground', 'scraped']] as const) {
      const s = alone(3);
      s.rules = { ...s.rules, ...GIFTS.luck.rules, bonus: 3 };
      Object.assign(s.night!, { rules: s.rules, oil: 500 });
      // Nobody but the hand: the lamps stand dark until they are held.
      let begun = false;
      while (s.phase === 'night') {
        const [ship] = s.night!.ships;
        for (const e of s.night!.emitters) e.on = begun || from === 'sailing';
        begun ||= ship?.state === from;
        if (ship && begun) hold(s, { x: ship.x, y: ship.y });
        // From lamp to lamp as she passes them.
        if (s.night!.t % 9 < DT) release(s);
        step(s, DT);
      }
      expect(s.reports[0], from).toMatchObject({ home: 1, lost: 0, earned: 0, scraped: fate === 'scraped' ? 1 : 0, derelict: fate });
    }
  });
});

describe('the books of a coast sailed to by way of a stop', () => {
  it.each([['back', {}], ['back', { scraped: 1 }], ['advance', { scraped: 1 }], ['advance', {}], ['dress', {}], ['row', {}], ['pass', {}]] as const)('add up, down to what is left: %s, %o', (id, first) => {
    const run = calling(id === 'dress' || id === 'row' ? 'seed' : 'quay', [3]);
    answer(run, id);
    const aboard = run.session.oil;
    stand(run, 'field', 2);
    keep(run, first);
    const { income, unspent } = accountOf(run);
    expect(aboard + income.ships + income.stipend + income.fields + income.sent + income.quay).toBe(unspent);
  });
});

describe('the Dream', () => {
  /** On the first morning of the second coast, the crew having slept on the way. */
  const asleep = (stops: Three = ['slack', 'quay', 'quay']): Run => answer(call(keep(setOut(stops))), 'sleep');
  /** All that matters of a run. The clock only turns lamps by day. */
  const matter = (run: Run) => { const { woken: _, session: { clock: _c, ...session }, ...rest } = json(saveRun(run)); return { ...rest, session }; };
  const BAD = { scraped: 2, lost: 2 };

  it('wakes on the morning of the night just gone, with all as it stood then', () => {
    const run = asleep();
    night(run);
    beginDay(run.session);
    const morning = json(saveRun(run)).session;
    stand(run, 'lamp', 2);
    run.session.oil -= 30;
    night(run, BAD);
    expect([run.session.phase, run.session.lives, run.session.reports.length, canWake(run)]).toEqual(['dawn', 3, 2, true]);
    expect(wake(run)).toBe(true);
    expect({ ...json(saveRun(run)).session, clock: 0, phaseT: 0 }).toEqual({ ...morning, clock: 0, phaseT: 0 });
    expect([run.stage, run.session.phase, run.session.nightIndex, run.session.lives]).toEqual(['coast', 'day', 1, 5]);
  });

  it('comes out just as if the night had gone well the first time: at a dawn, a last dawn and a lost coast', () => {
    const plain = asleep();
    call(keep(plain));
    for (const [bad, nights] of [[BAD, 0], [BAD, 1], [BAD, 2], [{ lost: 5 }, 0], [{ lost: 5 }, 1], [{ lost: 5 }, 2]] as const) {
      const run = asleep();
      for (let i = 0; i < nights; i++) { night(run); beginDay(run.session); }
      night(run, bad);
      expect(run.session.phase).toBe('lost' in bad && bad.lost === 5 ? 'lost' : nights === 2 ? 'won' : 'dawn');
      expect(wake(run)).toBe(true);
      call(keep(run));
      expect(run.woken).toBe(true);
      expect(matter(run)).toEqual(matter(plain));
      expect(run.accounts[1]).toMatchObject({ nights: 3, lost: 0, lanterns: 5 });
    }
  });

  it('comes once only', () => {
    const run = asleep();
    expect([dreaming(run), canWake(run)]).toEqual([true, false]);
    night(run, BAD);
    expect([wake(run), dreaming(run), canWake(run), wake(run)]).toEqual([true, false, false, false]);
    night(run, BAD);
    expect([canWake(run), wake(run), run.session.lives]).toEqual([false, false, 3]);
    beginDay(run.session);
    night(run, { lost: 5 });
    expect([run.stage, run.session.phase, canWake(run)]).toEqual(['over', 'lost', false]);
  });

  it('comes at no other time than between a night and what follows it', () => {
    const run = asleep();
    const refused = (when: string): void => {
      const before = JSON.stringify(saveRun(run));
      expect([canWake(run), wake(run)], when).toEqual([false, false]);
      expect(JSON.stringify(saveRun(run)), when).toBe(before);
    };
    refused('day');
    lightLamps(run.session);
    refused('dusk');
    keep(run);
    expect(canWake(run)).toBe(true);
    leaveCoast(run);
    refused('leaving');
    chooseCoast(run, 0);
    refused('stop');
    answerStop(run, 'pass');
    refused('the next morning');
    // It keeps for the coasts after.
    night(run, BAD);
    expect(wake(run)).toBe(true);
  });

  it('needs sleep first', () => {
    const run = setOut(['slack', 'quay', 'quay']);
    night(run);
    expect([dreaming(run), canWake(run), wake(run)]).toEqual([false, false, false]);
    answer(call(keep(run)), 'watch');
    night(run);
    expect([canWake(run), wake(run)]).toEqual([false, false]);
  });

  it('never gives back the last night of the watch, but any before it', () => {
    const last = (): Run => {
      const run = asleep();
      for (let i = 0; i < 2; i++) answer(call(keep(run)), 'pass');
      expect(lastLeg(run)).toBe(true);
      return run;
    };
    const run = last();
    night(run, { lost: 5 });
    expect([run.stage, run.session.phase, canWake(run)]).toEqual(['coast', 'lost', true]);
    wake(run);
    keep(run);
    expect([canWake(run), leaveCoast(run), run.stage, summaryOf(run).won]).toEqual([false, true, 'over', true]);

    const [won, lost] = [last(), last()];
    for (const r of [won, lost]) for (let i = 0; i < 2; i++) { night(r); expect(canWake(r)).toBe(true); beginDay(r.session); }
    night(won, BAD);
    expect([won.stage, won.session.phase, canWake(won), wake(won)]).toEqual(['coast', 'won', false, false]);
    night(lost, { lost: 5 });
    expect([lost.stage, lost.session.phase, canWake(lost), wake(lost), lost.accounts.length]).toEqual(['over', 'lost', false, false, 4]);
  });

  it('keeps the books of a lost coast open until the crew wakes or gives in', () => {
    const run = asleep();
    night(run, { lost: 5 });
    for (let i = 0; i < 300; i++) stepRun(run, DT);
    expect([run.stage, run.session.phase, run.accounts.length, leaveCoast(run)]).toEqual(['coast', 'lost', 1, false]);
    expect(summaryOf(run)).toMatchObject({ won: false, nights: 3, lost: 5 });
    const woken = copy(run);
    expect([giveIn(run), giveIn(run), wake(run), canWake(run)]).toEqual([true, false, false, false]);
    expect([run.stage, run.accounts.length]).toEqual(['over', 2]);
    expect(run.accounts[1]).toMatchObject({ nights: 0, lost: 5, lanterns: 0, carried: 0, crew: [], commission: { kept: 0, clean: 0, lanterns: 0 } });
    expect(summaryOf(run)).toMatchObject({ won: false, nights: 3, lost: 5 });
    expect([wake(woken), woken.stage, woken.accounts.length]).toEqual([true, 'coast', 1]);
    expect(giveIn(woken)).toBe(false);
  });

  it('cannot be given in to where nothing is lost', () => {
    const run = asleep();
    night(run);
    expect(giveIn(run)).toBe(false);
    keep(run);
    expect([giveIn(run), run.stage]).toEqual([false, 'coast']);
  });

  it('takes back a gift chosen at that dawn, and holds out the same ones after', () => {
    const run = asleep();
    lightLamps(run.session);
    while (run.session.phase !== 'dawn') stepRun(run, DT);
    const offers = [...run.session.boons];
    expect(offers).toHaveLength(3);
    takeBoon(run.session, offers[0]!);
    expect(wake(run)).toBe(true);
    expect([run.session.gifts, run.session.boons]).toEqual([[], []]);
    lightLamps(run.session);
    while (run.session.phase !== 'dawn') stepRun(run, DT);
    expect(run.session.boons).toEqual(offers);
  });

  it('gives back what the man on the quay took, and he watches the night again', () => {
    const sail = (): Run => answer(call(keep(asleep(['slack', 'quay', 'quay']))), 'advance');
    const [run, plain] = [sail(), sail()];
    const { oil } = run.session;
    night(run, { scraped: 3 });
    expect(run.session.reports[0]!.quay).toBe(-24);
    wake(run);
    expect(run.session.oil).toBe(oil);
    for (const r of [run, plain]) call(keep(r, {}, { scraped: 1 }));
    expect(run.accounts[2]!.income.quay).toBe(-8);
    expect(matter(run)).toEqual(matter(plain));
  });

  it('is the same night again, ship for ship', () => {
    const run = setOut(['slack', 'quay', 'quay'], { ships: true, seed: 3 });
    const sail = (): string => {
      const log: unknown[] = [];
      lightLamps(run.session);
      while (['dusk', 'night'].includes(run.session.phase)) {
        const n = run.session.night!;
        if (n.t === 0) log.push(n.arrivals);
        stepRun(run, DT);
        log.push(...n.events.splice(0));
      }
      return JSON.stringify([log, run.session.reports]);
    };
    for (let i = 0; i < 3; i++) { run.session.lives = 99; sail(); decline(run.session); beginDay(run.session); }
    answer(call(run), 'sleep');
    const first = sail();
    expect(run.session.reports[0]!.lost).toBeGreaterThan(0);
    expect(wake(run)).toBe(true);
    expect(sail()).toBe(first);
  });
});

describe('a run put down anywhere and taken up again', () => {
  /** What was in play at the moments it was put down in the middle of a night. */
  interface Seen { crew: number; pledge: Pledge | null; row: boolean; dream: boolean; held: boolean }

  /** Where it calls, and what is answered there. */
  type Way = readonly (readonly [StopId, ChoiceId])[];
  /** Twelve real nights by way of these stops, and one of them lost and dreamt again if the crew has slept. */
  function voyage(way: Way, put: (run: Run) => Run): Run {
    let run = put(setOut(way.map(([stop]) => stop) as unknown as Three, { ships: true, seed: 6 }));
    let id = 1000;
    // Something has to be held if there is to be anything to swap.
    const gift = (): void => { if (way.some(([stop]) => stop === 'opposite') && run.session.boons.length > 0) takeBoon(run.session, run.session.boons[0]!); else decline(run.session); };
    const work = (): void => {
      gift();
      Object.assign(run.session, { lives: 99, oil: run.session.oil + 100 });
      if (run.session.nightIndex > 0) return;
      const r = rng(run.leg);
      // A crew that knows every trade has nothing to learn at the Yard, and no use for the Hull's lens.
      const spare = way.some(([, id]) => id === 'learn' || id === 'lens') ? 1 : 0;
      for (const [kind, count] of [['lamp', 3], ['mirror', 2], ['buoy', 2], ['field', 3]] as const) {
        for (let i = spare; i < count; i++) {
          const cell = at(4 + Math.floor(r() * 32), 3 + Math.floor(r() * 19));
          run.session.buildings.push({ ...building(kind, cell, r() * 6), id: id++, ...(kind === 'lamp' && i === spare && !run.session.rules.greatLight ? { lens: 'long', freeLens: true } : {}) });
        }
      }
    };
    const sail = (): void => {
      lightLamps(run.session);
      for (let i = 0; ['dusk', 'night'].includes(run.session.phase); i++) {
        if (i > 99_999) throw new Error('this night never ends');
        const n = run.session.night!;
        const ship = n.ships.find((x) => x.state === 'aground') ?? n.ships.find((x) => x.lostFor > 0);
        if (ship && n.t % 11 < 7) hold(run.session, { x: ship.x, y: ship.y });
        else release(run.session);
        stepRun(run, DT);
        if (i % 607 === 300) run = put(run);
      }
    };
    for (;;) {
      work();
      run = put(run);
      if (run.leg === 1 && run.session.nightIndex === 1 && dreaming(run)) {
        run.session.lives = 1;
        // Nothing is lit: some ship is sure to be lost.
        run.session.oil = 0;
        sail();
        expect([run.session.phase, run.stage]).toEqual(['lost', 'coast']);
        run = put(run);
        expect([wake(run), run.woken]).toEqual([true, true]);
        run = put(run);
        continue;
      }
      sail();
      run = put(run);
      if (run.session.phase === 'dawn') {
        gift();
        beginDay(run.session);
        continue;
      }
      expect(leaveCoast(run)).toBe(true);
      run = put(run);
      if (run.stage === 'over') return run;
      chooseCoast(run, run.leg === 0 ? 1 : 0);
      run = put(run);
      answer(run, way.find(([stop]) => stop === stopOf(run))![1]);
      run = put(run);
    }
  }

  it('plays on just as it would have, at every stage and in the middle of nights', () => {
    const way: Way = [['slack', 'sleep'], ['quay', 'back'], ['seed', 'row']];
    const through = voyage(way, (run) => run);
    const stages = new Set<string>();
    const seen: Seen[] = [];
    const broken = voyage(way, (run) => {
      stages.add(`${run.stage} ${run.session.phase}`);
      if (run.session.phase === 'night') {
        const at = { path: run.path, ways: run.ways, leg: run.leg, accounts: run.accounts, answers: run.answers };
        expect(run.session.map).toEqual(chartOf(at));
        seen.push({
          crew: run.session.map.run!.crew.length, pledge: run.session.map.run!.pledge, row: run.answers[run.leg - 1]?.choice === 'row',
          dream: dreaming(run), held: run.session.night!.hold !== null,
        });
      }
      const saved = json(saveRun(run));
      const again = resumeRun(saved);
      expect(json(saveRun(again))).toEqual(saved);
      expect(again.session.rules).toEqual(run.session.rules);
      return again;
    });
    expect(JSON.stringify(saveRun(broken))).toBe(JSON.stringify(saveRun(through)));
    expect(crewOf(broken)).toHaveLength(4);
    expect(broken.answers.map((a) => a.choice)).toEqual(['sleep', 'back', 'row']);
    expect([broken.woken, broken.accounts.length, summaryOf(broken).won]).toEqual([true, 4, true]);
    expect([...stages].sort()).toEqual(['coast dawn', 'coast day', 'coast lost', 'coast night', 'coast won', 'leaving won', 'over won', 'stop won']);
    expect(seen.some((s) => s.dream && s.crew === 4)).toBe(true);
    expect(seen.some((s) => s.pledge === 'back')).toBe(true);
    expect(seen.some((s) => s.row)).toBe(true);
    expect(seen.some((s) => s.held)).toBe(true);
  }, 120_000);

  it.each([
    [[['opposite', 'swap'], ['yard', 'learn'], ['anchorage', 'freighters']]],
    [[['waiting', 'spring'], ['chandler', 'lantern'], ['hull', 'lens']]],
    [[['pilot', 'ask'], ['rich', 'still'], ['waiting', 'neap']]],
  ] as [Way][])('does so by way of any stops: %j', (way) => {
    const through = voyage(way, (run) => run);
    const broken = voyage(way, (run) => {
      const saved = json(saveRun(run));
      const again = resumeRun(saved);
      expect(json(saveRun(again))).toEqual(saved);
      expect([again.session.rules, again.session.map]).toEqual([run.session.rules, run.session.map]);
      return again;
    });
    expect(JSON.stringify(saveRun(broken))).toBe(JSON.stringify(saveRun(through)));
    expect(broken.answers.map((a) => a.choice)).toEqual(way.map(([, id]) => id));
  }, 120_000);

  it('sets out again from before the first choice', () => {
    const run = resumeRun(json(saveRun(newRun(3))));
    expect(run).toEqual(newRun(3));
    expect(chooseCoast(run, 1)).toBe(true);
    const other = newRun(3);
    chooseCoast(other, 1);
    expect(run).toEqual(other);
  });
});

it('settles nothing on a coast where nothing was signed', () => {
  const s = newSession(coast({ nights: [calm()], run: { leg: 1, from: 'test', water: 'fair', seed: 1, gifts: [], crew: [], pledge: null } }));
  lightLamps(s);
  until(s, 'won');
  expect(s.reports[0]!.quay).toBe(0);
});
