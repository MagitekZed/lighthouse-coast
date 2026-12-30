// The way of a run: every coast it may call at, leg by leg, and the roads between them. Shown before
// setting out, wherever the way parts, while a run waits, and when it is over. What may be told of a
// place is asked of `isSeen` and nowhere else, and of one still hidden nothing but its water ever gets this far.
import { aheadOf, giftsOf, isSeen, lastOf, isWithinReach, legOf, waysOf, type Ahead, type Run } from '../game/run';
import { withGift } from '../game/gifts';
import { RULES, type Rules } from '../game/rules';
import { chartFor, planOf, type Leg, type Place } from '../game/maps/run';
import { STOPS, type StopId } from '../game/stops';
import { LASTS, TWISTS } from '../game/twists';
import type { LastId, Vec2, WaterId } from '../game/types';
import { attr, button, h, svg } from './dom';
import { icon, lantern, sketchSea, type IconName } from './dress';
import { sketch } from './sketch';
import { LAST_ICON, lastText } from './tonight';
import { extraText, hasDerelict, nightsText, plural, tradeText, WATER_NAME, waterText } from './words';

/**
 * `open`: may be chosen now. `next`: chosen, and still to be reached. `passed`: could have been chosen, and was not.
 * `known`: marked by the Old Pilot, or shown once the run is over. `hidden`: only its water is known.
 */
type Shown = 'open' | 'next' | 'here' | 'kept' | 'lost' | 'passed' | 'known';
/** `reach`: can still be sailed to, or has been. `line`: how it went, for a coast that no longer lies ahead. */
export type Spot =
  | { readonly state: 'hidden'; readonly water: WaterId; readonly reach: boolean }
  | { readonly state: Shown; readonly leg: Place; readonly water: WaterId; readonly reach: boolean; readonly line?: string; readonly lanterns?: number };
type Seen = Exclude<Spot, { state: 'hidden' }>;

export function spotsOf(run: Readonly<Run>): Spot[][] {
  const { path, stage } = run;
  return waysOf(run).map((places, k) => places.map((leg, i): Spot => {
    const { water } = leg;
    const reach = isWithinReach(run, k, i);
    if (!isSeen(run, k, i)) return { state: 'hidden', water, reach };
    const at = { leg, water, reach };
    const offered = k <= path.length && (k === 0 || run.ways[k - 1]![path[k - 1]!]!.roads.some((x) => x.to === i));
    if (k >= path.length) return { ...at, state: offered && aheadOf(run).length > 0 ? 'open' : 'known' };
    if (path[k] !== i) return offered ? { ...at, state: 'passed', line: 'Not taken' } : { ...at, state: 'known' };
    const a = run.accounts[k];
    if (a && !(stage === 'over' && run.session.phase === 'lost' && k === run.leg)) {
      return { ...at, state: 'kept', line: `${plural(a.home, 'ship')} home`, lanterns: a.lanterns };
    }
    if (a) return { ...at, state: 'lost', line: `Lost on night ${run.session.nightIndex + 1}` };
    return k > run.leg ? { ...at, state: 'next' } : { ...at, state: 'here', line: `Night ${run.session.nightIndex + 1} of ${leg.nights.length}` };
  }));
}

/** Is nothing on the map hidden any more? */
export const allSeen = (run: Readonly<Run>): boolean => run.ways.every((places, k) => places.every((_, i) => isSeen(run, k, i)));

/** `taken`: sailed. `open`: may be chosen now. `shut`: leads from or to somewhere that cannot be reached any more. */
export interface Course {
  /** The leg it sets out from. */
  readonly leg: number;
  readonly from: number;
  readonly to: number;
  /** Which of the roads from there it is. */
  readonly nth: number;
  readonly state: 'taken' | 'open' | 'beyond' | 'shut';
  /** Where it calls; null while that is still to be found out. */
  readonly stop: StopId | null;
}
export function coursesOf(run: Readonly<Run>): Course[] {
  const { ways, path, calls, stage } = run;
  const all = allSeen(run);
  return ways.flatMap((places, leg) => places.flatMap((p, from) => p.roads.map(({ to, stop }, nth): Course => {
    const here = path[leg] === from;
    const last = leg === path.length - 1;
    const state = here && !last && path[leg + 1] === to && calls[leg] === stop ? 'taken'
      : here && last && stage === 'leaving' ? 'open'
      : leg + 1 < path.length || !isWithinReach(run, leg, from) || !isWithinReach(run, leg + 1, to) ? 'shut' : 'beyond';
    return { leg, from, to, nth, state, stop: all || (here && isSeen(run, leg + 1, to)) ? stop : null };
  })));
}

