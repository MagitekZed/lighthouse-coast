// Leaving a coast of a run: a farewell to what was built there, and the oil that sails on,
// told one piece at a time. What is told when is decided in src/app/leaving.ts.
import type { Actions } from '../app/view';
import { incomeOf, toldBy, type Part } from '../app/leaving';
import { giftsOf, type Account, type Run } from '../game/run';
import { RUN_COASTS } from '../game/maps/run';
import { button, differ, h, text } from './dom';
import { icon, lantern } from './dress';
import { giftList } from './gifts';
import { stopSketch } from './route';
import { keepsake } from './sketch';
import { behindText, coastText, farewellText, plural } from './words';

export interface LeavingSheet { readonly parts: HTMLElement[]; update(count: number): void }

const gain = (n: number): string => `+${n}`;

export function leavingSheet(run: Readonly<Run>, a: Account, actions: Actions): LeavingSheet {
  const { session: s } = run;
  const next = RUN_COASTS[run.leg + 1]!.chart;
  const steps: ((told: Readonly<Record<Part, number>>) => void)[] = [];
  /** A line that waits, faint, until its part has been told so many times. */
  const line = <T extends HTMLElement>(el: T, part: Part, nth = 1): T => {
    const set = differ<boolean>((v) => el.classList.toggle('due', !v));
    steps.push((told) => set(told[part] >= nth));
    return el;
  };
  const row = (part: Part, mark: Element, label: string, value: (n: number) => string, nth = 1): HTMLElement => {
    const dd = h('dd');
    const say = text(dd);
    steps.push((told) => say(value(told[part])));
    return line(h('div', {}, h('dt', {}, mark, label), dd), part, nth);
  };

  const { commission: c } = a;
  const lamps = h('span', { class: 'lanterns' }, ...Array.from({ length: Math.max(a.lanterns, s.map.lives) }, lantern));
  steps.push((told) => [...lamps.children].forEach((x, i) => x.classList.toggle('out', i >= told.lantern)));
  const share = (whole: number, n: number, of: number): string => (n === 0 || of === 0 ? '0' : gain(Math.round((whole * n) / of)));
  const income = h('dl', { class: 'takings' }, ...incomeOf(a).map(([label, n], i) => line(h('div', {}, h('dt', {}, label), h('dd', {}, gain(n))), 'income', i + 1)));

  const gifts = giftsOf(run);
  const aboard = h('strong');
  const sayAboard = text(aboard);
  const total = h('p', { class: 'aboard' }, icon('oil'), aboard, h('span', {}, `oil to begin ${next.name}`));
  const books = h('div', { class: 'books' },
    h('h3', {}, `Earned in ${plural(a.nights, 'night')}`), income,
    h('h3', {}, 'Sailing on with you'),
    h('dl', { class: 'takings pay' },
      row('oil', icon('oil'), a.unspent > a.carried ? `Unspent oil, ${a.carried} of ${a.unspent}` : 'Unspent oil', () => String(a.carried)),
      row('kept', icon('allHome'), 'For keeping the coast', () => gain(c.kept)),
      row('ship', icon('sloop'), `${a.clean === 0 ? 'No ship' : plural(a.clean, 'ship')} home without a scrape`, (n) => share(c.clean, n, a.clean), Math.min(1, a.clean)),
      row('lantern', lamps, `${plural(a.lanterns, 'lantern')} still lit`, (n) => share(c.lanterns, n, a.lanterns))),
    total, ...(gifts.length > 0 ? [giftList(gifts, 'And your gifts')] : []));
  const behind = behindText(a, s.buildings);
  const farewell = h('div', { class: 'farewell' }, h('div', { class: 'frame' }, keepsake(s)),
    h('p', { class: 'sentence' }, farewellText(a)),
    ...(behind.length > 0 ? [line(h('ul', { class: 'behind' }, ...behind.map((t) => h('li', {}, t))), 'behind')] : []));
  const go = button('primary', () => { if (done) actions.sailOn(); else actions.skipCount(); });
  let done = false;
  const setDone = differ<boolean>((v) => {
    done = v;
    // The count is worth watching: skipping it is there to be found, not pressed.
    go.className = v ? 'primary' : 'plain';
    go.textContent = v ? `Sail to ${next.name}` : 'Skip the count';
    if (v) go.focus();
  });
  const ahead = line(h('div', { class: 'ahead' }, stopSketch(run.leg + 1, run),
    h('span', { class: 'words' }, h('span', {}, coastText(run.leg + 1)), h('strong', {}, next.name), h('span', {}, next.blurb))), 'ahead');
  return {
    parts: [
      h('h2', { tabindex: '-1' }, `Farewell to ${s.map.name}`), farewell, books,
      h('div', { class: 'onward' }, ahead, h('div', { class: 'go' }, go, button('plain', () => actions.openTitle(), 'Leave for now'))),
    ],
    update(count) {
      const now = toldBy(a, count);
      for (const step of steps) step(now.told);
      sayAboard(String(now.aboard));
      setDone(now.done);
    },
  };
}
