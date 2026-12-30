// The trades a crew learns from what it leaves standing, and what each is worth on the next coast.
import { TWISTS } from './twists';
import { describe, expect, it } from 'vitest';
import type { BuildKind, Cell, LensKind, MapDef } from './types';
import { CREW, DT, GIFT, JETTY_COST, LENS, RUN } from './tuning';
import { learntFrom, TRADE_IDS, TRADES, type TradeId } from './crew';
import { trackPrice } from './build';
import type { GiftId } from './gifts';
import { rng } from './rng';
import { RULES } from './rules';
import { accountOf, answerStop, chooseCoast, choicesOf, crewOf, leaveCoast, newRun, resumeRun, saveRun, sentBy, stepRun, type Run } from './run';
import {
  beginDay, lensPrice, lightLamps, newSession, place, quoteAt, refundFor, remove, resumeSession, retryNight, saveSession, setLens, takeBoon,
  withOneMore, type Session,
} from './session';
import { at, building, calm, coast, decline, json, until } from './testkit';

/** Five islets in open water, each with room for one tower, so that every lamp costs the same wherever it goes. */
const ISLETS: readonly Cell[] = [4, 10, 16, 22, 28].map((col) => at(col, 20));
const STILL = calm({ ships: [] });
const crewed = (crew: readonly TradeId[], over: Partial<MapDef> = {}, gifts: readonly GiftId[] = []): Session => decline(newSession(coast({
  land: [...coast().land, ...ISLETS.map(({ col, row }) => {
    const [x, y] = [col * 40 + 20, row * 40];
    return [{ x: x - 50, y: y - 70 }, { x: x + 50, y: y - 70 }, { x: x + 50, y: y + 70 }, { x: x - 50, y: y + 70 }];
  })],
  nights: [STILL, STILL, STILL, STILL], startOil: 400, run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts, crew, pledge: null }, ...over,
})));
const LAMP = RULES.cost.lamp + JETTY_COST;
const nextDay = (s: Session): void => { lightLamps(s); until(s, 'dawn'); decline(s); beginDay(s); };

// ── What teaches them ────────────────────────────────────────────────────────
/** A run on which no ship ever sails, calling only where nothing need be signed. */
function quiet(): Run {
  const drawn = newRun(1);
  const run: Run = {
    ...drawn, ways: drawn.ways.map((places) => places.map((p) => ({
      ...p, water: 'fair' as const, roads: p.roads.map((x) => ({ ...x, stop: 'quay' as const })), nights: p.nights.map((n) => ({ ...n, ships: [] })),
    }))),
  };
  chooseCoast(run, 0);
  decline(run.session);
  return run;
}
/** Play the coast out and leave it for the next. */
function leave(run: Run): void {
  while (run.session.phase !== 'won') {
    if (run.session.phase === 'dawn') beginDay(run.session);
    lightLamps(run.session);
    while (['dusk', 'night'].includes(run.session.phase)) stepRun(run, DT);
    decline(run.session);
  }
  expect(leaveCoast(run)).toBe(true);
  if (run.stage === 'leaving') expect([chooseCoast(run, 0), answerStop(run, 'pass')]).toEqual([true, true]);
}
let cells = 0;
const stand = (run: Run, kind: BuildKind, count: number): void => {
  for (let i = 0; i < count; i++) run.session.buildings.push(building(kind, at(cells++ % 40, 3 + (Math.floor(cells / 40) % 20))));
};

