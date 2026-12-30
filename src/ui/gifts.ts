// The gifts of a run in the interface: the ones held out, the shelf of those taken, and plain lists of them.
import { runInPlay, type Actions, type View } from '../app/view';
import { TRADES, type TradeId } from '../game/crew';
import type { BoonId } from '../game/endless';
import { giftOf, GIFTS, type GiftId } from '../game/gifts';
import { RUN_LEGS } from '../game/maps/run';
import { dreaming, giftsOf } from '../game/run';
import { STOPS } from '../game/stops';
import { LASTS, TWISTS } from '../game/twists';
import type { Session } from '../game/session';
import { attr, button, differ, h, show, type Part } from './dom';
import { icon, type IconName } from './dress';
import { LAST_ICON, lastText } from './tonight';
import { crewText, DERELICT, oathText, tomorrowText, tradesOf } from './words';

type AnyGift = BoonId | GiftId;
/** Watch Island's gifts have no pictures. */
const pictured = (id: AnyGift): id is GiftId => id in GIFTS;

/** Every gift at work on this coast of a run; none anywhere else. */
export const heldOn = (s: Readonly<Session>): GiftId[] => (s.map.run ? giftsOf({ session: s as Session }) : []);

export const giftList = (ids: readonly GiftId[], label: string): HTMLElement =>
  h('div', { class: 'carried' }, h('span', {}, label),
    h('ul', { 'aria-label': label }, ...ids.map((id) => h('li', {}, icon(id), GIFTS[id].name))));

/** What the crew has learnt, told the same way. */
export const crewList = (crew: readonly TradeId[], gifts: readonly GiftId[]): HTMLElement[] => {
  const ids = tradesOf(crew, gifts);
  return ids.length === 0 ? [] : [h('div', { class: 'carried crew' }, h('span', {}, 'Your crew'),
    h('ul', { 'aria-label': 'Your crew' }, ...ids.map((id) => h('li', {}, icon(id), h('span', {}, h('strong', {}, TRADES[id].name), ` ${TRADES[id].text}`)))))];
};

export interface Offer {
  readonly parts: HTMLElement[];
  /** Show which is marked. */
  update(choice: AnyGift | null): void;
}

/** The gifts on offer, and the button that takes the one marked, with whatever else may be done instead. */
export function offerSheet(s: Readonly<Session>, actions: Actions, ...instead: HTMLElement[]): Offer {
  const onRun = s.map.run !== undefined;
  const cards = s.boons.map((id, i) => {
    const { name, text } = giftOf(id);
    const el = button('gift', () => actions.choose(id),
      ...(pictured(id) ? [h('kbd', {}, String(i + 1)), h('span', { class: 'plate' }, icon(id))] : []), h('strong', {}, name), h('span', {}, text));
    if (onRun) el.setAttribute('aria-keyshortcuts', String(i + 1));
    return { id, pressed: attr(el, 'aria-pressed'), el };
  });
  const go = button('primary', () => actions.takeGift());
  const held = heldOn(s);
  let shown = false;
  const mark = differ<AnyGift | null>((choice) => {
    for (const c of cards) c.pressed(String(c.id === choice));
    go.disabled = choice === null;
    go.textContent = !onRun ? 'Begin the day' : !choice ? 'Choose a gift' : s.phase === 'dawn' ? 'Take it and begin the day' : `Take ${giftOf(choice).name}`;
    // The sheet may be long, and what was just marked should stay in sight. Whoever goes from card to
    // card by keyboard stays there, or a second Enter would take what they were only looking at.
    if (choice && shown && !cards.some((c) => c.el.matches(':focus-visible'))) go.focus({ preventScroll: true });
    shown = true;
  });
  return {
    parts: [
      h('div', { class: 'gifts', role: 'group', 'aria-label': 'Choose one gift', 'data-of': String(cards.length) },
        // On a run's first morning the sheet's own heading says it.
        ...(s.phase === 'dawn' ? [h('h3', {}, 'Choose one gift')] : []), ...cards.map((c) => c.el)),
      ...(held.length > 0 ? [giftList(held, 'You hold')] : []),
      onRun ? h('div', { class: 'decide' }, button('plain', () => actions.setAside(true), 'Look at the chart'), ...instead, go) : go,
    ],
    update: mark,
  };
}

/** Stands at the foot of the chart while gifts on offer are put aside. */
export function createWaiting(actions: Actions): Part {
  const marks = h('span', { class: 'marks-waiting' });
  const next = h('p');
  const go = button('primary', () => actions.setAside(false), 'Back to the gifts');
  const el = h('section', { class: 'paper waiting', 'aria-label': 'Gifts on offer' }, marks, next, go);
  const setMarks = differ<string>((v) => marks.replaceChildren(...v.split(' ').filter(Boolean).map((id) => icon(id as GiftId))));
  const setNext = differ<string>((v) => { next.textContent = v; });
  const visible = differ<boolean>((v) => {
    el.hidden = !v;
    if (v) go.focus();
  });
  return {
    el,
    update(s, view) {
      const now = waiting(s, view);
      setMarks(now ? s.boons.filter(pictured).join(' ') : '');
      setNext(!now ? '' : (s.phase === 'dawn' && tomorrowText(s)) || 'Nothing can be built until you take one.');
      visible(now);
    },
  };
}
export const waiting = (s: Readonly<Session>, view: Readonly<View>): boolean => s.boons.length > 0 && Boolean(view.aside);

