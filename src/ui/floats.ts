// Notes that belong to a place on the chart: the selected building, the ghost's price
// and the margin hints. All of them stay between the top and bottom furniture.
import type { Actions, Box, Ghost, ScreenPoint, View } from '../app/view';
import { AIM_STOPS, handleReach, partIndex, runInPlay, shownPart } from '../app/view';
import { lastLeg, sentBy } from '../game/run';
import type { Building, Cell, HintDef, HintWhen, LensKind, Vec2 } from '../game/types';
import type { LaneForecast, Mark } from '../game/forecast';
import type { Night } from '../game/night';
import type { Session } from '../game/session';
import { canFeed, canLight, canUse, lensPrice, refundFor, withOneMore } from '../game/session';
import { partnersOf } from '../game/light';
import { burnOf, feeders, fieldYield } from '../game/build';
import { elsewhere, liesAt } from '../game/flat';
import { FLAT, TAU, WORLD_H } from '../game/tuning';
import { cellCentre, cellsOf } from '../game/world';
import { attr, button, differ, h, heldButton, show, svg, text, type Part } from './dom';
import { icon } from './dress';
import type { Hud } from './hud';
import { builtToday, noteOf, READING, type Note } from './notes';
import { failText, smokeText, wouldFailText } from './tonight';
import { BUILD_NAME, buoyText, compass, feedText, fieldText, flatBrief, flatText, lampText, LENS_NAME, LENS_TEXT, mirrorText, pairText, quoteText, rehearsalText, shareText, sparesText, unlitText } from './words';

type ToScreen = (p: Vec2) => ScreenPoint;
interface Boxed extends Part { box(): Box | null }
const MARGIN = 14;
/** By how much of that margin a card may move up against the chart on a phone; three times as far where it has more to say, of flat water. */
const LIFT = 10;
/** A press of the card's arrows turns a light by one stop, or it could step over the only aim that is any good. Held, they go on turning. */
const NUDGE = TAU / AIM_STOPS;
/** A note beside a card is folded to the room there is, if that is between these: css pixels. No theme's notes are wider. */
const NOTE = { narrowest: 180, widest: 310 };

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const around = (p: Vec2, r: number): Box => ({ x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 });
const near = (a: Vec2, b: Vec2, d: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) < d;

/** Where the ring that aims a light stands on screen. */
function handleOf(b: Vec2 & { readonly facing: number }, toScreen: ToScreen): ScreenPoint {
  const r = handleReach(toScreen(b).scale);
  return toScreen({ x: b.x + Math.cos(b.facing) * r, y: b.y + Math.sin(b.facing) * r });
}
/** The middle of the cell a building stands in, on screen: a tower's is some way below its light. */
const footOf = (b: { readonly cell: Cell }, toScreen: ToScreen): ScreenPoint => toScreen(cellCentre(b.cell));
/** What the chart is showing: tonight, or tonight with the ghost built, or only a part of it. */
function charted(s: Readonly<Session>, view: Readonly<View>): readonly LaneForecast[] {
  const f = view.ghost?.forecast ?? s.forecast;
  return (shownPart(f, view) ?? f).lanes;
}
/** The danger marks on it. */
const dangers = (s: Readonly<Session>, view: Readonly<View>): Mark[] => (s.phase === 'day' ? charted(s, view).flatMap((l) => l.marks) : []);

/** Flat water as the chart shows it, on screen: where it is, and by day where it would lie by what may be done with this lamp. None on most coasts. */
function flatWater(s: Readonly<Session>, b: Building | undefined, toScreen: ToScreen): Box[] {
  const { flat } = s.rules;
  if (flat === 'none') return [];
  const at = s.phase !== 'day' ? [s.night?.flat] : [liesAt(s.world, s.buildings, flat), b && elsewhere(s.world, s.buildings, b, flat)?.at];
  return at.flatMap((p) => {
    if (!p) return [];
    const { x, y, scale } = toScreen(p);
    return [around({ x, y }, FLAT.radius * scale)];
  });
}

interface Layout {
  /** The open water between the two bars. */
  free: Box;
  /** Where each piece of furniture stands. */
  panels: { el: HTMLElement | SVGElement; box: Box }[];
  /** The button that ties a lamp, while there is one to tie. */
  rope: Box | null;
  /** A phone held upright. */
  phone: boolean;
}

