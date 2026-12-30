// Dawn, the coast kept, left or lost, and the end of a run: one sheet, written afresh each time.
import { offering, reportWait, runInPlay, type Actions, type Progress } from '../app/view';
import { isBest, watchOf } from '../app/watches';
import { tollOf } from '../game/night';
import type { NightReport, Session } from '../game/session';
import type { ChoiceId } from '../game/stops';
import { canWake, crewOf, giftsOf, lastLeg, summaryOf, type Run } from '../game/run';
import { CAMPAIGN } from '../game/maps';
import { challengeSheet, dareNews, lostChallengeSheet } from './challenge';
import { button, differ, h, showDialog, sureButton, text, type Part } from './dom';
import { icon } from './dress';
import { crewList, giftList, offerSheet, waiting, type Offer } from './gifts';
import { counted } from './hud';
import { leavingSheet, type LeavingSheet } from './leaving';
import { framed, waitingPrints } from './prints';
import { way } from './route';
import { MARKS } from './screens';
import { keepsake } from './sketch';
import { forkSheet, stopSheet, type Asking } from './stop';
import { dawnText, endText, KEEPER_NIGHTS, pledgeText, plural, spoiledText, takingsOf, watchText } from './words';

const gain = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function tally(rows: readonly (readonly [string, string])[], cls: string): HTMLElement {
  return h('dl', { class: cls }, ...rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
}

/** The last dawn on a coast of a run leads off it, and on the last coast to the end. */
function dawnSheet(s: Readonly<Session>, run: Readonly<Run> | null, r: NightReport, progress: Readonly<Progress>, actions: Actions, offer: Offer | null, dream: HTMLElement | null): HTMLElement[] {
  const end = run !== null && s.phase === 'won' && lastLeg(run);
  const relit = s.lives > s.dayStart.lives - tollOf(r);
  const go = (): HTMLElement => (s.phase === 'won' ? button('primary', () => actions.leaveCoast(), end ? 'See how it ended' : `Leave ${s.map.name}`) : button('primary', () => actions.beginDay(), 'Begin the day'));
  const more = pledgeText(s) ?? spoiledText(s, progress);
  const news = [
    h('p', { class: 'sentence' }, dawnText(r, relit, s.lives, s.rules) + (more ? ` ${more}` : '') + (dream && r.lost > 0 ? ' It may all have been a dream.' : '')),
    tally([['Ships home', String(r.home)], ['Refloated', String(r.scraped)], ['Lost', String(r.lost)]], 'ships-tally'),
    // Nothing that dawn brings can be spent any more.
    ...(end ? [] : [tally(takingsOf(s, r).map(([k, n]) => [k, gain(n)] as const), 'takings')]),
  ];
  // Three gifts want the width of the sheet, so what the night brought stands above them in two columns.
  return [h('h2', { tabindex: '-1' }, `Dawn after night ${r.night + 1}`),
    ...(offer && run ? [h('div', { class: 'news' }, ...news)] : news), ...(offer?.parts ?? [dream ? h('div', { class: 'decide' }, dream, go()) : go()])];
}

/** A coast of a run is lost, but the crew slept at Slack Water. */
const dreamSheet = (s: Readonly<Session>, r: NightReport, actions: Actions): HTMLElement[] => [
  h('h2', { tabindex: '-1' }, 'The last lantern is out'),
  h('p', { class: 'sentence' }, `Night ${r.night + 1} took ${plural(r.lost, 'ship')}, and ${s.map.name} is lost. But the crew slept at Slack Water. It may all have been a dream.`),
  button('primary', () => actions.wake(), `Wake on the morning of night ${r.night + 1}`),
  sureButton('It was no dream', 'Press again to end the watch here', () => actions.giveIn()).el,
];

/** Before a run's first day. */
const morningSheet = (offer: Offer): HTMLElement[] => [
  h('h2', { tabindex: '-1' }, 'Choose a gift'),
  h('p', { class: 'sentence' }, 'Take one now, and one more after the first night on each coast.'),
  ...offer.parts,
];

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

function wonSheet(s: Readonly<Session>, progress: Readonly<Progress>, actions: Actions, news: News | null): HTMLElement[] {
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
    ...dareNews(s, progress),
    ...(news ? [news.el] : []),
    button('primary', () => (next ? actions.playMap(next) : actions.openWatch()), next ? `Sail on to ${next.name}` : 'On to The Long Watch'),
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

function endSheet(run: Readonly<Run>, progress: Readonly<Progress>, actions: Actions): HTMLElement[] {
  const { won, home, lost, income } = summaryOf(run);
  const best = progress.watches[0];
  const yours = isBest(progress.watches, watchOf(run));
  const earned = Object.values(income).reduce((a, n) => a + n, 0);
  return [
    h('h2', { tabindex: '-1' }, won ? 'The long watch is kept' : 'The watch is over'),
    h('div', { class: 'farewell' }, h('div', { class: 'frame' }, keepsake(run.session))),
    h('div', { class: 'sum' },
      h('p', { class: 'sentence' }, endText(run)),
      tally([['Ships home', String(home)], ['Oil earned', String(earned)], ['Ships lost', String(lost)]], 'ships-tally'),
      ...(best ? [h('p', { class: 'best' }, yours ? 'Your best watch yet' : `Best so far: ${watchText(best)}`)] : [])),
    giftList(giftsOf(run), 'You carried'),
    ...crewList(crewOf(run), giftsOf(run)),
    // Nothing is hidden any more, so there is also what might have been.
    h('h3', {}, 'The way you took, and what you passed by'),
    way(run, null).el,
    h('div', { class: 'pair' }, button('primary', () => actions.newRun(), 'Begin another watch'), button('plain', () => actions.openTitle(), 'Title')),
  ];
}

export function createReport(actions: Actions, openPrints: () => void): Part {
  const sheet = h('section', { class: 'paper report', role: 'region', 'aria-label': 'Report' });
  const heard = h('p', { class: 'sr', 'aria-live': 'polite' });
  const el = h('div', { class: 'report-wrap' }, sheet, heard);
  const visible = showDialog(sheet, () => sheet.querySelector('h2')!);
  let write: () => HTMLElement[] = () => [];
  let news: News | null = null;
  let leaving: LeavingSheet | null = null;
  let offer: Offer | null = null;
  let fork: Asking<number> | null = null;
  let stop: Asking<ChoiceId> | null = null;
  const setSheet = differ<unknown>((key) => {
    news = null;
    leaving = null;
    offer = null;
    fork = null;
    stop = null;
    counting = -1;
    sheet.replaceChildren(...(key ? write() : []));
    sheet.scrollTop = 0;
    heard.textContent = key ? [...sheet.querySelectorAll('h2,.sentence')].map((x) => x.textContent).join('. ') : '';
    // One sheet may follow another without the report ever closing.
    if (key) sheet.querySelector('h2')!.focus();
  });
  let counting = -1;
  const setCount = (n: number): void => {
    if (n === counting) return;
    counting = n;
    sheet.querySelectorAll('.takings > div').forEach((x, i) => x.classList.toggle('due', i >= n));
  };
  return {
    el,
    update(s, view, progress) {
      const r = s.reports[s.reports.length - 1];
      const run = runInPlay(s, view);
      const stage = run?.stage ?? null;
      const choosing = stage === 'leaving' && Boolean(view.choosing);
      const morning = s.phase === 'day' && offering(s, view);
      const told = r !== undefined && s.phaseT >= reportWait(s, view) && (s.phase === 'dawn' || s.phase === 'won' || s.phase === 'lost');
      const ready = view.screen === 'play' && !waiting(s, view) && (morning || told);
      if (ready) {
        write = () => {
          // It stands beside the way on, which would let the night be: below it, a small window could hide it.
          const dream = told && run && canWake(run) ? sureButton('It was a dream', 'Press again to wake', () => actions.wake()).el : null;
          if (s.boons.length > 0) offer = offerSheet(s, actions, ...(dream ? [dream] : []));
          if (morning) return morningSheet(offer!);
          if (run && stage === 'over') return endSheet(run, progress, actions);
          if (run && stage === 'stop') return (stop = stopSheet(run, actions)).parts;
          if (run && choosing) return (fork = forkSheet(run, actions)).parts;
          if (run && stage === 'leaving') return (leaving = leavingSheet(run, run.accounts.at(-1)!, actions)).parts;
          if (run && s.phase === 'lost') return dreamSheet(s, r!, actions);
          if (s.phase === 'dawn' || run) return dawnSheet(s, run, r!, progress, actions, offer, dream);
          if (s.map.dealt) return (s.phase === 'won' ? challengeSheet : lostChallengeSheet)(s, progress, actions);
          return s.phase === 'won' ? wonSheet(s, progress, actions, (news = printNews(progress, openPrints))) : lostSheet(s, actions);
        };
        // The last dawn on a coast of a run is a dawn like the others.
        sheet.dataset['kind'] = choosing ? 'fork' : stage === 'coast' && s.phase === 'won' ? 'dawn' : stage === null || stage === 'coast' ? s.phase : stage;
        sheet.toggleAttribute('data-offer', run !== null && (s.boons.length > 0 || stage === 'stop'));
      }
      // Each sheet is known by what it reports: a night, a coast whose books are closed, or what comes after it.
      setSheet(!ready ? null : morning ? s.boons : stage === 'coast' || !run ? r : stage === 'stop' ? run.path : choosing ? run.ways : run.accounts.at(-1));
      visible(ready);
      offer?.update(view.choice ?? null);
      fork?.update(view.fork ?? null);
      stop?.update(view.answer ?? null);
      news?.update(progress);
      leaving?.update(view.count);
      if (!leaving) setCount(ready ? counted(s, view) : 0);
    },
  };
}