/** Every place, and every road between two of them, that may still be come to by this way on. */
function beyond(run: Readonly<Run>, { leg, to }: Ahead): (at: number, place: number) => boolean {
  const legs: number[][] = [[to]];
  for (let k = leg.leg; k < run.ways.length - 1; k++) legs.push(legs.at(-1)!.flatMap((i) => run.ways[k]![i]!.roads.map((x) => x.to)));
  return (at, place) => legs[at - leg.leg]?.includes(place) ?? false;
}

export const legSketch = (leg: Leg): SVGSVGElement => sketch(chartFor(leg));
const nameOf = (leg: Leg): string => planOf(leg).chart.name;

/** The counter that stands for a kind of water, on the map and wherever else that is told. */
export const counter = (water: WaterId): HTMLElement => h('span', { class: 'counter', 'data-water': water }, icon(water));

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

/** Along the foot of a coast's card, what it brings besides its water: the rule it changes, or the night it ends with. */
function footOf({ twist, nights, ...leg }: Leg): HTMLElement[] {
  const { last } = nights.at(-1)!;
  const foot = (mark: IconName, name: string, text: string): HTMLElement => h('span', { class: 'twist' }, icon(mark), h('span', {}, h('b', {}, `${name}.`), ` ${text}`));
  return [
    ...(twist ? [foot(twist, TWISTS[twist].name, TWISTS[twist].text)] : []),
    ...(last ? [foot(LAST_ICON[last], `${LASTS[last].name}, on night ${nights.length}`, lastText({ nights, lanes: chartFor(leg).lanes }))] : []),
  ];
}
/** The night that ends the watch, told of the last coast from the first minute on. It says nothing of which coast that is. */
const ending = (last: LastId): HTMLElement => h('div', { class: 'ending' }, icon(LAST_ICON[last]), h('span', {}, h('span', { class: 'sr' }, 'The watch ends with '), h('b', {}, LASTS[last].name)));

const trade = (leg: Leg, rules: Rules): HTMLElement => {
  const [ships, oil] = tradeText(leg, rules);
  return h('span', { class: 'trade' }, h('span', {}, icon('sloop'), ships), h('span', {}, icon('oil'), oil));
};

/** The stop on the way there hangs over the coast like a signboard, since it is come to first. */
const sign = (stop: StopId): HTMLElement => h('span', { class: 'sign' }, icon(stop),
  h('span', {}, h('b', {}, STOPS[stop].name), h('small', {}, STOPS[stop].offers)));

/** Where a coast leads on to: only the water there, unless more than that is known. */
function leads(leg: Place, spots: readonly (readonly Spot[])[], known: boolean): HTMLElement[] {
  const next = spots[leg.leg + 1];
  if (!next) return [];
  const ends = [...new Set(leg.roads.map((x) => x.to))].map((to, i, all) => {
    const spot = next[to]!;
    const by = known ? `, by way of ${leg.roads.filter((x) => x.to === to).map((x) => STOPS[x.stop].name).join(' or ')}` : '';
    return h('span', { class: 'end' }, icon(spot.water), spot.state === 'hidden' ? WATER_NAME[spot.water].toLowerCase().replace(i === 0 && all.length > 1 ? ' water' : '', '') : nameOf(spot.leg) + by);
  });
  return [h('span', { class: 'leads' }, h('span', {}, 'Leads on to'), ...ends.flatMap((x, i) => (i === 0 ? [x] : [h('span', {}, 'or'), x])))];
}