/** Measured only when something changes size, never per frame. */
function measureLayout(root: HTMLElement, hud: Hud): () => Layout {
  const now: Layout = { free: { x: 0, y: 0, w: 0, h: 0 }, panels: [], rope: null, phone: false };
  const panels = [...hud.furniture, hud.tray];
  const measure = (): void => {
    const top = hud.top.offsetHeight + MARGIN;
    now.free = { x: MARGIN, y: top, w: root.clientWidth - MARGIN * 2, h: root.clientHeight - top - hud.bottom.offsetHeight - MARGIN };
    now.phone = root.clientWidth <= 760 && root.clientHeight > root.clientWidth;
    const o = root.getBoundingClientRect();
    const boxOf = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
    };
    now.panels = panels.map((el) => ({ el, box: boxOf(el) }));
    const rope = boxOf(hud.rope);
    now.rope = rope.w > 0 ? rope : null;
  };
  const seen = new ResizeObserver(measure);
  for (const el of [root, hud.top, hud.bottom, hud.rope, ...panels]) seen.observe(el);
  return () => {
    if (now.free.w === 0) measure();
    return now;
  };
}

/** On an upright window, the clear sheet between the chart and the panels along the foot: what is said there hides nothing. */
function seaBelow(toScreen: ToScreen, { free, rope }: Layout): Box | null {
  if (window.innerHeight <= window.innerWidth) return null;
  const y = toScreen({ x: 0, y: WORLD_H }).y + MARGIN;
  return { ...free, y, h: Math.min(free.y + free.h, rope ? rope.y - 6 : Infinity) - y };
}

/** Css pixels of `b` that `a` hides. */
const hidden = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** First spot that fits; if none does, the first pushed back inside. */
function fit(spots: readonly Vec2[], w: number, hgt: number, area: Box, avoid: Box | null): number {
  const ok = (p: Vec2): boolean =>
    p.x >= area.x && p.y >= area.y && p.x + w <= area.x + area.w && p.y + hgt <= area.y + area.h
    && !(avoid && overlaps({ ...p, w, h: hgt }, avoid));
  return Math.max(0, spots.findIndex(ok));
}
const pushed = (p: Vec2, w: number, hgt: number, a: Box): Vec2 => ({
  x: Math.round(Math.max(a.x, Math.min(a.x + a.w - w, p.x))),
  y: Math.round(Math.max(a.y, Math.min(a.y + a.h - hgt, p.y))),
});
const mover = (el: HTMLElement): ((p: Vec2) => void) => {
  const set = differ<string>((v) => { el.style.transform = v; });
  return (p) => set(`translate(${p.x}px,${p.y}px)`);
};

/** The one thing to know of a lamp tonight, in a line, for a card with no room for all of it. `fails`: what `failText` says of it. */
export function briefText({ rules, buildings }: Pick<Session, 'rules' | 'buildings'>, b: Building, fails: string | null): string | null {
  if (b.kind !== 'lamp') return null;
  if (fails) return fails.replace(/^Tonight (it |this is the lamp that )/, '').replace(/^./, (c) => c.toUpperCase()).replace(/, .*$/, '.');
  const flat = flatBrief(buildings, b, rules);
  if (b.dark) return flat;
  if (!b.fuelled) return 'There is no oil to light it tonight.';
  if (flat) return flat;
  if (rules.turningReach < 1) return `Reaches ${Math.round((1 - rules.turningReach) * 100)}% less while it turns by itself.`;
  const matched = rules.pairReach > 1 && partnersOf(b, buildings, rules).length > 0;
  return [matched ? 'Matched with another lighthouse.' : null, rules.fieldLights && feeders(buildings, b, rules).length > 0 ? 'Burns no oil.' : null].filter(Boolean).join(' ') || null;
}

/** `left`: oil a dawn that a field will send once its coast is left; 0 if it never will be. */
const what = (s: Readonly<Session>, b: Building, left: number): string => {
  if (b.kind === 'lamp') return lampText(b, s.buildings, s.rules);
  if (b.kind === 'mirror') return mirrorText(s.rules, canFeed(s, b.x, b.y));
  if (b.kind === 'buoy') return buoyText(s.rules, canLight(s, b.x, b.y));
  const gives = `Gives ${fieldYield(s.buildings, b, s.rules)} oil every dawn`;
  if (s.map.run) return `${left > 0 ? `${gives} while you are here, and ${left} once you have sailed on.` : `${gives}.`} ${sparesText(b, s.buildings, s.rules)}`;
  return `${gives}. ${s.rules.field.neighbour > 0 ? 'Better beside other fields.' : ''}`;
};

