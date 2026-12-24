// Dawn, the coast kept, and the coast lost: one sheet, written afresh each time.
import type { Actions, Progress } from '../app/view';
import type { NightReport, Session } from '../game/session';
import { DAWN_READY } from '../game/session';
import { BOONS } from '../game/endless';
import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { attr, button, differ, h, showDialog, text, type Part } from './dom';
import { icon } from './dress';
import { counted } from './hud';
import { framed, waitingPrints } from './prints';
import { MARKS } from './screens';
import { dawnText, KEEPER_NIGHTS, plural } from './words';

const LOST_PAUSE = 1.4;
const gain = (n: number): string => (n > 0 ? `+${n}` : '0');

function tally(rows: readonly (readonly [string, string])[], cls: string): HTMLElement {
  return h('dl', { class: cls }, ...rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
}

function dawnSheet(s: Readonly<Session>, r: NightReport, actions: Actions): HTMLElement[] {
  const relit = s.lives > s.dayStart.lives - r.lost;
  const go = button('primary', () => actions.beginDay(), 'Begin the day');
  const out: HTMLElement[] = [
    h('h2', { tabindex: '-1' }, `Dawn after night ${r.night + 1}`),
    h('p', { class: 'sentence' }, dawnText(r, relit, s.lives)),
    tally([['Ships home', String(r.home)], ['Refloated', String(r.scraped)], ['Lost', String(r.lost)]], 'ships-tally'),
    tally([['Paid by ships', gain(r.earned)], ['From the fields', gain(r.harvest)], ['Harbour stipend', gain(r.stipend)]], 'takings'),
  ];
  if (s.boons.length > 0) {
    go.disabled = true;
    const gifts = s.boons.map((id) => button('gift', () => {
      actions.takeBoon(id);
      gifts.forEach((g) => {
        g.disabled = true;
        g.setAttribute('aria-pressed', String(g.dataset['id'] === id));
      });
      go.disabled = false;
      go.focus();
    }, h('strong', {}, BOONS[id].name), h('span', {}, BOONS[id].text)));
    gifts.forEach((g, i) => { g.dataset['id'] = s.boons[i]!; });
    out.push(h('div', { class: 'gifts', role: 'group', 'aria-label': 'Choose one gift' }, h('h3', {}, 'Choose one gift'), ...gifts));
  }
  return [...out, go];
}

type News = { el: HTMLElement; update: (progress: Readonly<Progress>) => void };
/** Word of a print this coast has just earned, and the way to it. */
function printNews(progress: Readonly<Progress>, openPrints: () => void): News | null {
  const p = waitingPrints(progress)[0];
  if (!p) return null;
  const { el, light } = framed(p);
  const words = h('strong');
  const setWords = text(words);
  return {
    el: button('plain print-news', openPrints, el, h('span', {}, words, h('span', {}, 'See your prints'))),
    update: (now) => {
      const waiting = waitingPrints(now).includes(p);
      setWords(waiting ? 'A new print is waiting' : `${p.name} is yours`);
      light(waiting ? 'dark' : 'day');
    },
  };
}

function wonSheet(s: Readonly<Session>, actions: Actions, news: News | null): HTMLElement[] {
  const i = CAMPAIGN.findIndex((m) => m.id === s.map.id);
  const next = CAMPAIGN[i + 1];
  const got = s.marks;
  return [
    h('h2', { tabindex: '-1' }, `${s.map.name} is kept`),
    h('p', { class: 'sentence' }, `${plural(s.reports.reduce((n, r) => n + r.home, 0), 'ship')} came home by your light.`),
    h('ul', { class: 'marks-won' }, ...MARKS.map((m) => {
      const earned = got?.[m.id] ?? false;
      const means = m.id === 'steadyHand' ? `Finished with ${plural(s.map.steadyLamps, 'lighthouse')} or fewer` : m.means;
      return h('li', { class: earned ? 'earned' : '' }, icon(m.id),
        h('span', {}, h('strong', {}, m.name), h('span', {}, means)), h('em', {}, earned ? 'Earned' : 'Not this time'));
    })),
    ...(news ? [news.el] : []),
    button('primary', () => actions.playMap(next ?? LONG_WATCH), next ? `Sail on to ${next.name}` : 'Begin The Long Watch'),
    h('div', { class: 'pair' },
      button('plain', () => actions.restartCoast(), 'Keep it again'), button('plain', () => actions.openCharts(), 'Charts')),
  ];
}

function lostSheet(s: Readonly<Session>, actions: Actions): HTMLElement[] {
  const nights = s.nightIndex;
  const toll = `${plural(s.reports.reduce((n, r) => n + r.lost, 0), 'ship')} foundered here, and each one put out a lantern.`;
  const said = s.map.endless && nights === 0 ? `${toll} The first night is the hardest.`
    : s.map.endless ? `You kept the watch for ${plural(nights, 'night')} and brought ${plural(s.reports.reduce((n, r) => n + r.home, 0), 'ship')} home. ${toll}${nights >= KEEPER_NIGHTS ? ' You leave it a Keeper.' : ''}`
    : `${toll} The coast is still yours to try.`;
  return [
    h('h2', { tabindex: '-1' }, s.map.endless ? 'The watch is over' : 'The last lantern is out'),
    h('p', { class: 'sentence' }, said),
    button('primary', () => actions.retryNight(), 'Try this night again'),
    h('div', { class: 'pair' },
      button('plain', () => actions.restartCoast(), 'Restart the coast'), button('plain', () => actions.openCharts(), 'Charts')),
  ];
}

export function createReport(actions: Actions, openPrints: () => void): Part {
  const sheet = h('section', { class: 'paper report', role: 'region', 'aria-label': 'Report' });
  const heard = h('p', { class: 'sr', 'aria-live': 'polite' });
  const el = h('div', { class: 'report-wrap' }, sheet, heard);
  const visible = showDialog(sheet, () => sheet.querySelector('h2')!);
  let write: () => HTMLElement[] = () => [];
  let news: News | null = null;
  const setSheet = differ<unknown>((key) => {
    news = null;
    sheet.replaceChildren(...(key ? write() : []));
    heard.textContent = key ? [...sheet.querySelectorAll('h2,.sentence')].map((x) => x.textContent).join('. ') : '';
  });
  const setCount = attr(sheet, 'data-counted');
  return {
    el,
    update(s, view, progress) {
      const r = s.reports[s.reports.length - 1];
      const wait = view.settings.reducedMotion ? 0.5 : s.phase === 'lost' ? LOST_PAUSE : DAWN_READY;
      const ready = view.screen === 'play' && r !== undefined && s.phaseT >= wait
        && (s.phase === 'dawn' || s.phase === 'won' || s.phase === 'lost');
      if (ready) {
        write = () => (s.phase === 'dawn' ? dawnSheet(s, r, actions) : s.phase === 'won' ? wonSheet(s, actions, (news = printNews(progress, openPrints))) : lostSheet(s, actions));
        sheet.dataset['kind'] = s.phase;
      }
      setSheet(ready ? r : null);
      news?.update(progress);
      visible(ready);
      setCount(String(counted(s, view.settings.reducedMotion)));
    },
  };
}
