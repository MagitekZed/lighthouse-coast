// The coasts of a run side by side: ahead, in hand, kept or lost. Shown before setting out,
// while a run waits, and when it is over.
import type { Run } from '../game/run';
import { RUN_COASTS } from '../game/maps/run';
import { h } from './dom';
import { lantern } from './dress';
import { sketch } from './sketch';
import { plural } from './words';

type State = 'ahead' | 'here' | 'kept' | 'lost' | 'unseen';
interface Stop { readonly state: State; readonly line: string; readonly lanterns?: number }

/** `run` null: a run that has not set out. */
export function stopsOf(run: Readonly<Run> | null): Stop[] {
  return RUN_COASTS.map(({ chart }, i) => {
    const a = run?.accounts[i];
    if (a && !(run.stage === 'over' && run.session.phase === 'lost' && i === run.leg)) {
      return { state: 'kept', line: `${plural(a.home, 'ship')} home`, lanterns: a.lanterns };
    }
    if (a) return { state: 'lost', line: `Lost on night ${run.session.nightIndex + 1}` };
    if (run?.stage === 'over') return { state: 'unseen', line: 'Not reached' };
    if (run && i === run.leg) return { state: 'here', line: `Night ${run.session.nightIndex + 1} of ${run.route[i]!.nights.length}` };
    return { state: 'ahead', line: chart.blurb };
  });
}

/** The chart of one stop. Which lanes are sailed is settled when a run sets out, so before that it shows none. */
export function stopSketch(i: number, run: Readonly<Run> | null): SVGSVGElement {
  const { chart } = RUN_COASTS[i]!;
  return sketch({ ...chart, lanes: (run?.route[i]?.lanes ?? []).map((k) => chart.lanes[k]!) });
}

export function route(run: Readonly<Run> | null): HTMLElement {
  return h('ol', { class: 'sheets route' }, ...stopsOf(run).map(({ state, line, lanterns }, i) =>
    h('li', {}, h('div', { class: 'sheet', 'data-state': state, ...(state === 'here' ? { 'aria-current': 'step' } : {}) },
      stopSketch(i, run), h('span', { class: 'no' }, String(i + 1)), h('div', { class: 'legend-block' },
        h('span', { class: 'words' }, h('strong', {}, RUN_COASTS[i]!.chart.name), h('span', {}, line),
        ...(lanterns === undefined ? [] : [h('span', { class: 'lanterns', role: 'img', 'aria-label': `${plural(lanterns, 'lantern')} lit` }, ...Array.from({ length: lanterns }, lantern))])))))));
}