/** What else a gift makes of this one, built here: a matched pair, with oil enough to light them all, a lamp fed by a field, or one that goes out. */
function besides(s: Readonly<Session>, g: Ghost): string {
  if (g.quote.refusal || (s.rules.pairReach === 1 && !s.rules.fieldLights && !g.forecast?.parts.length)) return '';
  const all = withOneMore(s, g.kind, g.cell, g.facing, g.quote);
  const paired = partnersOf(all.at(-1)!, all, s.rules).length > 0;
  return [paired ? 'Makes a matched pair' : null, feedText(all, s.rules), g.forecast && wouldFailText(all.at(-1)!, g.forecast, s.def)].filter(Boolean).join('. ');
}

function leftBy(s: Readonly<Session>, view: Readonly<View>, b: Building): number {
  const run = runInPlay(s, view);
  if (b.kind !== 'field' || !run || lastLeg(run)) return 0;
  const nth = s.buildings.filter((x) => x.kind === 'field').indexOf(b);
  const { crew } = s.map.run!;
  return sentBy(nth + 1, crew) - sentBy(nth, crew);
}

function createCard(actions: Actions, toScreen: ToScreen, layout: () => Layout): Boxed {
  let id = -1;
  const name = h('h2');
  const line = h('p', { class: 'what' });
  const bearing = h('span');
  const turn = (by: number, label: string, glyph: 'turnBack' | 'turnOn'): HTMLButtonElement =>
    Object.assign(heldButton('tool', () => actions.turn(id, by), icon(glyph)), { ariaLabel: label });
  const facing = h('div', { class: 'facing' },
    turn(-NUDGE, 'Turn anticlockwise', 'turnBack'), bearing, turn(NUDGE, 'Turn clockwise', 'turnOn'));
  const ways = ([[false, 'With the clock'], [true, 'Against the clock']] as const).map(([counter, label]) => {
    const el = button('way', () => actions.setCounter(id, counter), label);
    return { counter, el, pressed: attr(el, 'aria-pressed') };
  });
  const wayBox = h('div', { class: 'ways', role: 'group', 'aria-label': 'Which way it turns' }, ...ways.map((w) => w.el));
  const pair = h('p', { class: 'match' });
  const brief = h('p', { class: 'brief' });
  const lenses = (['standard', 'twin', 'long'] as const).map((lens: LensKind) => {
    const cost = h('span', { class: 'cost' });
    const el = button('lens', () => actions.setLens(id, lens),
      h('span', { class: 'name' }, LENS_NAME[lens]), h('span', { class: 'does' }, LENS_TEXT[lens]), cost);
    return {
      lens, el, unlocked: show(el), pressed: attr(el, 'aria-pressed'), cost: text(cost),
      off: differ<boolean>((v) => { el.disabled = v; }),
    };
  });
  const lensBox = h('div', { class: 'lenses', role: 'group', 'aria-label': 'Lens' }, ...lenses.map((l) => l.el));
  let out = false;
  const dark = button('plain dark', () => actions.setDark(id, !out));
  const remove = button('quiet', () => actions.remove(id));
  const el = h('section', { class: 'paper card', 'aria-label': 'Selected building' },
    h('div', { class: 'card-head' }, name, Object.assign(button('tool', () => actions.select(null), icon('close')), { ariaLabel: 'Close' })),
    line, facing, wayBox, pair, brief, lensBox, dark, remove);

  const visible = show(el);
  const aside = attr(el, 'data-aside');
  const setName = text(name);
  const setLine = text(line);
  const setBearing = text(bearing);
  const showFacing = show(facing);
  const showLenses = show(lensBox);
  const showWays = show(wayBox);
  const showPair = show(pair);
  const setPair = text(pair);
  const showBrief = show(brief);
  const setBrief = text(brief);
  const setRemove = text(remove);
  const showDark = show(dark);
  const setDark = text(dark);
  const move = mover(el);
  let box: Box | null = null;
  let side = '';
  let spot = 0;

  return {
    el,
    box: () => box,
    update(s, view) {
      const b = s.phase === 'day' && !view.ghost ? s.buildings.find((x) => x.id === view.selected) : undefined;
      visible(b !== undefined);
      if (!b) {
        box = null;
        side = '';
        return;
      }
      id = b.id;
      setName(BUILD_NAME[b.kind]);
      setLine(what(s, b, leftBy(s, view, b)));
      showFacing(b.kind === 'lamp' || b.kind === 'mirror');
      setBearing(b.kind === 'lamp' ? `Points ${compass(b.facing)} at nightfall` : `Throws light ${compass(b.facing)}`);
      showWays(b.kind === 'lamp' && s.rules.counterTurn);
      for (const w of ways) w.pressed(String(w.counter === Boolean(b.counter)));
      const fails = failText(b, s.forecast, s.def);
      const more = [fails, b.kind === 'lamp' ? smokeText(s.rules) : null, fieldText(b, s.buildings, s.rules), pairText(b, s.buildings, s.rules, s.forecast.parts.some((p) => p.hour.failing.size > 0)), flatText(s, b)].filter(Boolean).join(' ');
      showPair(more !== '');
      setPair(more);
      const short = briefText(s, b, fails);
      showBrief(short !== null);
      setBrief(short ?? '');
      const choice = b.kind === 'lamp' && (canUse(s, 'twin') || canUse(s, 'long'));
      showLenses(choice);
      if (choice) {
        for (const l of lenses) {
          const cost = lensPrice(s, b, l.lens);
          l.unlocked(l.lens === 'standard' || canUse(s, l.lens));
          l.pressed(String(b.lens === l.lens));
          l.cost(b.lens === l.lens ? 'fitted' : cost > s.oil ? `needs ${cost} oil` : cost > 0 ? `${cost} oil` : cost < 0 ? `${-cost} oil back` : l.lens === 'standard' ? 'no cost' : 'free');
          l.off(cost > s.oil);
        }
      }
      out = Boolean(b.dark);
      showDark(b.kind === 'lamp' && s.rules.flat !== 'none');
      setDark(out ? 'Light it tonight' : `Leave it dark tonight, saves ${burnOf(s.buildings, b, s.rules)} oil`);
      const back = refundFor(s, b);
      setRemove(back > 0 ? `Remove, ${back} oil back` : 'Remove, no oil back');

      // Out of the way while the aim handle is dragged; it reappears clear of the beam.
      aside(String(view.aiming));
      const p = toScreen(b);
      const w = el.offsetWidth;
      const hgt = el.offsetHeight;
      const gap = 44 * Math.max(0.6, p.scale);
      const right = { x: p.x + gap, y: p.y - hgt * 0.4 };
      const left = { x: p.x - gap - w, y: right.y };
      const spots = [right, left, { x: p.x - w / 2, y: footOf(b, toScreen).y + gap }, { x: p.x - w / 2, y: p.y - gap - hgt }];
      // Further off, past the ring.
      const wide = handleReach(p.scale) * p.scale + 24;
      spots.push({ x: p.x + wide, y: right.y }, { x: p.x - wide - w, y: right.y });
      const { free: a, phone } = layout();
      // Further off still: along the top and the foot of the chart.
      if (s.rules.flat !== 'none') for (const y of [a.y, a.y + a.h - hgt]) for (let i = 0; i < 9; i++) spots.push({ x: a.x + ((a.w - w) * i) / 8, y });
      const sea = seaBelow(toScreen, layout());
      // A phone's chart is no larger than the card, so there it would sooner stand over the panels.
      // One a little too tall for that takes a strip of the chart's foot rather than the whole of it.
      // Before it hides the count of ships and the button under it, it moves up to the very edge of the chart, and a little over it where it has flat water to tell of.
      const y = sea && Math.min(Math.max(sea.y - (s.rules.flat === 'none' ? LIFT : 3 * LIFT), Math.min(sea.y, sea.y + sea.h - hgt)), window.innerHeight - MARGIN - hgt);
      if (sea && y !== null && (sea.h >= hgt || (phone && y >= sea.y - 3 * MARGIN))) {
        side = '';
        const at = { x: Math.round(a.x + (a.w - w) / 2), y: Math.round(y) };
        move(at);
        box = { ...at, w, h: hgt };
        return;
      }
      // Choose a side once per visit, so nudging the lamp never makes the card jump.
      const key = `${b.id} ${view.aiming} ${a.w}`;
      if (key !== side) {
        side = key;
        const beamRight = facing.hidden || Math.cos(b.facing) > 0;
        const order = beamRight ? [1, 0, 2, 3] : [0, 1, 2, 3];
        const roomy = order.map((i) => {
          const q = spots[i]!;
          return i < 2 ? { x: q.x, y: pushed(q, w, hgt, a).y } : q;
        });
        // Near an edge it would be pushed back over the ring that aims the light, so there it goes elsewhere.
        const ring = facing.hidden ? null : around(handleOf(b, toScreen), 22);
        const covers = (i: number): boolean => ring !== null && overlaps({ ...pushed(spots[i]!, w, hgt, a), w, h: hgt }, ring);
        const first = order[fit(roomy, w, hgt, a, ring)]!;
        spot = covers(first) ? [...order, 4, 5].find((i) => !covers(i)) ?? first : first;
        // What it says of flat water has to be seen beside it. Then it may stand further off, but never over its own lamp.
        const flat = flatWater(s, b, toScreen);
        if (flat.length > 0) {
          const lamp = around(p, 24);
          const costs = spots.map((q) => {
            const at = { ...pushed(q, w, hgt, a), w, h: hgt };
            return flat.reduce((sum, f) => sum + hidden(at, f), 0) + (ring && overlaps(at, ring) ? 1e6 : 0) + (overlaps(at, lamp) ? 1e6 : 0);
          });
          const least = Math.min(...costs);
          spot = [spot, ...order, ...spots.keys()].find((i) => costs[i]! <= least)!;
        }
      }
      const at = pushed(spots[spot]!, w, hgt, a);
      move(at);
      box = { ...at, w, h: hgt };
    },
  };
}