/** All there is to say of a coast that can be sailed to next. */
const face = (leg: Place, rules: Rules, ...more: HTMLElement[]): HTMLElement[] => {
  const pays = extraText(leg, rules);
  return [
    h('span', { class: 'view' }, legSketch(leg), counter(leg.water)),
    h('span', { class: 'words' }, h('strong', {}, nameOf(leg)),
      h('span', { class: 'kind' }, h('b', {}, WATER_NAME[leg.water]), ...(pays ? [h('span', {}, h('span', { class: 'sr' }, ', '), pays)] : [])),
      trade(leg, rules), waters(leg, rules), ...derelict(leg.nights), ...more),
    ...footOf(leg),
  ];
};
/** What is kept of a coast on the map once it is behind, or was passed by, or is only heard of. */
function keepsake({ leg, state, line, lanterns }: Seen, calls: readonly StopId[]): HTMLElement[] {
  return [
    h('span', { class: 'view' }, legSketch(leg), ...(state === 'known' ? [counter(leg.water)] : [])),
    h('span', { class: 'words' }, h('strong', {}, nameOf(leg)),
      ...(line === undefined ? [h('span', { class: 'sr' }, `${WATER_NAME[leg.water]}.`)] : [h('span', { class: 'line' }, line)]),
      ...(lanterns === undefined ? [] : [h('span', { class: 'lanterns', role: 'img', 'aria-label': `${plural(lanterns, 'lantern')} lit` }, ...Array.from({ length: lanterns }, lantern))]),
      ...(leg.twist ? [h('span', { class: 'calls' }, icon(leg.twist), TWISTS[leg.twist].name)] : []),
      ...calls.map((stop) => h('span', { class: 'calls' }, icon(stop), STOPS[stop].name))),
  ];
}

/** What each mark on the map means. `calls`: some stop on it is still to be found out. `last`: how the watch ends, unless a card on the map says so. */
const legend = (rules: Rules, calls: boolean, last: LastId | null): HTMLElement => h('ul', { class: 'key', 'aria-label': 'What the marks mean' },
  ...(['fair', 'rough', 'uncharted'] as const).map((w) => h('li', {}, counter(w), h('span', {}, h('b', {}, WATER_NAME[w]), h('span', {}, waterText(w, rules))))),
  ...(!calls ? [] : [h('li', {}, h('span', { class: 'halt' }, icon('call')), h('span', {}, h('b', {}, 'A stop on the way'), h('span', {}, 'You learn which when the road is yours to choose')))]),
  ...(!last ? [] : [h('li', { class: 'end-key' }, icon(LAST_ICON[last]), h('span', {}, h('b', {}, `${LASTS[last].name}, on the last night of the watch`), h('span', {}, LASTS[last].text)))]));

export interface Way {
  readonly el: HTMLElement;
  /** Show which of the ways on is marked, and where it leads. */
  mark(i: number | null): void;
}

/** Whatever can be told apart when a way on is marked. */
interface Piece { readonly el: Element; readonly led: (reaches: (leg: number, place: number) => boolean) => boolean }