describe('a trade', () => {
  it('is learnt from so many of one kind standing, no fewer, and from no other', () => {
    expect([CREW.lamp, CREW.mirror, CREW.buoy, CREW.field]).toEqual([3, 2, 2, 3]);
    for (const id of TRADE_IDS) {
      const { kind } = TRADES[id];
      const of = (n: number) => Array.from({ length: n }, () => ({ kind }));
      expect([learntFrom([], []), learntFrom(of(CREW[kind] - 1), []), learntFrom(of(CREW[kind]), []), learntFrom(of(9), []), learntFrom(of(9), [id])])
        .toEqual([[], [], [id], [id], []]);
    }
    expect(new Set(TRADE_IDS.map((id) => TRADES[id].kind)).size).toBe(4);
  });

  it('comes aboard with the crew, and changes nothing on the coast that taught it', () => {
    for (const id of TRADE_IDS) {
      const run = quiet();
      stand(run, TRADES[id].kind, CREW[TRADES[id].kind]);
      expect(accountOf(run).crew, id).toEqual([id]);
      expect([run.session.map.run!.crew, crewOf(run)]).toEqual([[], []]);
      const { rules } = run.session;
      leave(run);
      expect([run.accounts[0]!.crew, crewOf(run), run.session.map.run!.crew]).toEqual([[id], [id], [id]]);
      const { twist } = run.session.map.run!;
      expect(run.session.rules).toEqual({ ...rules, ...(twist && TWISTS[twist].rules), ...TRADES[id].rules });
      if (id !== 'growers') expect(run.session.rules, id).not.toEqual(rules);
    }
  });

  it('is learnt only from what still stands when the coast is left', () => {
    const run = quiet();
    stand(run, 'lamp', 3);
    stand(run, 'mirror', 2);
    lightLamps(run.session);
    until(run.session, 'dawn');
    decline(run.session);
    beginDay(run.session);
    expect(remove(run.session, run.session.buildings.find((b) => b.kind === 'lamp')!.id)).toBe(true);
    leave(run);
    expect(run.accounts[0]!.crew).toEqual(['glaziers']);
  });

  it('is learnt once, and kept to the end; the last coast teaches nobody anything', () => {
    const run = quiet();
    for (const kinds of [['lamp'], ['lamp', 'buoy'], ['buoy', 'mirror', 'lamp'], ['field', 'lamp']] as const) {
      for (const kind of kinds) stand(run, kind, 3);
      leave(run);
    }
    expect(run.stage).toBe('over');
    expect(run.accounts.map((a) => a.crew)).toEqual([['lampwrights'], ['bellfounders'], ['glaziers'], []]);
    expect(crewOf(run)).toEqual(['lampwrights', 'bellfounders', 'glaziers']);
    expect(run.session.rules).toMatchObject({ firstLens: true, firstBuoy: true, mirrorTrack: false });
  });

  it('is not learnt from a coast that is lost', () => {
    const run = quiet();
    stand(run, 'lamp', 3);
    lightLamps(run.session);
    run.session.night!.lost = 5;
    while (run.session.phase !== 'lost') stepRun(run, DT);
    expect([run.stage, run.accounts[0]!.crew]).toEqual(['over', []]);
  });

  it('is there again when the run is taken up again, and gifts work on top of it', () => {
    const run = quiet();
    for (const id of TRADE_IDS) stand(run, TRADES[id].kind, 3);
    leave(run);
    const again = resumeRun(json(saveRun(run)));
    expect([crewOf(again), again.session.rules]).toEqual([crewOf(run), run.session.rules]);
    const s = crewed(['glaziers', 'lampwrights'], {}, ['hall']);
    expect(s.rules).toMatchObject({ mirrorTrack: false, firstLens: true, firstBuoy: false, chain: true });
    expect(quoteAt(s, 'mirror', at(5, 3)).cost).toBe(GIFT.mirrorCost);
    s.boons = ['bells'];
    takeBoon(s, 'bells');
    expect(s.rules).toMatchObject({ mirrorTrack: false, firstLens: true });
  });

  it('is nowhere in the campaign', () => {
    expect(newSession(coast()).rules).toMatchObject({ firstLens: false, firstBuoy: false, mirrorTrack: true });
  });
});

