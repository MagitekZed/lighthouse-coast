// The gifts of a run in the interface: the ones held out, the shelf of those taken, and plain lists of them.
import type { Actions, View } from '../app/view';
import type { BoonId } from '../game/endless';
import { giftOf, GIFTS, type GiftId } from '../game/gifts';
import { RUN_COASTS } from '../game/maps/run';
import { giftsOf } from '../game/run';
import type { Session } from '../game/session';
import { attr, button, differ, h, show, type Part } from './dom';
import { icon } from './dress';
import { tomorrowText } from './words';

type AnyGift = BoonId | GiftId;
/** Watch Island's gifts have no pictures. */
const pictured = (id: AnyGift): id is GiftId => id in GIFTS;

/** Every gift at work on this coast of a run; none anywhere else. */
export const heldOn = (s: Readonly<Session>): GiftId[] => (s.map.run ? giftsOf({ session: s as Session }) : []);

export const giftList = (ids: readonly GiftId[], label: string): HTMLElement =>
  h('div', { class: 'carried' }, h('span', {}, label),
    h('ul', { 'aria-label': label }, ...ids.map((id) => h('li', {}, icon(id), GIFTS[id].name))));

export interface Offer {
  readonly parts: HTMLElement[];
  /** Show which is marked. */
  update(choice: AnyGift | null): void;
}

/** The gifts on offer, and the button that takes the one marked. */
export function offerSheet(s: Readonly<Session>, actions: Actions): Offer {
  const onRun = s.map.run !== undefined;
  const cards = s.boons.map((id, i) => {
    const { name, text } = giftOf(id);
    const el = button('gift', () => actions.choose(id),
      ...(pictured(id) ? [h('kbd', {}, String(i + 1)), icon(id)] : []), h('strong', {}, name), h('span', {}, text));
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
      onRun ? h('div', { class: 'decide' }, button('plain', () => actions.setAside(true), 'Look at the chart'), go) : go,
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

/** One before setting out, and one on every coast. */
const PEGS = RUN_COASTS.length + 1;

export interface Shelf extends Part {
  /** Take the room that every gift of a run would need, or only what those held do. False where there is never any. */
  stretch(full: boolean): boolean;
}

/** Gifts held, as small pictures. Pointing at one, or pressing it, says what it does. */
export function createShelf(): Shelf {
  const pegs = h('div', { class: 'pegs' });
  const name = h('strong');
  const does = h('span');
  // The buttons say the same to those who cannot see it.
  const says = h('div', { class: 'paper says', 'aria-hidden': 'true' }, name, does);
  const el = h('div', { class: 'paper shelf', role: 'group', 'aria-label': 'Gifts you hold' }, pegs, says);
  const showSays = show(says);
  /** Pressed, so it stays until something else is. */
  let pinned: GiftId | null = null;
  const say = (id: GiftId | null): void => {
    showSays(id !== null);
    if (!id) return;
    name.textContent = GIFTS[id].name;
    does.textContent = GIFTS[id].text;
  };
  const pin = (id: GiftId | null): void => say((pinned = id));
  const peg = (id: GiftId): HTMLElement => {
    const b = button('tool', () => pin(pinned === id ? null : id), icon(id));
    b.setAttribute('aria-label', `${GIFTS[id].name}. ${GIFTS[id].text}`);
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') say(id); });
    b.addEventListener('pointerleave', () => say(pinned));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) say(id); });
    b.addEventListener('blur', () => say(pinned));
    return b;
  };
  window.addEventListener('pointerdown', (e) => { if (pinned && !(e.target instanceof Node && pegs.contains(e.target))) pin(null); }, { capture: true });
  const hang = differ<string>((v) => {
    pin(null);
    pegs.replaceChildren(...v.split(' ').filter(Boolean).map((id) => peg(id as GiftId)));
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
    update(s) {
      onRun = s.map.run !== undefined;
      const held = heldOn(s);
      hang(held.join(' '));
      visible(held.length > 0);
    },
  };
}
