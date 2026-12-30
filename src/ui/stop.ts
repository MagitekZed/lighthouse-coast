// Between two coasts of a run: which way to take next, and what is asked on it.
import type { Actions } from '../app/view';
import { advanceOf, choicesOf, legOf, purseOf, stopOf, type Run } from '../game/run';
import { STOPS, type Choice, type ChoiceId } from '../game/stops';
import { attr, button, differ, h } from './dom';
import { icon, lantern, scene, type IconName } from './dress';
import { allSeen, boundFor, marked, onlyAhead, way } from './route';

/** A sheet on which something is marked and then confirmed. */
export interface Asking<T> { readonly parts: HTMLElement[]; update(mark: T | null): void }

const rest = (actions: Actions): HTMLButtonElement => button('plain', () => actions.openTitle(), 'Leave for now');

export function forkSheet(run: Readonly<Run>, actions: Actions): Asking<number> {
  const map = way(run, (i) => actions.chooseCoast(i));
  const go = button('primary', () => actions.sailOn());
  const only = onlyAhead(run);
  return {
    parts: [
      h('h2', { tabindex: '-1' }, 'Choose the way'),
      h('p', { class: 'sentence' }, only ? `Both roads lead to ${only}, the last coast of the watch. Choose where to call on the way there.`
        : allSeen(run) ? 'Two coasts have come into sight, and the Old Pilot has marked what lies beyond them.'
        : 'Two coasts have come into sight. You will see what lies beyond them when you have kept one.'),
      map.el, h('div', { class: 'decide' }, rest(actions), go),
    ],
    update: differ<number | null>((fork) => {
      map.mark(fork);
      const to = marked(run, fork);
      go.disabled = to === null;
      go.textContent = to === null ? (only ? 'Choose a road' : 'Choose a coast') : `Sail for ${to}`;
    }),
  };
}

const PICTURE: Readonly<Record<ChoiceId, IconName | 'lantern'>> = {
  sleep: 'slack', watch: 'lamp', back: 'allHome', advance: 'oil', sell: 'oil', dress: 'growers', row: 'field', guide: 'bearings', still: 'derelict', pass: 'tide',
  ask: 'pilot', chart: 'byEye', log: 'oil', casks: 'oil', lens: 'lampwrights', bell: 'buoy', lantern: 'lantern', pawn: 'oil', learn: 'crew', learn2: 'crew',
  neap: 'fair', spring: 'rough', sloops: 'sloop', freighters: 'freighter', swap: 'opposite', swap2: 'opposite',
};
/** What an answer is about: the trade it teaches, or the gift that goes and the one that comes. */
function picture({ choice, learns, gives, takes }: Choice): HTMLElement {
  if (gives && takes) return h('span', { class: 'plate swap' }, icon(gives, 'icon gone'), icon('tide', 'icon for'), icon(takes));
  const id = learns ?? PICTURE[choice];
  return h('span', { class: 'plate' }, id === 'lantern' ? lantern() : icon(id));
}
/** What changes hands there and then. The words of each answer say it as well. */
const price = (oil: number): HTMLElement => h('span', { class: 'price', 'aria-hidden': 'true' }, icon('oil'), `${oil < 0 ? '\u2212' : '+'}${Math.abs(oil)}`);

export function stopSheet(run: Readonly<Run>, actions: Actions): Asking<ChoiceId> {
  const stop = stopOf(run)!;
  const cards = choicesOf(run).map((c, i) => {
    const el = button('gift', () => actions.chooseAnswer(c.choice), h('kbd', {}, String(i + 1)), picture(c), h('strong', {}, c.name), h('span', {}, c.text),
      ...(c.refusal !== null ? [h('em', {}, c.refusal)] : c.oil === 0 ? [] : [price(c.oil)]));
    el.disabled = c.refusal !== null;
    el.setAttribute('aria-keyshortcuts', String(i + 1));
    return { id: c.choice, name: c.name, pressed: attr(el, 'aria-pressed'), el };
  });
  const go = button('primary', () => actions.answer());
  const to = boundFor(run);
  // Not in hand yet, so nothing here can be bought with it.
  const more = advanceOf(legOf(run, run.leg + 1));
  return {
    parts: [
      h('div', { class: 'scene' }, scene(stop)),
      h('h2', { tabindex: '-1' }, STOPS[stop].name),
      h('p', { class: 'sentence' }, STOPS[stop].scene),
      h('p', { class: 'purse' }, icon('oil'), h('span', {}, `You have ${purseOf(run)} oil to begin ${to}${more > 0 ? `, and ${more} more when you arrive` : ''}.`)),
      h('div', { class: 'gifts', role: 'group', 'aria-label': 'Choose one', 'data-of': String(cards.length) }, ...cards.map((c) => c.el)),
      h('div', { class: 'decide' }, rest(actions), go),
    ],
    update: differ<ChoiceId | null>((choice) => {
      for (const c of cards) c.pressed(String(c.id === choice));
      go.disabled = choice === null;
      go.textContent = choice === null ? 'Choose one' : `${cards.find((c) => c.id === choice)!.name}, and sail for ${to}`;
      if (choice && !cards.some((c) => c.el.matches(':focus-visible'))) go.focus({ preventScroll: true });
    }),
  };
}