// ── Lampwrights ──────────────────────────────────────────────────────────────
describe('Lampwrights', () => {
  const lamps = (count: number, crew: readonly TradeId[] = ['lampwrights']): Session => {
    const s = crewed(crew);
    for (let i = 0; i < count; i++) expect(place(s, 'lamp', ISLETS[i]!)).not.toBeNull();
    expect(s.oil).toBe(400 - LAMP * count);
    return s;
  };
  /** Fits a lens and says what it cost, which must be what was asked for it. */
  const fit = (s: Session, id: number, lens: LensKind): number => {
    const asked = lensPrice(s, s.buildings.find((b) => b.id === id)!, lens);
    const { oil } = s;
    expect(setLens(s, id, lens)).toBe(true);
    expect(oil - s.oil).toBe(asked);
    return asked + 0;
  };
  const free = (s: Session): number[] => s.buildings.filter((b) => b.freeLens).map((b) => b.id);
  const PRICE = LENS.long.cost;

  it('fit the first lens for nothing, whichever it is, and charge for the next', () => {
    for (const lens of ['twin', 'long'] as const) {
      const s = lamps(2);
      expect([fit(s, 1, lens), fit(s, 2, lens)]).toEqual([0, LENS[lens].cost]);
      expect(free(s)).toEqual([1]);
    }
    const plain = lamps(2, []);
    expect([fit(plain, 1, 'long'), fit(plain, 2, 'twin')]).toEqual([PRICE, LENS.twin.cost]);
  });

  it('swap that lens for another for nothing, today or later', () => {
    const s = lamps(2);
    expect([fit(s, 1, 'long'), fit(s, 1, 'twin'), fit(s, 1, 'long')]).toEqual([0, 0, 0]);
    nextDay(s);
    expect([fit(s, 1, 'twin'), fit(s, 1, 'long'), free(s)]).toEqual([0, 0, [1]]);
  });

  it('take it off for nothing, and fit it to the next plain lamp that asks', () => {
    for (const later of [false, true]) {
      const s = lamps(2);
      fit(s, 1, 'long');
      if (later) nextDay(s);
      expect([fit(s, 1, 'standard'), free(s)]).toEqual([0, []]);
      expect([fit(s, 2, 'twin'), free(s)]).toEqual([0, [2]]);
      expect(fit(s, 1, 'long')).toBe(PRICE);
      expect([fit(s, 1, 'standard'), fit(s, 2, 'standard'), fit(s, 1, 'long'), free(s)]).toEqual([-PRICE, 0, 0, [1]]);
    }
  });

  it('get it back with the lamp it was on, for which nothing is paid', () => {
    for (const later of [false, true]) {
      const s = lamps(2);
      fit(s, 1, 'long');
      if (later) nextDay(s);
      expect(refundFor(s, s.buildings[0]!)).toBe(later ? LAMP / 2 : LAMP);
      const { oil } = s;
      expect(remove(s, 1)).toBe(true);
      expect(s.oil).toBe(oil + (later ? LAMP / 2 : LAMP));
      expect([fit(s, 2, 'long'), free(s)]).toEqual([0, [2]]);
    }
  });

  it('leave the track to a lamp with a free lens paid for, when others run on it', () => {
    const built = (fitted: boolean, later: boolean): Session => {
      const s = crewed(['lampwrights']);
      place(s, 'lamp', at(20, 5));
      if (fitted) fit(s, 1, 'long');
      place(s, 'lamp', at(17, 5));
      if (later) nextDay(s);
      return s;
    };
    for (const later of [false, true]) {
      const [s, plain] = [built(true, later), built(false, later)];
      expect(refundFor(s, s.buildings[0]!)).toBe(refundFor(plain, plain.buildings[0]!));
      for (const x of [s, plain]) { remove(x, 1); }
      expect(s.buildings[0]!.paid).toBe(plain.buildings[0]!.paid);
      if (later) continue;
      remove(s, 2);
      expect(s.oil).toBe(400);
    }
  });

  it('never gild a lens that was paid for: that one sells as it always did', () => {
    const s = lamps(2);
    fit(s, 1, 'long');
    fit(s, 2, 'long');
    expect(refundFor(s, s.buildings[1]!)).toBe(LAMP + PRICE);
    nextDay(s);
    expect([refundFor(s, s.buildings[0]!), refundFor(s, s.buildings[1]!)]).toEqual([LAMP / 2, (LAMP + PRICE) / 2]);
    expect([fit(s, 2, 'standard'), fit(s, 2, 'long')]).toEqual([-PRICE / 2, PRICE / 2]);
  });

  it('give the lens to a lamp once the great light has taken all others down', () => {
    const s = lamps(2);
    fit(s, 1, 'long');
    fit(s, 2, 'long');
    s.boons = ['great'];
    takeBoon(s, 'great');
    expect([s.buildings, s.oil]).toEqual([[], 400]);
  });

  it('remember whose lens it is through a night put down, a morning gone back to and a day resumed', () => {
    const s = lamps(2);
    fit(s, 1, 'long');
    nextDay(s);
    for (const t of [resumeSession(s.map, json(saveSession(s))), retryNight(s), newSession(s.map, s.seed, json(s.dayStart))]) {
      expect(free(t)).toEqual([1]);
      expect([fit(t, 2, 'long'), fit(t, 1, 'twin')]).toEqual([PRICE, 0]);
    }
  });
});