/** What was carried off the wreck for this coast, until it is put to use. A crew that does as much already never brings it. */
function salvageOf({ rules, map, buildings }: Readonly<Session>): Peg[] {
  const { crew } = map.run!;
  const found = rules.firstLens && !crew.includes('lampwrights') && !buildings.some((b) => b.freeLens) ? 'The first lens you fit on this coast is free.'
    : rules.firstBuoy && !crew.includes('bellfounders') && !buildings.some((b) => b.kind === 'buoy') ? 'The first bell buoy you lay on this coast is free.' : null;
  return found ? [{ id: `hull ${found}`, icon: 'hull', name: 'From the wreck', text: found }] : [];
}

/** What this coast brings of its own: the rule it changes, or the night that ends the watch. */
function coastOwn({ map, nightIndex }: Readonly<Session>): Peg[] {
  const { twist } = map.run!;
  const last = map.nights.at(-1)!.last;
  return [
    ...(twist ? [{ id: `twist ${twist}`, icon: twist, name: TWISTS[twist].name, text: `On this coast. ${TWISTS[twist].text}` }] : []),
    ...(last ? [{
      id: `last ${last}`, icon: LAST_ICON[last], name: LASTS[last].name,
      text: `${nightIndex === map.nights.length - 1 ? 'Tonight' : `On night ${map.nights.length}, the last of the watch`}. ${lastText(map)}`,
    }] : []),
  ];
}

/** Something that goes with a run: a gift, what the crew brings, what was agreed at a stop, or what waits on the coast. */
interface Peg { readonly id: string; readonly icon: IconName; readonly name: string; readonly text: string }

function pegsOf(s: Readonly<Session>, view: Readonly<View>): Peg[] {
  if (!s.map.run) return [];
  const { crew } = s.map.run;
  const run = runInPlay(s, view);
  const dream = run !== null && dreaming(run);
  const trades = crewText(crew, heldOn(s));
  const oath = oathText(s);
  return [
    ...coastOwn(s),
    ...heldOn(s).map((id) => ({ id, icon: id, name: GIFTS[id].name, text: GIFTS[id].text })),
    ...(trades || dream ? [{
      id: `crew ${trades} ${dream}`, icon: 'crew' as const, name: 'Your crew',
      text: [trades, dream ? 'They slept at Slack Water: once, after a bad night, you may wake and keep it again.' : ''].filter(Boolean).join(' '),
    }] : []),
    ...(oath ? [{ id: `quay ${oath}`, icon: 'quay' as const, name: STOPS.quay.name, text: oath }] : []),
    ...salvageOf(s),
    ...(s.map.run.letGo ? [{ id: 'derelict', icon: 'derelict' as const, name: 'The derelict', text: DERELICT }] : []),
  ];
}
/** A gift before setting out and one on every coast, the crew, what was agreed at the stop before this coast, the ship that was let go, and what the coast brings of its own. */
const PEGS = RUN_LEGS.length + 1 + 4;

export interface Shelf extends Part {
  /** Take the room that every gift of a run would need, or only what those held do. False where there is never any. */
  stretch(full: boolean): boolean;
}

/** What goes with a run, as small pictures. Pointing at one, or pressing it, says what it does. */
export function createShelf(): Shelf {
  const pegs = h('div', { class: 'pegs' });
  const name = h('strong');
  const does = h('span');
  // The buttons say the same to those who cannot see it.
  const says = h('div', { class: 'paper says', 'aria-hidden': 'true' }, name, does);
  const el = h('div', { class: 'paper shelf', role: 'group', 'aria-label': 'What you carry' }, pegs, says);
  const showSays = show(says);
  /** Pressed, so it stays until something else is. */
  let pinned: Peg | null = null;
  const say = (p: Peg | null): void => {
    showSays(p !== null);
    if (!p) return;
    name.textContent = p.name;
    does.textContent = p.text;
  };
  const pin = (p: Peg | null): void => say((pinned = p));
  const peg = (p: Peg): HTMLElement => {
    const b = button('tool', () => pin(pinned === p ? null : p), icon(p.icon));
    b.setAttribute('aria-label', `${p.name}. ${p.text}`);
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') say(p); });
    b.addEventListener('pointerleave', () => say(pinned));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) say(p); });
    b.addEventListener('blur', () => say(pinned));
    return b;
  };
  window.addEventListener('pointerdown', (e) => { if (pinned && !(e.target instanceof Node && pegs.contains(e.target))) pin(null); }, { capture: true });
  let held: readonly Peg[] = [];
  const hang = differ<string>(() => {
    pin(null);
    pegs.replaceChildren(...held.map(peg));
  });
  const visible = show(el);
  let onRun = false;
  return {
    el,
    stretch(full) {
      if (!onRun) return false;
      const n = pegs.children.length;
      if (full) pegs.append(...Array.from({ length: PEGS - n }, () => h('span', { class: 'tool bare' })));
      else pegs.querySelectorAll('.bare').forEach((x) => x.remove());
      el.hidden = pegs.children.length === 0;
      return true;
    },
    update(s, view) {
      onRun = s.map.run !== undefined;
      held = pegsOf(s, view);
      hang(held.map((p) => p.id).join('|'));
      visible(held.length > 0);
    },
  };
}
