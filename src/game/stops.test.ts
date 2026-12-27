// The stops between the coasts of a run: what is offered, what each answer does, and the Dream that
// a night's sleep brings.
import { describe, expect, it } from 'vitest';
import type { BuildKind, Ship, ShipKind } from './types';
import { DT, RUN, STOP } from './tuning';
import { rng } from './rng';
import {
  accountOf, aheadOf, answerStop, canWake, chartOf, chooseCoast, choicesOf, crewOf, dreaming, giveIn, lastLeg, leaveCoast, legOf, newRun, resumeRun, saveRun,
  stepRun, stopOf, summaryOf, totalOf, tradeOf, wake, waysOf, type Run,
} from './run';
import { GIFTS } from './gifts';
import { RUN_LEGS, withDerelict } from './maps/run';
import { beginDay, hold, lightLamps, newSession, release, step, takeBoon, type Session } from './session';
import { askable, choicesAt, forfeit, settle, STOP_IDS, STOPS, type Call, type ChoiceId, type Pledge, type StopId } from './stops';
import { seaOf } from './night';
import { makeShip, sail } from './ships';
import { at, building, calm, coast, decline, json, until } from './testkit';
import { buildWorld } from './world';

interface Touched { readonly scraped?: number; readonly lost?: number }
type Three = readonly [StopId, StopId, StopId];

/** A run that calls at these stops, whichever way it takes. Unless told otherwise no ship ever sails on it. */
function setOut(stops: Three, { ships = false, seed = 1 } = {}): Run {
  const drawn = newRun(seed);
  const ways = drawn.ways.map((coasts, leg) => coasts.map((l) => ({
    ...l, stop: leg === 0 ? null : stops[leg - 1]!, nights: ships ? l.nights : l.nights.map((n) => ({ ...n, ships: [] })),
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

describe('every stop', () => {
  const plenty: Call = { aboard: 100, slept: false, letGo: false, sent: 6, dawns: 8, last: false };

  it('always leaves something that can be answered, each choice once and by a name of its own', () => {
    expect(STOP_IDS).toEqual(Object.keys(STOPS));
    for (const stop of STOP_IDS) for (const aboard of [0, 100]) for (const slept of [false, true]) for (const letGo of [false, true]) for (const sent of [0, 6]) for (const last of [false, true]) {
      const choices = choicesAt(stop, { aboard, slept, letGo, sent, last, dawns: last ? 2 : 8 });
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
      choicesAt(stop, { ...plenty, aboard }).find((c) => c.choice === id)!.refusal;
    const price = -choicesAt('seed', plenty).find((c) => c.choice === 'dress')!.oil;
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
        expect(aheadOf(run)).toEqual(waysOf(run)[run.leg + 1]);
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
    expect(waysOf(run)).toBe(run.ways);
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

  /** Twelve real nights by way of every stop, one of them lost and dreamt again. */
  function voyage(put: (run: Run) => Run): Run {
    let run = put(setOut(['slack', 'quay', 'seed'], { ships: true, seed: 6 }));
    let id = 1000;
    const work = (): void => {
      decline(run.session);
      Object.assign(run.session, { lives: 99, oil: run.session.oil + 100 });
      if (run.session.nightIndex > 0) return;
      const r = rng(run.leg);
      for (const [kind, count] of [['lamp', 3], ['mirror', 2], ['buoy', 2], ['field', 3]] as const) {
        for (let i = 0; i < count; i++) {
          const cell = at(4 + Math.floor(r() * 32), 3 + Math.floor(r() * 19));
          run.session.buildings.push({ ...building(kind, cell, r() * 6), id: id++, ...(kind === 'lamp' && i === 0 ? { lens: 'long', freeLens: true } : {}) });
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
      if (run.leg === 1 && run.session.nightIndex === 1 && !run.woken) {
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
        decline(run.session);
        beginDay(run.session);
        continue;
      }
      expect(leaveCoast(run)).toBe(true);
      run = put(run);
      if (run.stage === 'over') return run;
      chooseCoast(run, run.leg === 0 ? 1 : 0);
      run = put(run);
      answer(run, ({ slack: 'sleep', quay: 'back', seed: 'row', rich: 'still' } as const)[stopOf(run)!]);
      run = put(run);
    }
  }

  it('plays on just as it would have, at every stage and in the middle of nights', () => {
    const through = voyage((run) => run);
    const stages = new Set<string>();
    const seen: Seen[] = [];
    const broken = voyage((run) => {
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
  const s = newSession(coast({ nights: [calm()], run: { leg: 1, from: 'test', seed: 1, gifts: [], crew: [], pledge: null } }));
  lightLamps(s);
  until(s, 'won');
  expect(s.reports[0]!.quay).toBe(0);
});