describe('no order of building, fitting, swapping and removing', () => {
  /** What stands now would cost this much bought outright, with all the crew does for nothing. */
  const outright = (s: Session): number => {
    const lenses = s.buildings.map((b) => LENS[b.lens].cost);
    const bells = s.buildings.filter((b) => b.kind === 'buoy').length;
    return s.buildings.filter((b) => b.kind === 'lamp').length * LAMP + lenses.reduce((a, b) => a + b, 0) - Math.max(0, ...lenses)
      + Math.max(0, bells - 1) * s.rules.cost.buoy;
  };
  const BUOYS = [5, 12, 19, 26].map((col) => at(col, 15));

  it('makes oil out of the first free lens or the first free bell, on one day or over several', () => {
    let deals = 0;
    for (let seed = 0; seed < 120; seed++) {
      const r = rng(seed);
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
      const s = crewed(['lampwrights', 'bellfounders']);
      let income = 400;
      for (let day = 0; day < 4; day++) {
        for (let i = 0; i < 14; i++) {
          const { oil } = s;
          const b = s.buildings.length > 0 ? pick(s.buildings) : null;
          const roll = r();
          if (roll < 0.25) { if (place(s, 'lamp', pick(ISLETS))) deals++; }
          else if (roll < 0.4) { if (place(s, 'buoy', pick(BUOYS))) deals++; }
          else if (b && roll < 0.55) {
            const back = refundFor(s, b);
            expect(remove(s, b.id)).toBe(true);
            expect(s.oil).toBe(oil + back);
            deals++;
          } else if (b?.kind === 'lamp') {
            const lens = pick(['standard', 'twin', 'long'] as const);
            const price = lensPrice(s, b, lens);
            if (setLens(s, b.id, lens)) { expect(s.oil).toBe(oil - price); deals++; }
          }
          const where = `seed ${seed}, day ${day}, step ${i}`;
          const fitted = s.buildings.filter((x) => x.freeLens);
          expect(fitted.length, where).toBeLessThanOrEqual(1);
          expect(fitted.every((x) => x.lens !== 'standard'), where).toBe(true);
          expect(s.buildings.every((x) => x.paid >= 0), where).toBe(true);
          expect(s.oil, where).toBeLessThanOrEqual(income - outright(s));
          // On the first day whatever was spent stands there to be counted, and all of it can be had back.
          if (day === 0) expect(s.oil + s.buildings.reduce((n, x) => n + x.paid, 0), where).toBe(400);
        }
        if (day === 0) {
          const t = resumeSession(s.map, json(saveSession(s)));
          for (const x of [...t.buildings].sort(() => r() - 0.5)) remove(t, x.id);
          expect([t.oil, t.buildings.length]).toEqual([400, 0]);
        }
        if (day === 3) break;
        const before = s.oil;
        lightLamps(s);
        until(s, 'dawn');
        // The lamps burn oil at dusk, which only ever leaves less.
        income += Math.max(0, s.oil - before);
        decline(s);
        beginDay(s);
      }
    }
    expect(deals).toBeGreaterThan(2500);
  }, 60_000);
});

// ── Bellfounders ─────────────────────────────────────────────────────────────
describe('Bellfounders', () => {
  const [a, b, c] = [at(5, 15), at(12, 15), at(19, 15)];
  const PRICE = RULES.cost.buoy;

  it('lay the first bell for nothing, even with nothing in store, and charge for the rest', () => {
    const s = crewed(['bellfounders'], { startOil: 0 });
    expect(quoteAt(s, 'buoy', a)).toMatchObject({ cost: 0, refusal: null });
    expect(place(s, 'buoy', a)!.paid).toBe(0);
    expect(quoteAt(s, 'buoy', b)).toMatchObject({ cost: PRICE, refusal: 'oil' });
    const plain = crewed([]);
    expect(quoteAt(plain, 'buoy', a).cost).toBe(PRICE);
  });

  it('pay nothing when it is taken up, and lay it again elsewhere for nothing', () => {
    for (const later of [false, true]) {
      const s = crewed(['bellfounders']);
      place(s, 'buoy', a);
      if (later) nextDay(s);
      const { oil } = s;
      remove(s, s.buildings[0]!.id);
      expect(s.oil).toBe(oil);
      expect([place(s, 'buoy', b)!.paid, s.oil]).toEqual([0, oil]);
    }
  });

  it('do not count a bell that was paid for as theirs', () => {
    const s = crewed(['bellfounders']);
    place(s, 'buoy', a);
    place(s, 'buoy', b);
    expect(s.oil).toBe(400 - PRICE);
    remove(s, s.buildings[0]!.id);
    // One still stands, so the next is not the first.
    expect(quoteAt(s, 'buoy', c).cost).toBe(PRICE);
    remove(s, s.buildings[0]!.id);
    expect([s.oil, quoteAt(s, 'buoy', c).cost]).toEqual([400, 0]);
  });

  it('are reckoned with when a bell is only being tried out', () => {
    const s = crewed(['bellfounders'], { startOil: LAMP + 2 });
    place(s, 'lamp', ISLETS[0]!);
    expect(withOneMore(s, 'buoy', a, 0)[0]!.fuelled).toBe(true);
    // At the coast's own price too.
    expect(quoteAt(crewed(['bellfounders'], { rules: { cost: { ...RULES.cost, ...RUN.cost } } }), 'buoy', a).cost).toBe(0);
  });
});