/** The whole way, with every road on it. `choose` is asked for a way on that is open; without it none can be pressed. */
export function way(run: Readonly<Run>, choose: ((i: number) => void) | null): Way {
  // What a stop has done to the coast in play goes no further than that; the gifts go all the way.
  const rules = giftsOf(run).reduce(withGift, RULES);
  const spots = spotsOf(run);
  const courses = coursesOf(run);
  const ahead = aheadOf(run);
  const known = allSeen(run);
  const pieces: Piece[] = [];
  const pressed = new Map<number, (v: string) => void>();
  /** Where the road of each way on comes in, if that is not simply the coast. */
  const doors = new Map<number, HTMLElement>();
  let marked: number | null = null;

  const show = (i: number | null): void => {
    const reaches = i === null ? null : beyond(run, ahead[i]!);
    el.dataset['leading'] = String(reaches !== null);
    for (const p of pieces) p.el.classList.toggle('led', reaches !== null && p.led(reaches));
    openRoads.forEach((all, k) => all.forEach((x) => x.classList.toggle('marked', k === i)));
  };
  /** A way on: pressed to mark it. To point at it is enough to see where it leads. */
  const option = (i: number, cls: string, ...inside: HTMLElement[]): HTMLElement => {
    if (!choose) return h('div', { class: cls }, ...inside);
    const b = button(cls, () => choose(i), h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), ...inside);
    b.setAttribute('aria-keyshortcuts', String(i + 1));
    pressed.set(i, attr(b, 'aria-pressed'));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); });
    b.addEventListener('pointerleave', () => show(marked));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) show(i); });
    b.addEventListener('blur', () => show(marked));
    return b;
  };

  const placed = spots.map((places, k) => places.map((spot, to): HTMLElement => {
    const led: Piece['led'] = (reaches) => reaches(k, to);
    if (spot.state === 'hidden') {
      const el = h('div', { class: 'token', role: 'img', 'aria-label': `Coast ${k + 1}: ${WATER_NAME[spot.water].toLowerCase()}, not yet known` }, counter(spot.water));
      if (!spot.reach) el.classList.add('far');
      pieces.push({ el, led });
      return el;
    }
    const { leg, state } = spot;
    let el: HTMLElement;
    if (state === 'open') {
      const ways = ahead.flatMap((a, i) => (a.to === to ? [i] : []));
      const about = leads(leg, spots, known);
      if (ways.length === 1) {
        const { stop } = ahead[ways[0]!]!;
        el = option(ways[0]!, 'sheet near', ...(stop ? [sign(stop)] : []), ...face(leg, rules, ...about));
      } else {
        // One coast, and more than one road to it: then it is the road that is chosen.
        const roads = ways.map((i) => {
          const door = option(i, 'door', h('span', { class: 'sr' }, `${nameOf(leg)}, by way of `), sign(ahead[i]!.stop!));
          doors.set(i, door);
          return door;
        });
        el = h('div', { class: 'sheet near', 'data-doors': String(ways.length) },
          h('span', { class: 'doors', role: 'group', 'aria-label': `Ways to ${nameOf(leg)}` }, h('span', { class: 'ask' }, 'Two ways to one coast'), ...roads), ...face(leg, rules));
      }
    } else if (state === 'next') {
      const stop = run.calls[k - 1];
      el = h('div', { class: 'sheet near' }, ...(stop ? [sign(stop)] : []), ...face(leg, rules, ...leads(leg, spots, known)));
    } else {
      el = h('div', { class: 'sheet small', ...(state === 'here' ? { 'aria-current': 'step' } : {}) },
        ...keepsake(spot, state === 'known' && spot.reach && run.stage !== 'over' ? [...new Set(leg.roads.map((x) => x.stop))] : []));
      if (!spot.reach) el.classList.add('far');
    }
    el.dataset['state'] = state;
    if (state === 'known') pieces.push({ el, led });
    return el;
  }));

  const port = h('span', { class: 'port', 'aria-hidden': 'true' }, icon('allHome'));
  const boat = h('span', { class: 'boat', 'aria-hidden': 'true' }, icon('sloop'));
  const big = new Set<string>(['open', 'next']);
  const last = lastOf(run);
  const list = h('ol', {}, ...placed.map((places, k) => h('li', {
    'aria-label': `Coast ${k + 1}`, 'data-leg': spots[k]!.some((x) => big.has(x.state)) ? 'open' : k < run.path.length || known ? 'seen' : 'hidden',
  }, h('span', { class: 'leg-no', 'aria-hidden': 'true' }, k === spots.length - 1 ? 'Last coast' : `Coast ${k + 1}`), h('div', { class: 'abreast' }, ...places,
    ...(k === spots.length - 1 && !spots[k]!.some((x) => big.has(x.state)) ? [ending(last)] : [])))));

  // The roads are drawn between wherever the places come to lie.
  const roads = svg('0 0 1 1', '', 'roads');
  const openRoads = ahead.map((): Element[] => []);
  const lines = [
    ...(run.path.length === 0 ? spots[0]!.map((_, to) => ({ leg: -1, from: 0, to, nth: 0, state: 'open' as const, stop: null })) : []),
    ...courses,
  ].map((course) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', course.state);
    roads.append(line);
    // From harbour there is nowhere to call, and where nobody can come any more it matters only once all is told.
    const halt = course.leg < 0 || (course.state === 'shut' && !known) ? null : h('span', { class: `halt ${course.state}`, 'aria-hidden': 'true' }, icon(course.stop ?? 'call'));
    const i = course.state === 'open' ? ahead.findIndex((a) => a.to === course.to && a.stop === course.stop) : -1;
    if (i >= 0) openRoads[i]!.push(line, ...(halt ? [halt] : []));
    else for (const el of [line, ...(halt ? [halt] : [])]) pieces.push({ el, led: (reaches) => course.state === 'beyond' && reaches(course.leg, course.from) });
    return { course, line, halt, end: (i >= 0 && doors.get(i)) || placed[course.leg + 1]![course.to]! };
  });

  const sea = svg('0 0 1600 1000', `<g class="sea">${sketchSea()}</g>`, 'water');
  sea.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const strip = createStrip(run, spots, courses, pieces, openRoads);
  // A chart by day, whatever the hour of the page it lies on.
  const el = h('div', { class: 'seaway', 'data-plate': 'day', 'data-known': String(known), 'data-stage': run.stage },
    sea, roads, port, ...lines.flatMap((x) => (x.halt ? [x.halt] : [])), list, boat, strip, legend(rules, courses.some((c) => c.stop === null && c.state !== 'shut'), spots.at(-1)!.some((x) => big.has(x.state)) ? null : last));

  const boxOf = (x: HTMLElement): { l: number; r: number; top: number; y: number } => {
    let [l, top] = [0, 0];
    for (let at: Element | null = x; at instanceof HTMLElement && at !== el; at = at.offsetParent) [l, top] = [l + at.offsetLeft, top + at.offsetTop];
    return { l, r: l + x.offsetWidth, top, y: top + x.offsetHeight / 2 };
  };
  const twin = twinsOf(courses);
  const plot = (): void => {
    if (roads.clientWidth === 0) return;
    roads.setAttribute('viewBox', `0 0 ${el.clientWidth} ${el.clientHeight}`);
    const put = apart();
    for (const { course, line, halt, end } of lines) {
      const { leg, from } = course;
      const a = boxOf(leg < 0 ? port : placed[leg]![from]!);
      const b = boxOf(end);
      const bend = (b.l - a.r) / 2;
      // Two roads between the same two places part on the way.
      const by = twin(course) * 26;
      line.setAttribute('d', `M${a.r} ${a.y}C${a.r + bend} ${a.y + by} ${b.l - bend} ${b.y + by} ${b.l} ${b.y}`);
      if (!halt) continue;
      const at = put((t) => along(t, a.r, a.y, b.l, b.y, by));
      halt.style.left = `${at.x}px`;
      halt.style.top = `${at.y}px`;
    }
    const last = run.path.length - (run.stage === 'stop' ? 2 : 1);
    const lies = boxOf(last < 0 ? port : placed[last]![run.path[last]!]!);
    boat.style.left = `${last < 0 ? lies.r + 26 : lies.r}px`;
    boat.style.top = `${last < 0 ? lies.y : lies.top}px`;
  };
  const seen = new ResizeObserver(plot);
  for (const x of [el, ...placed.flat()]) seen.observe(x);

  return {
    el,
    mark(i) {
      if (i === marked && el.dataset['leading']) return;
      marked = i;
      pressed.forEach((set, k) => set(String(k === i)));
      show(i);
    },
  };
}

