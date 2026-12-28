// The way of a run: every coast it may call at, leg by leg, and the stops between them. Shown before
// setting out, wherever the way forks, while a run waits, and, coast by coast, when it is over.
import { aheadOf, legOf, waysOf, type Run } from '../game/run';
import type { Rules } from '../game/rules';
import { chartFor, planOf, type Leg } from '../game/maps/run';
import { STOPS } from '../game/stops';
import { attr, button, differ, h, svg } from './dom';
import { icon, lantern, sketchSea } from './dress';
import { sketch } from './sketch';
import { hasDerelict, nightsText, plural, tradeText } from './words';

/** `open`: may be chosen now. `passed`: another was. `unseen`: the run ended before it. */
type State = 'open' | 'ahead' | 'here' | 'kept' | 'lost' | 'passed' | 'unseen';
/** `line`: how it went, for a coast that no longer lies ahead. */
export interface Call { readonly leg: Leg; readonly state: State; readonly line?: string; readonly lanterns?: number }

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
    return { leg, state: k === open ? 'open' : 'ahead' };
  }));
}

export const legSketch = (leg: Leg): SVGSVGElement => sketch(chartFor(leg));

/** The ship that was let go, on the coast where she sails again. */
const derelict = (nights: Leg['nights']): HTMLElement[] => {
  const night = nights.findIndex(hasDerelict) + 1;
  return night > 0 ? [h('span', { class: 'by' }, icon('derelict'), `A derelict on night ${night}`)] : [];
};

/** Its nights, each a window on the dark: the weather in it, and which way the tide runs. */
const waters = ({ nights }: Leg, rules: Rules): HTMLElement => h('span', { class: 'waters', role: 'img', 'aria-label': nightsText(nights, rules) }, ...nights.map((n) => {
  const tide = icon('tide', 'icon tide');
  tide.style.transform = `rotate(${n.currentDir}rad)`;
  return h('span', { 'data-plate': 'night', 'data-weather': n.weather }, icon(n.weather), tide);
}));

const trade = (leg: Leg, rules: Rules): HTMLElement => {
  const [ships, oil] = tradeText(leg, rules);
  return h('span', { class: 'trade' }, h('span', {}, icon('sloop'), ships), h('span', {}, icon('oil'), oil));
};

/** The stop on the way there hangs over the coast like a signboard, since it is come to first. */
const sign = ({ stop }: Leg): HTMLElement[] => (stop ? [h('span', { class: 'sign' }, icon(stop),
  h('span', {}, h('b', {}, STOPS[stop].name), h('small', {}, STOPS[stop].offers)))] : []);

function words({ leg, state, line, lanterns }: Call, rules: Rules): HTMLElement {
  const ahead = state === 'open' || state === 'ahead';
  return h('span', { class: 'legend-block' }, h('span', { class: 'words' },
    h('strong', {}, planOf(leg).chart.name), line === undefined ? trade(leg, rules) : h('span', {}, line),
    ...(lanterns === undefined ? [] : [h('span', { class: 'lanterns', role: 'img', 'aria-label': `${plural(lanterns, 'lantern')} lit` }, ...Array.from({ length: lanterns }, lantern))]),
    ...(ahead ? [waters(leg, rules), ...derelict(leg.nights)] : [])));
}

const face = (call: Call, no: number, rules: Rules): HTMLElement[] => [
  ...(call.state === 'open' || call.state === 'ahead' ? sign(call.leg) : []),
  h('span', { class: 'view' }, legSketch(call.leg), h('span', { class: 'no' }, String(no))), words(call, rules)];

const card = (call: Call, no: number, rules: Rules): HTMLElement =>
  h('div', { class: 'sheet', 'data-state': call.state, ...(call.state === 'here' ? { 'aria-current': 'step' } : {}) },
    ...face(call, no, rules));

/** The coasts a run has called at, one after another. */
export function voyage(run: Readonly<Run>): HTMLElement {
  const calls = callsOf(run);
  const { rules } = run.session;
  return h('ol', { class: 'sheets route' }, ...run.path.map((i, k) => h('li', {}, card(calls[k]![i]!, k + 1, rules))));
}

/** Roads from every coast of one leg to every coast of the next, on a square 100 across. The first leave from harbour. */
const heights = (n: number): number[] => Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 100);
function roads(run: Readonly<Run>, k: number): SVGSVGElement {
  const from = heights(run.ways[k - 1]?.length ?? 1);
  const to = heights(run.ways[k]!.length);
  // A road behind is one that was taken; the rest of them are only still open where nothing is settled yet.
  const state = (i: number, j: number): string => {
    const [a, b] = [k === 0 ? 0 : run.path[k - 1], run.path[k]];
    if ((a !== undefined && a !== i) || (b !== undefined && b !== j)) return 'shut';
    return a !== undefined && b !== undefined ? 'taken' : 'ahead';
  };
  const el = svg('0 0 100 100', from.flatMap((y, i) => to.map((z, j) => `<path class="${state(i, j)}" data-to="${j}" d="M0 ${y}C55 ${y} 45 ${z} 100 ${z}"/>`)).join(''), 'roads');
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
  const next = run.path.length;
  const port = (): HTMLElement => h('span', { class: 'boat port', 'aria-hidden': 'true' }, icon('allHome'));
  /** Where the boat lies: off the coast it called at last. */
  const boat = (): HTMLElement => {
    const el = h('span', { class: 'boat', 'aria-hidden': 'true' }, icon('sloop'));
    el.style.top = `${heights(run.ways[next - 1]?.length ?? 1)[run.path[next - 1] ?? 0]}%`;
    return el;
  };
  const list = h('ol', {}, ...callsOf(run).map((calls, k) =>
    h('li', { 'aria-label': `Coast ${k + 1}` }, roads(run, k), ...(k === next ? [boat()] : k === 0 ? [port()] : []), ...calls.map((call, i) => {
      if (call.state !== 'open') return card(call, k + 1, rules);
      if (!choose) return card({ ...call, state: 'ahead' }, k + 1, rules);
      const b = button('sheet', () => choose(i), ...face(call, k + 1, rules));
      b.dataset['state'] = 'open';
      pressed[i] = attr(b, 'aria-pressed');
      return b;
    }))));
  const sea = svg('0 0 1600 1000', `<g class="sea">${sketchSea()}</g>`, 'water');
  sea.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const open = choose ? [...list.children[next]?.querySelectorAll<SVGPathElement>('.roads .ahead') ?? []] : [];
  return {
    el: h('div', { class: 'seaway' }, sea, list),
    mark: differ<number | null>((i) => {
      pressed.forEach((set, k) => set(String(k === i)));
      for (const road of open) road.classList.toggle('marked', road.dataset['to'] === String(i));
    }),
  };
}

/** The coast marked, of those that may come next. */
export const marked = (run: Readonly<Run>, fork: number | null | undefined): string | null => {
  const leg = typeof fork === 'number' ? aheadOf(run)[fork] : undefined;
  return leg ? planOf(leg).chart.name : null;
};
/** The coast the run is bound for once it has called where it is. */
export const boundFor = (run: Readonly<Run>): string => planOf(legOf(run, run.leg + 1)).chart.name;