function createTag(toScreen: ToScreen, area: () => Box): Boxed {
  const price = h('strong');
  const after = h('span');
  const match = h('span');
  const el = h('div', { class: 'tag', role: 'status' }, price, after, match);
  const visible = show(el);
  const setPrice = text(price);
  const setAfter = text(after);
  const setMatch = text(match);
  const refused = attr(el, 'data-refused');
  const move = mover(el);
  let box: Box | null = null;
  let left = false;
  let above = false;
  return {
    el,
    box: () => box,
    update(s, view) {
      const g = s.phase === 'day' ? view.ghost : null;
      visible(g !== null);
      box = null;
      if (!g) return;
      setPrice(quoteText(g.quote));
      refused(String(g.quote.refusal !== null));
      setAfter(!g.forecast || g.quote.refusal || g.kind === 'field' ? ''
        : g.kind === 'mirror' && !canFeed(s, g.x, g.y) ? unlitText(s.rules) : rehearsalText(g.forecast, s.forecast));
      setMatch(besides(s, g));
      const foot = footOf(g, toScreen);
      // A refusal is about the ground; anything else is about the light.
      const p = g.quote.refusal ? foot : toScreen(g);
      const a = area();
      const gap = 30 * Math.max(0.6, p.scale);
      const w = el.offsetWidth;
      const hgt = el.offsetHeight;
      // Stand behind the light, clear of the ring and the pointer that turns it. A beam
      // that runs nearly level or upright leaves the tag on the side it already had.
      const beam = g.kind === 'lamp' || g.kind === 'mirror';
      const cos = beam ? Math.cos(g.facing) : -1;
      const sin = beam ? Math.sin(g.facing) : -1;
      if (Math.abs(cos) > 0.25) left = cos > 0;
      if (Math.abs(sin) > 0.25) above = sin > 0;
      const spots = [[left, above], [left, !above], [!left, above], [!left, !above]].map(([l, up]) => ({
        x: l ? p.x - gap - w : p.x + gap, y: up ? p.y - gap * 0.6 - hgt : p.y + gap * 0.6,
      }));
      const ends = beam && !g.quote.refusal ? [p, foot, handleOf(g, toScreen), g.aiming && view.pointer ? toScreen(view.pointer) : p] : [p];
      const xs = ends.map((q) => q.x);
      const ys = ends.map((q) => q.y);
      const lit = { x: Math.min(...xs) - gap / 2, y: Math.min(...ys) - gap / 2, w: Math.max(...xs) - Math.min(...xs) + gap, h: Math.max(...ys) - Math.min(...ys) + gap };
      // A long line on a phone has no room to either side, but slid along it can still stand clear above or below.
      const all = [...spots, ...spots.map((q) => ({ x: pushed(q, w, hgt, a).x, y: q.y }))];
      const at = pushed(all[fit(all, w, hgt, a, lit)]!, w, hgt, a);
      move(at);
      box = { ...at, w, h: hgt };
    },
  };
}

