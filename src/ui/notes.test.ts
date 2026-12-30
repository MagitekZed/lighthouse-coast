import type { Progress, View } from '../app/view';
import { CAMPAIGN, mapById } from '../game/maps';
import { newRun, type Run } from '../game/run';
import type { GiftId } from '../game/gifts';
import { challengeOf } from '../game/deal';
import { beginDay, hold, lightLamps, newSession, place, release, step, takeBoon } from '../game/session';
import { at, decline, until } from '../game/testkit';
import { COLS, DT, RUN } from '../game/tuning';
import { TWISTS } from '../game/twists';
import { landing, noteOf, WATER_NOTES } from './notes';

const told = (...ids: string[]): Partial<Progress> => ({ told: ids, marks: {} });
const seen = (run: Run, view: Partial<View> = {}, progress = told()): string | null =>
  noteOf(run.session, { tool: null, run, ...view } as View, progress as Progress)?.id ?? null;
/** A run whose first coast has been looked at for a while. */
const ashore = (): Run => {
  const run = newRun(4);
  run.session.clock = 10;
  decline(run.session);
  return run;
};

/** The same morning on the last coast there is. */
const ending = (run: Run): Run => {
  const { map } = run.session;
  return { ...run, session: { ...run.session, map: { ...map, run: { ...map.run!, leg: run.ways.length - 1 } } } };
};

describe('the notes about uncharted water', () => {
  it('come one after the other on the first morning that a new channel opens, until something is built or both have been read', () => {
    const map = CAMPAIGN[1]!;
    const s = newSession({ ...map, lives: 99, startOil: 400 });
    const note = (ids: string[] = []): string | null => noteOf(s, { tool: null } as View, told(...ids) as Progress)?.id ?? null;
    for (let night = 0; night < 2; night++) {
      expect(note()).toBeNull();
      lightLamps(s);
      until(s, 'dawn');
      beginDay(s);
    }
    expect([note(), note(['uncharted']), note(['uncharted', 'drift'])]).toEqual(['uncharted', 'drift', null]);
    // They point at the channel they are about, and the hint they stand before is still there once something is built.
    for (const n of WATER_NOTES) expect(n.first!(s).y).toBeLessThan(250);
    expect(map.hints.find((h) => h.night === 2)).toMatchObject({ when: 'today' });
    expect(place(s, 'lamp', at(20, 7))).not.toBeNull();
    expect(note()).toBeNull();
    lightLamps(s);
    expect(note()).toBeNull();
  });
});