// ── Glaziers ─────────────────────────────────────────────────────────────────
describe('Glaziers', () => {
  it('set up mirrors anywhere on land for the price of the mirror alone', () => {
    const s = crewed(['glaziers']);
    const plain = crewed([]);
    for (const cell of [at(3, 3), at(20, 5), ISLETS[0]!]) {
      expect(quoteAt(plain, 'mirror', cell).cost).toBeGreaterThan(RULES.cost.mirror);
      expect(quoteAt(s, 'mirror', cell)).toEqual({ cost: RULES.cost.mirror, path: [], jetty: false, newTrack: 0, refusal: null });
    }
    expect(quoteAt(s, 'mirror', at(20, 12)).refusal).toBe('water');
    // Everything else still needs a way to it.
    for (const kind of ['lamp', 'field'] as const) expect(quoteAt(s, kind, at(12, 3))).toEqual(quoteAt(plain, kind, at(12, 3)));
  });

  it('lay no track that others could use, and have the price of the mirror back', () => {
    const s = crewed(['glaziers']);
    const m = place(s, 'mirror', at(20, 4))!;
    const lamp = quoteAt(s, 'lamp', at(20, 6));
    expect(lamp.cost).toBe(RULES.cost.lamp + trackPrice(lamp.newTrack));
    expect(lamp.newTrack).toBe(quoteAt(crewed([]), 'lamp', at(20, 6)).newTrack);
    place(s, 'lamp', at(20, 6));
    expect(refundFor(s, m)).toBe(RULES.cost.mirror);
    nextDay(s);
    expect(refundFor(s, m)).toBe(RULES.cost.mirror / 2);
  });
});

// ── Growers ──────────────────────────────────────────────────────────────────
describe('Growers', () => {
  it('make the first three fields left on every coast send more, those left before they knew how too', () => {
    const run = quiet();
    stand(run, 'field', 2);
    leave(run);
    expect([crewOf(run), run.session.map.sent]).toEqual([[], [4, 4, 4]]);
    stand(run, 'field', 4);
    // Not yet: the trade comes aboard when the coast is left.
    expect(accountOf(run).crew).toEqual(['growers']);
    leave(run);
    expect(run.session.map.sent).toEqual([16, 16, 16]);
    stand(run, 'field', 1);
    leave(run);
    expect(run.session.map.sent).toEqual([19, 19, 19]);
    expect(run.accounts.map((a) => a.income.sent)).toEqual([0, 12, 48]);
  });

  it('change nothing about fields on the coast where the crew is', () => {
    const yields = [[], ['growers']].map((crew) => {
      const s = crewed(crew as TradeId[]);
      place(s, 'field', at(12, 3));
      nextDay(s);
      return s.reports[0]!.harvest;
    });
    expect(yields[1]).toBe(yields[0]);
  });

  it('are counted in the Seed Ship\'s ledger', () => {
    const run = quiet();
    for (const p of run.ways.flat()) for (const x of p.roads) Object.assign(x, { stop: 'seed' });
    for (let i = 0; i < 3; i++) { stand(run, 'field', 3); if (i < 2) leave(run); }
    while (run.session.phase !== 'won') {
      if (run.session.phase === 'dawn') beginDay(run.session);
      lightLamps(run.session);
      while (['dusk', 'night'].includes(run.session.phase)) stepRun(run, DT);
      decline(run.session);
    }
    leaveCoast(run);
    chooseCoast(run, 0);
    expect(choicesOf(run)[0]!.text).toContain(`they would send ${3 * 9 * 2}.`);
  });
});

describe('what is said of a trade', () => {
  it('is what it does', () => {
    expect(TRADES.growers.text).toBe('Each of the first 3 fields left on a coast sends 3 oil a dawn, not 2.');
    for (const n of [1, 2, 3]) expect([sentBy(n), sentBy(n, ['growers'])]).toEqual([2 * n, 3 * n]);
    expect(sentBy(5, ['growers']) - sentBy(3, ['growers'])).toBe(sentBy(5) - sentBy(3));
    for (const id of TRADE_IDS) {
      expect(TRADES[id].name.length).toBeGreaterThan(0);
      expect(TRADES[id].text).toMatch(/^[A-Z].*\.$/);
    }
  });
});