/** Which kind of moment this is, most pressing first. */
function moments(s: Readonly<Session>, steered: boolean): HintWhen[] {
  if (s.phase === 'day') {
    return [builtToday(s) ? 'placed' : 'day', 'today'];
  }
  if (s.phase !== 'night' || !s.night) return [];
  const n = s.night;
  const stuck = n.ships.filter((x) => x.state === 'aground');
  const out: HintWhen[] = [...(stuck.some((x) => x.flat) ? ['kept' as const] : []), ...(stuck.length > 0 ? ['aground' as const] : [])];
  // Night notes have done their work once the keeper has put a light on a ship. Until then
  // the one that teaches it stays; the rest give way in time.
  const lesson = s.map.opensAtNight && s.nightIndex === 0;
  // Where a lesson is about flat water, there has to be some.
  if ((steered ? n.t < 8 : lesson || n.t < 30) && (n.flat !== null || n.rules.flat === 'none')) out.push('night');
  return out;
}

function createHint(actions: Actions, toScreen: ToScreen, layout: () => Layout, card: Boxed, tag: Boxed): Part {
  const gone = new Set<HintDef>();
  /** The first-time note on show, and how long it has been in sight. It is given once it has been closed, or read and its moment has passed. */
  let telling: Note | null = null;
  let read = 0;
  let clock = 0;
  let now: HintDef | null = null;
  const words = h('p');
  const note = h('aside', { class: 'note', role: 'note', 'aria-live': 'polite' }, words,
    Object.assign(button('tool', () => { if (now) gone.add(now); }, icon('close')), { ariaLabel: 'Dismiss note' }));
  const leader = svg('0 0 1 1', '<path class="halo"/><path class="line"/><circle r="4.5"/>', 'leader');
  leader.removeAttribute('viewBox');
  const el = h('div', { class: 'hint' }, leader, note);
  const visible = show(el);
  const setWords = text(words);
  const setAside = attr(el, 'data-aside');
  let hidden = false;
  const aside = (v: boolean): void => {
    hidden = v;
    setAside(String(v));
  };
  const move = mover(note);
  const narrow = differ<string>((v) => { note.style.maxWidth = v; });
  const draw = differ<string>((v) => {
    leader.toggleAttribute('hidden', v === '');
    if (v === '') return;
    const [d, x, y] = v.split('|') as [string, string, string];
    leader.querySelectorAll('path').forEach((p) => p.setAttribute('d', d));
    leader.querySelector('circle')!.setAttribute('transform', `translate(${x} ${y})`);
  });
  let key = '';
  let spot: Vec2 = { x: 0, y: 0 };
  let steered: Night | null = null;
  /** How far down a note `hgt` high stands clear of the chart altogether, if there is room: under it, or over it. */
  const docked = (block: Box | null, hgt: number): number | null => {
    const sea = seaBelow(toScreen, layout());
    if (!sea) return null;
    const { free } = layout();
    const y = block ? Math.max(sea.y, block.y + block.h + 6) : sea.y;
    if (y + hgt <= sea.y + sea.h) return y;
    if (free.y + hgt <= toScreen({ x: 0, y: 0 }).y - MARGIN) return free.y;
    // A short phone has no such place. The coast's name can be spared for as long as a note is read.
    return layout().phone && hgt < free.y ? MARGIN / 2 : null;
  };
  /** Where a note hides least of what it is talking about, as an offset from its point. */
  const clearest = (s: Readonly<Session>, view: Readonly<View>, p: Vec2, w: number, hgt: number, { free: a, panels }: Layout, block: Box | null): Vec2 => {
    const busy = [
      ...s.def.ships.flatMap((c) => (s.world.lanes[c.lane]?.points ?? []).filter((_, i) => i % 8 === 0).map((q) => ({ q, cost: 3 }))),
      ...s.world.reefs.map((q) => ({ q, cost: 4 })),
      ...s.buildings.flatMap((b) => cellsOf(b.kind, b.cell).map((c) => ({ q: cellCentre(c), cost: 6 }))),
    ].map(({ q, cost }) => ({ ...toScreen(q), w: 1, h: 1, cost }))
      // Circle, figure and all: they are what most notes are about.
      .concat(charted(s, view).flatMap((l) => l.marks.map((q) => ({ ...around(toScreen(q), 30), w: 60, h: 60, scale: 1, cost: 30 }))))
      .concat(flatWater(s, s.buildings.find((b) => b.id === view.selected), toScreen).map((q) => ({ ...q, scale: 1, cost: 20 })));
    // Something has to be covered where there is no room, and then as little of it as can be.
    const hides = (b: Box, box: Box, cost: number): number => {
      const wide = Math.min(b.x + b.w, box.x + box.w) - Math.max(b.x, box.x);
      const high = Math.min(b.y + b.h, box.y + box.h) - Math.max(b.y, box.y);
      return wide > 0 && high > 0 ? cost * (1 + (3 * wide * high) / (w * hgt)) : 0;
    };
    const spots = [46, 100, 170, 250].flatMap((gap) => Array.from({ length: 16 }, (_, k) => {
      const angle = (k * Math.PI) / 8;
      return { x: p.x + Math.cos(angle) * (gap + w / 2) - w / 2, y: p.y + Math.sin(angle) * (gap + hgt / 2) - hgt / 2, cost: gap * 0.02 };
    }));
    if (block) {
      const { x, y } = block;
      for (const at of [{ x: x + block.w + 6, y }, { x: x - w - 6, y }, { x, y: y - hgt - 6 }, { x, y: y + block.h + 6 }]) spots.push({ ...at, cost: 6 });
    }
    let best = { x: 0, y: 0 };
    let least = Infinity;
    for (const spot of spots) {
      const box = { ...pushed(spot, w, hgt, a), w, h: hgt };
      const cost = spot.cost + busy.reduce((sum, b) => sum + (overlaps(b, box) ? b.cost : 0), 0)
        + (overlaps({ ...p, w: 1, h: 1 }, box) ? 40 : 0) + (block ? hides(block, box, 60) : 0)
        + panels.reduce((sum, f) => sum + hides(f.box, box, 25), 0);
      if (cost < least) {
        least = cost;
        best = { x: box.x - p.x, y: box.y - p.y };
      }
    }
    return best;
  };
  /** Never stand between the keeper and the water they are pointing at. */
  const yieldTo = (view: Readonly<View>, box: Box): void => {
    const p = view.pointer && toScreen(view.pointer);
    const t = tag.box();
    aside((p !== null && overlaps({ ...p, w: 1, h: 1 }, box)) || (t !== null && overlaps(t, box)));
  };
  return {
    el,
    update(s, view, progress) {
      if (s.night?.hold && s.night.ships.some((x) => x.lit)) steered = s.night;
      const when = moments(s, steered !== null && steered === s.night);
      // A shoal rises every morning and is drawn on the chart; the coast says its piece once.
      now = when.flatMap((m) => [...s.map.hints, ...(s.notice ? [s.notice] : [])]
        .filter((x) => x.night === s.nightIndex && x.when === m && !gone.has(x) && !s.buildings.some((b) => b.kind === x.until)))[0] ?? null;
      if (telling && gone.has(telling)) actions.tell(telling.id);
      const due = noteOf(s, view, progress);
      if (telling !== due) {
        if (telling && read >= READING) actions.tell(telling.id);
        read = 0;
      } else if (due && !hidden) read += Math.max(0, s.clock - clock) / (s.phase === 'night' ? view.speed : 1);
      // By night the chart is worth more than words already read.
      if (due?.when === 'night' && read >= READING * 2 && !s.night?.hold) actions.tell(due.id);
      clock = s.clock;
      telling = due;
      if (due?.first) now = due;
      now ??= due;
      // Whatever a run asks, it is the harbour that asks it, unless it is about the lamp in hand or its card.
      // But the meadow lies beside that, and whoever takes up a field is on the way there. All these are
      // said from the top of the chart, or from beside the card.
      const point = now !== due ? now?.at : due?.first ? due.first(s) : view.tool === 'field' || due?.pin === false ? undefined : cellCentre(s.map.harbour);
      visible(now !== null);
      if (!now) return;
      setWords(now.text);
      const block = card.box();
      const { free: a, panels, phone } = layout();
      const beside = block && !phone ? Math.floor(Math.max(block.x - a.x, a.x + a.w - block.x - block.w)) - 6 : Infinity;
      narrow(beside >= NOTE.narrowest && beside < NOTE.widest ? `${beside}px` : '');
      const w = note.offsetWidth;
      const hgt = note.offsetHeight;
      const dock = docked(block, hgt);
      if (dock !== null) {
        const at = { x: Math.round(a.x + (a.w - w) / 2), y: Math.round(dock) };
        move(at);
        yieldTo(view, { ...at, w, h: hgt });
        // No line where it would have to cross a card or a panel on its way.
        draw(point && dock > a.y && !block ? lead(toScreen(point), at, w, hgt, panels) : '');
        return;
      }
      if (!point && !block) {
        const at = pushed({ x: a.x + (a.w - w) / 2, y: a.y }, w, hgt, a);
        move(at);
        yieldTo(view, { ...at, w, h: hgt });
        draw('');
        return;
      }
      const p = point ? toScreen(point) : { x: block!.x + block!.w / 2, y: block!.y + block!.h / 2 };
      const k = `${now.text}${point ? `${point.x},${point.y}` : ''},${s.nightIndex},${a.w}${a.h}${hgt}${partIndex(view.ghost?.forecast ?? s.forecast, view) ?? ''}${block ? `${block.x} ${block.y} ${block.h}` : ''}`;
      if (k !== key) {
        key = k;
        spot = clearest(s, view, p, w, hgt, layout(), block);
      }
      const at = pushed({ x: p.x + spot.x, y: p.y + spot.y }, w, hgt, a);
      move(at);
      yieldTo(view, { ...at, w, h: hgt });
      draw(block ? '' : lead(p, at, w, hgt, panels));
    },
  };
}