/** A point on the road between two places, `t` from 0 to 1. */
const along = (t: number, x: number, y: number, x2: number, y2: number, by: number): Vec2 =>
  ({ x: x + (x2 - x) * (1.5 * t * (1 - t) + t ** 3), y: y + (y2 - y) * (3 * t ** 2 - 2 * t ** 3) + by * 3 * t * (1 - t) });
/** Which way a road bows to keep clear of another between the same two places: up, down, or not at all. */
function twinsOf(courses: readonly Course[]): (c: Course) => number {
  return (c) => (courses.some((d) => d.nth !== c.nth && d.leg === c.leg && d.from === c.from && d.to === c.to) ? c.nth * 2 - 1 : 0);
}
/** Finds each mark on a road the spot furthest from those already there: roads cross, and their marks must not. */
function apart(): (on: (t: number) => Vec2) => Vec2 {
  const there: Vec2[] = [];
  return (on) => {
    const room = (p: Vec2): number => Math.min(40, ...there.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
    const best = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74].map(on).reduce((a, b) => (room(b) > room(a) + 1 ? b : a));
    there.push(best);
    return best;
  };
}

/** The same way in small, for a window with no room for the map: a counter for each place, whatever is known of it. The cards say the rest. */
function createStrip(run: Readonly<Run>, spots: readonly (readonly Spot[])[], courses: readonly Course[], pieces: Piece[], openRoads: readonly Element[][]): HTMLElement {
  const x = (k: number): number => ((k + 0.5) / spots.length) * 100;
  const y = (k: number, i: number): number => ((i + 0.5) / spots[k]!.length) * 100;
  const ahead = aheadOf(run);
  const roads = svg('0 0 100 100', '', 'strip-roads');
  roads.setAttribute('preserveAspectRatio', 'none');
  const put = (el: HTMLElement, left: number, top: number): HTMLElement => {
    el.style.left = `${left}%`;
    el.style.top = `${top}%`;
    return el;
  };
  // Near enough what a phone makes of it.
  const [WIDE, HIGH] = [350, 164];
  const place = apart();
  const twin = twinsOf(courses);
  const halts = courses.flatMap((c) => {
    const [a, b] = [y(c.leg, c.from), y(c.leg + 1, c.to)];
    const by = twin(c) * 9;
    const [l, r] = [x(c.leg), x(c.leg + 1)];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', c.state);
    line.setAttribute('d', `M${l} ${a}C${(l + r) / 2} ${a + by} ${(l + r) / 2} ${b + by} ${r} ${b}`);
    roads.append(line);
    const at = place((t) => { const p = along(t, l, a, r, b, by); return { x: (p.x * WIDE) / 100, y: (p.y * HIGH) / 100 }; });
    const halt = put(h('span', { class: `halt ${c.state}` }, icon(c.stop ?? 'call')), (at.x / WIDE) * 100, (at.y / HIGH) * 100);
    const i = c.state === 'open' ? ahead.findIndex((d) => d.to === c.to && d.stop === c.stop) : -1;
    if (i >= 0) openRoads[i]!.push(line, halt);
    else for (const el of [line, halt]) pieces.push({ el, led: (reaches) => c.state === 'beyond' && reaches(c.leg, c.from) });
    return c.state === 'shut' ? [] : [halt];
  });
  const pins = spots.flatMap((places, k) => places.map((spot, i) => {
    const el = put(counter(spot.water), x(k), y(k, i));
    el.dataset['state'] = spot.state;
    if (!spot.reach) el.classList.add('far');
    pieces.push({ el, led: (reaches) => reaches(k, i) });
    return el;
  }));
  // Under the last of them, how the watch ends.
  const last = put(ending(lastOf(run)), x(spots.length - 1), 50);
  return h('div', { class: 'strip', 'aria-hidden': 'true' }, roads, ...halts, ...pins, last);
}

/** The way on that is marked, of those there are: the coast, and where it calls first if there is another road to the same one. */
export function marked(run: Readonly<Run>, fork: number | null | undefined): string | null {
  const ahead = aheadOf(run);
  const to = typeof fork === 'number' ? ahead[fork] : undefined;
  if (!to) return null;
  const twin = ahead.some((a) => a !== to && a.to === to.to);
  return nameOf(to.leg) + (twin ? ` by way of ${STOPS[to.stop!].name}` : '');
}
/** The coast the run is bound for once it has called where it is. */
export const boundFor = (run: Readonly<Run>): string => nameOf(legOf(run, run.leg + 1));
/** The one coast that every way on leads to; null where they part. */
export function onlyAhead(run: Readonly<Run>): string | null {
  const ahead = aheadOf(run);
  return ahead.length > 0 && ahead.every((a) => a.to === ahead[0]!.to) ? nameOf(ahead[0]!.leg) : null;
}
