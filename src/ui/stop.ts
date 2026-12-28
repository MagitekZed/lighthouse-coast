// Between two coasts of a run: which of them comes next, and what is asked on the way there.
import type { Actions } from '../app/view';
import { choicesOf, purseOf, stopOf, type Run } from '../game/run';
import { STOPS, type ChoiceId } from '../game/stops';
import { attr, button, differ, h } from './dom';
import { icon, scene, type IconName } from './dress';
import { boundFor, marked, way } from './route';

/** A sheet on which something is marked and then confirmed. */
export interface Asking<T> { readonly parts: HTMLElement[]; update(mark: T | null): void }

const rest = (actions: Actions): HTMLButtonElement => button('plain', () => actions.openTitle(), 'Leave for now');

export function forkSheet(run: Readonly<Run>, actions: Actions): Asking<number> {
  const map = way(run, (i) => actions.chooseCoast(i));
  const go = button('primary', () => actions.sailOn());
  return {
    parts: [
      h('h2', { tabindex: '-1' }, 'Choose the way'),
      h('p', { class: 'sentence' }, 'Each coast shows its three nights, and the stop on the way there.'),
      map.el, h('div', { class: 'decide' }, rest(actions), go),
    ],
    update: differ<number | null>((fork) => {
      map.mark(fork);
      const to = marked(run, fork);
      go.disabled = to === null;
      go.textContent = to === null ? 'Choose a coast' : `Sail for ${to}`;
    }),
  };
}

const PICTURE: Readonly<Record<ChoiceId, IconName>> = {
  sleep: 'slack', watch: 'lamp', back: 'allHome', advance: 'oil', sell: 'oil', dress: 'growers', row: 'field', guide: 'bearings', still: 'derelict', pass: 'tide',
};
/** What changes hands there and then. The words of each answer say it as well. */
const price = (oil: number): HTMLElement => h('span', { class: 'price', 'aria-hidden': 'true' }, icon('oil'), `${oil < 0 ? '\u2212' : '+'}${Math.abs(oil)}`);

export function stopSheet(run: Readonly<Run>, actions: Actions): Asking<ChoiceId> {
  const stop = stopOf(run)!;
  const cards = choicesOf(run).map((c, i) => {
    const el = button('gift', () => actions.chooseAnswer(c.choice), h('kbd', {}, String(i + 1)), h('span', { class: 'plate' }, icon(PICTURE[c.choice])), h('strong', {}, c.name), h('span', {}, c.text),
      ...(c.refusal !== null ? [h('em', {}, c.refusal)] : c.oil === 0 ? [] : [price(c.oil)]));
    el.disabled = c.refusal !== null;
    el.setAttribute('aria-keyshortcuts', String(i + 1));
    return { id: c.choice, name: c.name, pressed: attr(el, 'aria-pressed'), el };
  });
  const go = button('primary', () => actions.answer());
  const to = boundFor(run);
  return {
    parts: [
      h('div', { class: 'scene' }, scene(stop)),
      h('h2', { tabindex: '-1' }, STOPS[stop].name),
      h('p', { class: 'sentence' }, STOPS[stop].scene),
      h('p', { class: 'purse' }, icon('oil'), h('span', {}, `You have ${purseOf(run)} oil to begin ${to}.`)),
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