/** The line from a note to its point, or none if a panel hides the point. */
function lead(p: Vec2, at: Vec2, w: number, hgt: number, panels: Layout['panels']): string {
  if (panels.some((f) => overlaps(around(p, 5), f.box))) return '';
  // Leave from the edge that faces the point, a little in from the corner.
  const ex = Math.round(Math.max(at.x + 18, Math.min(at.x + w - 18, p.x)));
  const ey = p.y < at.y ? at.y : p.y > at.y + hgt ? at.y + hgt : at.y + hgt / 2;
  const inside = p.y >= at.y && p.y <= at.y + hgt;
  return `M${inside ? (p.x < at.x + w / 2 ? at.x : at.x + w) : ex} ${ey}L${p.x.toFixed(0)} ${p.y.toFixed(0)}|${p.x.toFixed(0)}|${p.y.toFixed(0)}`;
}

/** A danger under a panel still counts: its share is flagged at the edge of what covers it. */
function createCovered(toScreen: ToScreen, layout: () => Layout): Part {
  const el = h('div', { 'aria-hidden': 'true' });
  const draw = differ<string>((v) => {
    el.replaceChildren(...v.split('|').filter(Boolean).map((f) => {
      const [x, y, edge, share] = f.split(' ') as [string, string, string, string];
      const flag = h('span', { class: 'flag', 'data-edge': edge }, icon('close'), share);
      flag.style.transform = `translate(${x}px,${y}px) translate(-50%,${edge === 'top' ? '-100%' : '0'})`;
      return flag;
    }));
  });
  return {
    el,
    update(s, view) {
      const { free, panels } = layout();
      const flags: { x: number; y: number; edge: string; share: number }[] = [];
      for (const m of dangers(s, view).sort((a, b) => b.share - a.share)) {
        const p = toScreen(m);
        const box = panels.find((f) => overlaps(around(p, 4), f.box))?.box;
        if (!box) continue;
        const edge = box.y > free.y ? 'top' : 'bottom';
        const at = { x: Math.round(p.x), y: Math.round(edge === 'top' ? box.y : box.y + box.h) };
        // One flag speaks for its neighbours: the worst of them.
        if (!flags.some((f) => overlaps({ ...f, w: 62, h: 26 }, { ...at, w: 62, h: 26 }))) flags.push({ ...at, edge, share: m.share });
      }
      draw(flags.map((f) => `${f.x} ${f.y} ${f.edge} ${shareText(f.share)}`).join('|'));
    },
  };
}

