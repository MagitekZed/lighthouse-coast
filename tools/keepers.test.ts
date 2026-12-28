// What the keepers make of a run's roads and stops, without anybody sailing it.
import type { Account, Run } from '../src/game/run';
import { answerStop, aheadOf, chooseCoast, choicesOf, crewOf, isSeen, newRun, stopOf, totalOf } from '../src/game/run';
import type { WaterId } from '../src/game/types';
import { rng } from '../src/game/rng';
import { STOP_IDS, type ChoiceId, type StopId } from '../src/game/stops';
import { RUN } from '../src/game/tuning';
import { answer, GOOD, pickRoad, reckon, type Good } from './keepers';
import { voyage } from './runs';

const books = (over: Partial<Account> = {}): Account => ({
  coast: 'x', name: 'X', nights: 3, home: 13, clean: 12, lost: 1, lanterns: 4,
  income: { ships: 0, stipend: 0, fields: 0, sent: 0, quay: 0, commission: 0 }, commission: { kept: 30, clean: 12, lanterns: 20 },
  fields: 2, gifts: ['pair', 'glass'], crew: [], unspent: 40, carried: 40, ...over,
});
/** The coast in play is kept, and the next to be chosen. */
const leave = (run: Run, over?: Partial<Account>): Run => {
  run.accounts.push(books({ ...(run.accounts.length > 0 && { gifts: [] }), ...over }));
  run.stage = 'leaving';
  return run;
};
/** A run that has just called at a stop, on the way from this leg to the next. */
function calling(seed: number, leg: number): Run {
  const run = newRun(seed);
  chooseCoast(run, seed % 3);
  for (;;) {
    leave(run);
    chooseCoast(run, seed % 2);
    if (run.leg === leg) return run;
    answerStop(run, answer(run, 'builder', 'none', () => 0));
  }
}
const calls = [0, 1, 2].flatMap((leg) => Array.from({ length: 12 }, (_, seed) => calling(seed, leg)));

describe('a keeper at a stop', () => {
  it('knows what every answer is worth, wherever it is open', () => {
    const met = new Map<StopId, Set<ChoiceId>>();
    for (const run of calls) {
      const open = choicesOf(run).filter((c) => c.refusal === null).map((c) => c.choice);
      met.set(stopOf(run)!, new Set([...(met.get(stopOf(run)!) ?? []), ...open]));
      for (const k of GOOD) {
        const all = reckon(run, k);
        expect(all.map((x) => x.choice).sort()).toEqual([...open].sort());
        expect(all.every((x) => Number.isFinite(x.worth))).toBe(true);
      }
    }
    expect([...met.keys()].sort()).toEqual([...STOP_IDS].sort());
  });

  it('would rather have oil the less there is of it', () => {
    const poor = { lanterns: 1, carried: 0, commission: { kept: 30, clean: 0, lanterns: 0 } };
    const rich = { carried: 160 };
    const log = (over: Partial<Account>, k: Good): number[] => calls.filter((r) => stopOf(r) === 'pilot')
      .map((r) => reckon({ ...r, accounts: r.accounts.map((a) => ({ ...a, ...over })) }, k).find((x) => x.choice === 'log')!.worth);
    for (const k of GOOD) {
      const [a, b] = [log(poor, k), log(rich, k)];
      expect(a.length).toBeGreaterThan(0);
      a.forEach((x, i) => expect(x).toBeGreaterThan(b[i]!));
    }
  });

  it('who is to change nothing changes nothing', () => {
    for (const call of calls) {
      const run: Run = { ...call, answers: [...call.answers] };
      const stop = stopOf(run)!;
      const said = answer(run, 'builder', 'none', () => 0);
      const [crew, gifts] = [crewOf(run), run.accounts.flatMap((a) => a.gifts)];
      answerStop(run, said);
      // Two have no way past them but one that brings oil, and runs.ts takes that away again.
      if (stop !== 'rich' && stop !== 'hull') expect(run.answers.at(-1)!.oil, stop).toBe(0);
      expect(run.answers.at(-1)!.sends).toBe(0);
      expect(run.session.map.lives).toBe(RUN.lanterns);
      expect(run.session.map.run).toMatchObject({ crew, gifts, pledge: null });
    }
  });
});

describe('a keeper choosing the way', () => {
  const by = (seed: number) => ({ r: rng(seed), chance: rng(seed + 99) });
  const left = (seed: number): Run => {
    const run = newRun(seed);
    chooseCoast(run, seed % 3);
    return leave(run);
  };

  it.each(['fair', 'rough', 'uncharted'] as WaterId[])('sails for %s water wherever a road leads to it', (water) => {
    let had = 0;
    for (let seed = 0; seed < 20; seed++) for (const run of [newRun(seed), left(seed)]) {
      const ahead = aheadOf(run);
      const to = ahead[pickRoad(run, 'builder', water, by(seed))]!;
      if (!ahead.some((x) => x.leg.water === water)) continue;
      had++;
      expect(to.leg.water).toBe(water);
    }
    expect(had).toBeGreaterThan(15);
  });

  it('goes by nothing that the map does not show', () => {
    for (let seed = 0; seed < 6; seed++) for (const run of [newRun(seed), left(seed)]) {
      const next = run.path.length;
      // Whatever lies further on, but for its water, is somebody else's year.
      const other = newRun(seed + 50).ways;
      const ways = run.ways.map((places, leg) => places.map((p, i) => {
        if (leg <= next) return p;
        expect(isSeen(run, leg, i)).toBe(false);
        return { ...other[leg]![i]!, water: p.water, roads: p.roads.map(({ to }, k) => ({ to, stop: other[leg]![i]!.roads[k]!.stop })) };
      }));
      for (const k of GOOD) expect(pickRoad({ ...run, ways }, k, undefined, by(seed))).toBe(pickRoad(run, k, undefined, by(seed)));
    }
  });
});

describe('a run weighed for one stop', () => {
  it('calls there unless it ends before, and with no answer leaves the oil behind', () => {
    let met = 0;
    for (let seed = 11; seed < 15 && met === 0; seed++) {
      const { won, calls, stays } = voyage('builder', seed, { bound: 'hull', road: 'chance', say: 'none', fate: 'none' });
      const at = calls.findIndex((c) => c.stop === 'hull');
      if (at < 0) {
        expect(won).toBe(false);
        continue;
      }
      met++;
      expect(calls[at]!.said).toBe('casks');
      const { carried, commission } = stays[at]!.books;
      expect(stays[at + 1]!.arrived).toBe(carried + totalOf(commission));
    }
    expect(met).toBe(1);
  }, 60_000);
});
