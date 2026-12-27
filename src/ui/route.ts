// The way of a run: every coast it may call at, leg by leg, and the stops between them. Shown before
// setting out, wherever the way forks, while a run waits, and, coast by coast, when it is over.
import { aheadOf, legOf, waysOf, type Run } from '../game/run';
import type { Rules } from '../game/rules';
import { chartFor, planOf, type Leg } from '../game/maps/run';
import { STOPS } from '../game/stops';
import { attr, button, differ, h, svg } from './dom';
import { icon, lantern } from './dress';
import { sketch } from './sketch';
import { hasDerelict, nightsText, plural, tradeText } from './words';

/** `open`: may be chosen now. `passed`: another was. `unseen`: the run ended before it. */
type State = 'open' | 'ahead' | 'here' | 'kept' | 'lost' | 'passed' | 'unseen';
export interface Call { readonly leg: Leg; readonly state: State; readonly line: string; readonly lanterns?: number }

export function callsOf(run: Readonly<Run>): Call[][] {
  const open = aheadOf(run).length > 0 ? run.path.length : -1;
  return waysOf(run).map((coasts, k) => coasts.map((leg, i): Call => {
    const a = run.accounts[k];
    if (k < run.path.length && run.path[k] !== i) return { leg, state: 'passed', line: 'Not taken' };
    if (a && !(run.stage === 'over' && run.session.phase === 'lost' && k === run.leg)) {
      return { leg, state: 'kept', line: `${plural(a.home, 'ship')} home`, lanterns: a.lanterns };
    }
    if (a) return { leg, state: 'lost', line: `Lost on night ${run.session.nightIndex + 1}` };
    if (run.stage === 'over') return { leg, state: 'unseen', line: 'Not reached' };
    if (run.stage === 'coast' && k === run.leg) return { leg, state: 'here', line: `Night ${run.session.nightIndex + 1} of ${leg.nights.length}` };
    return { leg, state: k === open ? 'open' : 'ahead', line: tradeText(leg, run.session.rules) };
  }));
}

export const legSketch = (leg: Leg): SVGSVGElement => sketch(chartFor(leg));

/** The ship that was let go, on the coast where she sails again. */
const derelict = (nights: Leg['nights']): HTMLElement[] => {
  const night = nights.findIndex(hasDerelict) + 1;
  return night > 0 ? [h('span', { class: 'by' }, icon('derelict'), `A derelict on night ${night}`)] : [];
};

/** Tide and weather, night by night, as the ticket draws them. */
const waters = ({ nights }: Leg, rules: Rules): HTMLElement => h('span', { class: 'waters', role: 'img', 'aria-label': nightsText(nights, rules) }, ...nights.map((n) => {
  const tide = icon('tide');
  tide.style.transform = `rotate(${n.currentDir}rad)`;
  return h('span', {}, tide, icon(n.weather));
}), ...derelict(nights));

/** The stop on the way there; what it offers, for whoever is choosing now. */
const by = ({ stop }: Leg, open: boolean): HTMLElement[] => (stop ? [h('span', { class: 'by' }, icon(stop),
  h('span', {}, STOPS[stop].name, ...(open ? [h('small', {}, STOPS[stop].offers)] : [])))] : []);

function words({ leg, state, line, lanterns }: Call, rules: Rules): HTMLElement {
  const ahead = state === 'open' || state === 'ahead';
  return h('span', { class: 'legend-block' }, h('span', { class: 'words' },
    h('strong', {}, planOf(leg).chart.name), h('span', {}, line),
    ...(lanterns === undefined ? [] : [h('span', { class: 'lanterns', role: 'img', 'aria-label': `${plural(lanterns, 'lantern')} lit` }, ...Array.from({ length: lanterns }, lantern))]),
    ...(ahead ? [waters(leg, rules), ...by(leg, state === 'open')] : [])));
}

const card = (call: Call, no: number, rules: Rules): HTMLElement =>
  h('div', { class: 'sheet', 'data-state': call.state, ...(call.state === 'here' ? { 'aria-current': 'step' } : {}) },
    legSketch(call.leg), h('span', { class: 'no' }, String(no)), words(call, rules));

/** The coasts a run has called at, one after another. */
export function voyage(run: Readonly<Run>): HTMLElement {
  const calls = callsOf(run);
  const { rules } = run.session;
  return h('ol', { class: 'sheets route' }, ...run.path.map((i, k) => h('li', {}, card(calls[k]![i]!, k + 1, rules))));
}

/** Lines from every coast of one leg to every coast of the next, on a square 100 across. */
const heights = (n: number): number[] => Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 100);
function roads(run: Readonly<Run>, k: number): SVGSVGElement {
  const from = heights(run.ways[k - 1]!.length);
  const to = heights(run.ways[k]!.length);
  // A road behind is one that was taken; the rest of them are only still open where nothing is settled yet.
  const state = (i: number, j: number): string => {
    const [a, b] = [run.path[k - 1], run.path[k]];
    if ((a !== undefined && a !== i) || (b !== undefined && b !== j)) return 'shut';
    return a !== undefined && b !== undefined ? 'taken' : 'ahead';
  };
  const el = svg('0 0 100 100', from.flatMap((y, i) => to.map((z, j) => `<path class="${state(i, j)}" d="M0 ${y}L100 ${z}"/>`)).join(''), 'roads');
  el.setAttribute('preserveAspectRatio', 'none');
  return el;
}

export interface Way {
  readonly el: HTMLElement;
  /** Show which of the coasts that may be chosen is marked. */
  mark(i: number | null): void;
}

/** The whole way, with every road on it. `choose` is asked for a coast that is open; without it none can be pressed. */
export function way(run: Readonly<Run>, choose: ((i: number) => void) | null): Way {
  const pressed: ((v: string) => void)[] = [];
  const { rules } = run.session;
  const el = h('ol', { class: 'seaway' }, ...callsOf(run).map((calls, k) =>
    h('li', { 'aria-label': `Coast ${k + 1}` }, ...(k > 0 ? [roads(run, k)] : []), ...calls.map((call, i) => {
      if (call.state !== 'open') return card(call, k + 1, rules);
      if (!choose) return card({ ...call, state: 'ahead' }, k + 1, rules);
      const b = button('sheet', () => choose(i), legSketch(call.leg), h('span', { class: 'no' }, String(k + 1)), words(call, rules));
      b.dataset['state'] = 'open';
      pressed[i] = attr(b, 'aria-pressed');
      return b;
    }))));
  return { el, mark: differ<number | null>((i) => pressed.forEach((set, k) => set(String(k === i)))) };
}

/** The coast marked, of those that may come next. */
export const marked = (run: Readonly<Run>, fork: number | null | undefined): string | null => {
  const leg = typeof fork === 'number' ? aheadOf(run)[fork] : undefined;
  return leg ? planOf(leg).chart.name : null;
};
/** The coast the run is bound for once it has called where it is. */
export const boundFor = (run: Readonly<Run>): string => planOf(legOf(run, run.leg + 1)).chart.name;
