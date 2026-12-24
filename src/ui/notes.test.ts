import type { Progress, View } from '../app/view';
import { newRun, type Run } from '../game/run';
import { place } from '../game/session';
import { at } from '../game/testkit';
import { COLS, RUN } from '../game/tuning';
import { landing, runNote } from './notes';

const told = (...ids: string[]): Partial<Progress> => ({ told: ids, marks: {} });
const seen = (run: Run, view: Partial<View> = {}, progress = told()): string | null =>
  runNote(run.session, { tool: null, run, ...view } as View, progress as Progress)?.id ?? null;
/** A run whose first coast has been looked at for a while. */
const ashore = (): Run => {
  const run = newRun(4);
  run.session.clock = 10;
  return run;
};

describe('notes about a run', () => {
  it('says first that nothing built can come along, and says it once', () => {
    expect(seen(ashore())).toBe('behind');
    expect(seen(ashore(), {}, told('behind'))).toBeNull();
  });

  it('waits until the coast has said its name', () => {
    const run = newRun(4);
    expect(landing(run.session, { tool: null, run } as View)).toBe(true);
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
    expect(seen({ ...run, route: run.route.slice(0, 1) })).toBe('end');
  });

  it('tells what a field goes on to send when one is first taken up, and where it no longer pays', () => {
    const run = ashore();
    expect(seen(run, { tool: 'field' })).toBe('fields');
    expect(seen(run, { tool: 'lamp' }, told('behind'))).toBeNull();
    // From the last coast there is nowhere to send it.
    expect(seen({ ...run, route: run.route.slice(0, 1) }, { tool: 'field' }, told('behind'))).toBe('late');
    const { meadowCells } = run.session.world;
    run.session.oil = 99;
    for (const k of [...meadowCells].slice(0, RUN.field.full)) place(run.session, 'field', at(k % COLS, Math.floor(k / COLS)));
    expect(seen(run, { tool: 'field' })).toBeNull();
  });

  it('explains a tool the campaign has not taught, and no other', () => {
    const run = ashore();
    expect([seen(run, { tool: 'mirror' }), seen(run, { tool: 'buoy' })]).toEqual(['mirror', 'buoy']);
    const kept = { kept: true, allHome: false, clockwork: false, steadyHand: false };
    const taught = { ...told('behind'), marks: { 'blind-side': kept, haar: kept } };
    expect([seen(run, { tool: 'mirror' }, taught), seen(run, { tool: 'buoy' }, taught)]).toEqual([null, null]);
  });

  it('says at once, by day or by night, that nothing is being saved', () => {
    const run = ashore();
    expect(seen(run, { unsaved: true })).toBe('unsaved');
    run.session.phase = 'night';
    expect(seen(run, { unsaved: true })).toBe('unsaved');
    expect(seen(run, { unsaved: true }, told('unsaved'))).toBeNull();
  });
});