export function createFloats(root: HTMLElement, hud: Hud, actions: Actions, toScreen: ToScreen): Part {
  const layout = measureLayout(root, hud);
  const area = (): Box => layout().free;
  const card = createCard(actions, toScreen, layout);
  const tag = createTag(toScreen, area);
  const hint = createHint(actions, toScreen, layout, card, tag);
  const covered = createCovered(toScreen, layout);
  const fade = new Map(hud.furniture.map((el) => [el, attr(el, 'data-aside')]));

  /** The spots being worked on, and every ship at sea: furniture standing over one turns to glass. */
  const working = (s: Readonly<Session>, view: Readonly<View>, pointer: Vec2 | null): Vec2[] => {
    if (s.phase === 'night') {
      const ships = (s.night?.ships ?? []).filter((x) => x.state === 'sailing' || x.state === 'aground').map(toScreen);
      return s.night?.hold && pointer ? [pointer, ...ships] : ships;
    }
    if (s.phase !== 'day') return [];
    const b = view.ghost ?? s.buildings.find((x) => x.id === (view.aiming ? view.selected : view.hover ?? view.selected));
    if (!b) return [];
    return b.kind === 'lamp' || b.kind === 'mirror' ? [toScreen(b), footOf(b, toScreen), handleOf(b, toScreen)] : [toScreen(b)];
  };

  return {
    el: h('div', { class: 'floats' }, covered.el, card.el, hint.el, tag.el),
    update(s, view, progress) {
      const pointer = view.pointer && toScreen(view.pointer);
      const spots = working(s, view, pointer);
      const marks = pointer ? dangers(s, view).map(toScreen).filter((p) => near(p, pointer, 44)) : [];
      // A lamp left selected keeps no panel dim while the keeper points at that panel to read it.
      const reading = (box: Box): boolean => pointer !== null && !view.ghost && !view.aiming && view.hover === null
        && overlaps(around(pointer, 1), box) && !spots.some((p) => near(p, pointer, 60));
      for (const { el, box } of layout().panels) {
        const over = (p: Vec2): boolean => overlaps(around(p, 20), box);
        fade.get(el)?.(String((spots.some(over) && !reading(box)) || marks.some(over)));
      }
      // The hint goes last: it keeps clear of the other two.
      for (const part of [covered, card, tag, hint]) part.update(s, view, progress);
    },
  };
}