it('points at water that is still uncharted, where a new channel runs on in an old one', () => {
  const map = mapById('long-gallery')!;
  const s = newSession(map, undefined, { ...newSession(map).dayStart, nightIndex: 3 });
  const [old, fresh] = s.world.lanes;
  const p = WATER_NOTES[0]!.first!(s);
  const from = (lane: typeof old): number => Math.min(...lane!.points.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
  expect(from(fresh)).toBeLessThan(1);
  expect(from(old)).toBeGreaterThan(50);
});

describe('the note about uncharted water on a run', () => {
  const lying = (uncharted: 'none' | 'unsailed' | 'all'): Run => {
    const run = ashore();
    const { map } = run.session;
    run.session = newSession({ ...map, lives: 99, rules: { ...map.rules, uncharted } }, 1);
    run.session.clock = 10;
    decline(run.session);
    return run;
  };
  it('comes before anything else that can wait, points at a channel nobody has sailed, and is said once', () => {
    const run = lying('unsailed');
    expect([seen(run), seen(run, {}, told('unsailed'))]).toEqual(['unsailed', 'behind']);
    expect(seen(run, { tool: 'field' })).toBe('fields');
    const at0 = noteOf(run.session, { tool: null, run } as unknown as View, told() as Progress)!.first!(run.session);
    expect(run.session.world.lanes[run.session.forecast.uncharted[0]!]!.points.some((p) => Math.hypot(p.x - at0.x, p.y - at0.y) < 40)).toBe(true);
    // The campaign's own words for it are never said on a run.
    expect(seen(run, {}, told('unsailed', 'behind'))).toBeNull();
  });
  it('is not said of charted water, nor of a blind chart, nor once every channel in use has been sailed', () => {
    expect([seen(lying('none')), seen(lying('all'), {}, told('behind'))]).toEqual(['behind', 'blind']);
    const run = lying('unsailed');
    lightLamps(run.session);
    until(run.session, 'dawn');
    decline(run.session);
    beginDay(run.session);
    const left = run.session.forecast.uncharted.length;
    expect(seen(run, {}, told('crew'))).toBe(left > 0 ? 'unsailed' : null);
  });
});

describe('notes about a run', () => {
  it('says first that nothing built can come along, and says it once', () => {
    expect(seen(ashore())).toBe('behind');
    expect(seen(ashore(), {}, told('behind'))).toBeNull();
  });

  it('waits until the coast has said its name', () => {
    const run = newRun(4);
    expect(landing(run.session, { tool: null, run } as View)).toBe(true);
    decline(run.session);
    expect(seen(run)).toBeNull();
    expect(seen(run, { tool: 'field' })).toBe('fields');
  });

  it('speaks of the oil that must stay only on a last morning, and only if there is too much', () => {
    const run = ashore();
    const s = run.session;
    s.nightIndex = 2;
    s.oil = RUN.carry;
    expect(seen(run)).toBeNull();
    s.oil = RUN.carry + 1;
    expect(seen(run)).toBe('carry');
    s.phase = 'night';
    expect(seen(run)).toBeNull();
    s.phase = 'day';
    expect(seen(ending(run))).toBe('end');
  });

  it('tells what a field goes on to send when one is first taken up, and where it no longer pays', () => {
    const run = ashore();
    expect(seen(run, { tool: 'field' })).toBe('fields');
    expect(seen(run, { tool: 'lamp' }, told('behind'))).toBeNull();
    // From the last coast there is nowhere to send it.
    expect(seen(ending(run), { tool: 'field' }, told('behind'))).toBe('late');
    const { meadowCells } = run.session.world;
    run.session.oil = 99;
    for (const k of [...meadowCells].slice(0, RUN.field.full)) place(run.session, 'field', at(k % COLS, Math.floor(k / COLS)));
    expect(seen(run, { tool: 'field' })).toBeNull();
  });

  it('tells on a second morning what the crew learns from, until they have a trade, and not on the last coast', () => {
    const run = ashore();
    run.session.nightIndex = 1;
    expect(seen(run)).toBe('crew');
    expect(seen(ending(run))).toBeNull();
    const { map } = run.session;
    expect(seen({ ...run, session: { ...run.session, map: { ...map, run: { ...map.run!, crew: ['growers'] } } } })).toBeNull();
  });

  it('says what the rule of a coast is, once for each, and once that a night changes part-way', () => {
    const run = ashore();
    const { map } = run.session;
    const s = newSession({ ...map, startOil: 400, rules: { ...map.rules, badOil: true }, run: { ...map.run!, twist: 'badOil' } }, 1);
    s.clock = 10;
    decline(s);
    const there = { ...run, session: s };
    // With no lamp there is nothing yet that could go out.
    expect([seen(there), seen(there, {}, told('twist-badOil'))]).toEqual(['twist-badOil', 'behind']);
    // The note itself says the rule: on a phone it may lie over the picture that would.
    expect(noteOf(s, { tool: null, run: there } as unknown as View, told() as Progress)!.text).toBe(`${TWISTS.badOil.name} on this coast. ${TWISTS.badOil.text}`);
    for (let k = 0; !s.buildings.length; k++) place(s, 'lamp', at(k % COLS, Math.floor(k / COLS)));
    expect([seen(there), seen(there, {}, told('twist-badOil')), seen(there, {}, told('twist-badOil', 'parts'))]).toEqual(['twist-badOil', 'parts', null]);

    // How ships fare in a part is not said of water nobody has sailed, nor ever under a blind chart.
    const under = (uncharted: 'unsailed' | 'all'): string | null => {
      const t = newSession({ ...s.map, rules: { ...s.map.rules, uncharted } }, 1);
      t.clock = 10;
      decline(t);
      for (let k = 0; !t.buildings.length; k++) place(t, 'lamp', at(k % COLS, Math.floor(k / COLS)));
      expect(t.forecast.parts.length).toBeGreaterThan(1);
      return seen({ ...run, session: t }, {}, told('twist-badOil', 'unsailed', 'blind'));
    };
    expect([under('unsailed'), under('all')]).toEqual([null, 'parts-blind']);
  });

  it('explains a tool the campaign has not taught, and no other', () => {
    const run = ashore();
    expect([seen(run, { tool: 'mirror' }), seen(run, { tool: 'buoy' })]).toEqual(['mirror', 'buoy']);
    const kept = { kept: true, allHome: false, clockwork: false, steadyHand: false };
    const taught = { ...told('behind'), marks: { 'blind-side': kept, haar: kept } };
    expect([seen(run, { tool: 'mirror' }, taught), seen(run, { tool: 'buoy' }, taught)]).toEqual([null, null]);
  });

  it('says of the bell buoy, before the first is laid, that it needs shallow water', () => {
    const run = ashore();
    expect(noteOf(run.session, { tool: 'buoy', run } as unknown as View, told() as Progress)!.text).toContain('shallow water');
  });

  it('keeps quiet while a gift waits, whatever else is due', () => {
    const run = newRun(4);
    run.session.clock = 10;
    expect(seen(run)).toBeNull();
    expect(seen(run, { unsaved: true })).toBeNull();
    decline(run.session);
    expect(seen(run)).toBe('behind');
  });

  it('shows how a gift is used at the moment it first matters, and only with that gift', () => {
    const having = (...ids: GiftId[]): Run => {
      const run = ashore();
      for (const id of ids) {
        run.session.boons = [id];
        takeBoon(run.session, id);
      }
      return run;
    };
    const lampOn = (run: Run): number => {
      for (let k = 0; ; k++) {
        const b = place(run.session, 'lamp', at(k % COLS, Math.floor(k / COLS)));
        if (b) return b.id;
      }
    };
    const blind = having('blind');
    expect([seen(blind), seen(blind, { tool: 'mirror' })]).toEqual(['behind', 'mirror']);
    const great = having('great');
    expect([seen(great), seen(great, { tool: 'buoy' })]).toEqual(['great', 'buoy']);
    lampOn(great);
    // There was no moment before this for what every keeper of a run is told.
    expect([seen(great), seen(great, {}, told('behind'))]).toEqual(['behind', null]);
    lampOn(blind);
    expect(seen(blind)).toBe('blind');

    const counter = having('counter');
    const selected = lampOn(counter);
    expect([seen(counter), seen(counter, { selected })]).toEqual([null, 'counter']);
    const pair = having('pair');
    expect([seen(pair, { tool: 'lamp' }), seen(ashore(), { tool: 'lamp' })]).toEqual(['pair', 'behind']);

    const lash = having('lash');
    lampOn(lash);
    lightLamps(lash.session);
    until(lash.session, 'night');
    expect(seen(lash)).toBeNull();
    hold(lash.session, { x: 700, y: 500 });
    step(lash.session, DT);
    release(lash.session);
    // One quick hold is not long enough to read it, so it stays when that is over.
    expect(seen(lash)).toBe('lash');
    expect(seen(lash, {}, told('lash'))).toBeNull();

    const two = having('two');
    lampOn(two);
    lightLamps(two.session);
    until(two.session, 'night');
    expect(seen(two)).toBeNull();
    hold(two.session, { x: 700, y: 500 });
    step(two.session, DT);
    expect(seen(two)).toBe('two');
    const fields = having('fields');
    expect([seen(fields, { tool: 'lamp' }), seen(fields, { tool: 'field' }), seen(fields, { tool: 'field' }, told('beside'))]).toEqual(['beside', 'beside', 'fields']);
    expect(seen(having('horn'), {}, told('behind'))).toBe('horn');
  });

  it('says at once, by day or by night, that nothing is being saved', () => {
    const run = ashore();
    expect(seen(run, { unsaved: true })).toBe('unsaved');
    run.session.phase = 'night';
    expect(seen(run, { unsaved: true })).toBe('unsaved');
    expect(seen(run, { unsaved: true }, told('unsaved'))).toBeNull();
  });
});

it('says nothing in a challenge but that it is not being saved', () => {
  const s = newSession(challengeOf(CAMPAIGN[1]!, 1));
  const note = (unsaved: boolean, progress = told()): string | undefined => noteOf(s, { tool: null, run: null, unsaved } as View, progress as Progress)?.text;
  expect(note(false)).toBeUndefined();
  expect(note(true)).toContain('ends the challenge');
  expect(note(true, told('unsaved-challenge'))).toBeUndefined();
});
