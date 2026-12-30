// Leaving a coast of a run: a farewell to what was built there, and the oil that sails on,
// told one piece at a time. What is told when is decided in src/app/leaving.ts.
import type { Actions } from '../app/view';
import { incomeOf, toldBy, type Part } from '../app/leaving';
import { aheadOf, carriedFrom, crewOf, giftsOf, type Account, type Run } from '../game/run';
import { planOf } from '../game/maps/run';
import { TRADES } from '../game/crew';
import { button, differ, h, text } from './dom';
import { icon, lantern } from './dress';
import { giftList } from './gifts';
import { counter, legSketch, onlyAhead } from './route';
import { keepsake } from './sketch';
import { behindText, crewText, farewellText, plural, waterAndTwist } from './words';

export interface LeavingSheet { readonly parts: HTMLElement[]; update(count: number): void }

const gain = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

export function leavingSheet(run: Readonly<Run>, a: Account, actions: Actions): LeavingSheet {
  const { session: s } = run;
  const ways = aheadOf(run);
  /** Two roads may lead to one coast. */
  const legs = ways.filter((a, i) => ways.findIndex((b) => b.to === a.to) === i).map((a) => a.leg);
  const only = onlyAhead(run);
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
  const { earned, saved } = carriedFrom(run);
  const lost = a.unspent - a.carried;
  const lamps = h('span', { class: 'lanterns' }, ...Array.from({ length: Math.max(a.lanterns, s.map.lives) }, lantern));
  steps.push((told) => [...lamps.children].forEach((x, i) => x.classList.toggle('out', i >= told.lantern)));
  const share = (whole: number, n: number, of: number): string => (n === 0 || of === 0 ? '0' : gain(Math.round((whole * n) / of)));
  const unpaid = s.map.run!.twist === 'quarantine';
  const sources = incomeOf(a, unpaid);
  const income = h('dl', { class: 'takings' }, ...sources.map(([label, n], i) => line(h('div', {}, h('dt', {}, label), h('dd', {}, gain(n))), 'income', i + 1)));

  const gifts = giftsOf(run);
  const crew = crewOf(run);
  const aboard = h('strong');
  const sayAboard = text(aboard);
  const total = h('p', { class: 'aboard' }, icon('oil'), aboard, h('span', {}, only ? `oil to begin ${only}` : 'oil to begin the next coast'));
  const books = h('div', { class: 'books' },
    h('h3', {}, `Earned in ${plural(a.nights, 'night')}`), income,
    ...(unpaid ? [h('p', { class: 'unpaid' }, 'In quarantine no ship pays, and the harbour sends nothing at dawn.')] : []),
    h('h3', {}, 'Sailing on with you'),
    h('dl', { class: 'takings pay' },
      row('dawn', icon('lamp'), 'Earned on the last night', () => String(earned)),
      row('oil', icon('oil'), lost > 0 ? `Unspent oil (${lost} left behind)` : 'Unspent oil', () => (saved === 0 ? '0' : gain(saved))),
      row('kept', icon('allHome'), unpaid ? 'For keeping a coast in quarantine' : 'For keeping the coast', () => gain(c.kept)),
      row('ship', icon('sloop'), `${a.clean === 0 ? 'No ship' : plural(a.clean, 'ship')} home without a scrape`, (n) => share(c.clean, n, a.clean), Math.min(1, a.clean)),
      row('lantern', lamps, `${plural(a.lanterns, 'lantern')} still lit`, (n) => share(c.lanterns, n, a.lanterns))),
    total, ...(gifts.length > 0 ? [giftList(gifts, 'And your gifts')] : []));
  const known = crewText(crew.filter((id) => !a.crew.includes(id)), gifts);
  const behind = behindText(a, s.buildings, crew);
  const farewell = h('div', { class: 'farewell' }, h('div', { class: 'frame' }, keepsake(s)),
    h('p', { class: 'sentence' }, farewellText(a)),
    ...(behind.length > 0 ? [line(h('ul', { class: 'behind' }, ...behind.map((t) => h('li', {}, t))), 'behind')] : []),
    ...(a.crew.length > 0 ? [line(h('ul', { class: 'learnt' }, ...a.crew.map((id) =>
      h('li', {}, icon(id), h('span', {}, h('strong', {}, `Your crew are ${TRADES[id].name.toLowerCase()} now`), h('span', {}, TRADES[id].text))))), 'behind')] : []),
    ...(known ? [h('p', { class: 'crew' }, known)] : []));
  const go = button('primary', () => { if (done) actions.lookAhead(); else actions.skipCount(); });
  let done = false;
  const setDone = differ<boolean>((v) => {
    done = v;
    // The count is worth watching: skipping it is there to be found, not pressed.
    go.className = v ? 'primary' : 'plain';
    go.textContent = v ? 'Choose the way on' : 'Skip the count';
    if (v) go.focus();
  });
  // Until now only their water was known: the counters on the map turn over, and there are the coasts.
  const ahead = line(h('div', { class: 'ahead' }, h('span', { class: 'sr' }, 'In sight now:'), ...legs.map((leg) => h('div', { class: 'found' }, h('span', { class: 'turned' }, counter(leg.water), legSketch(leg)), h('span', { class: 'words' },
    h('strong', {}, planOf(leg).chart.name), h('span', {}, waterAndTwist(leg)))))), 'ahead');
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
