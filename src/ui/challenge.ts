// Challenge mode in words and pictures: what it is, before the first one, and how one ended.
import type { Actions, Progress } from '../app/view';
import { challengeId, coastOf } from '../game/deal';
import type { Session } from '../game/session';
import type { MapDef } from '../game/types';
import { button, differ, h, showDialog, text, type Part } from './dom';
import { icon, type IconName } from './dress';
import { badgeLines, BADGES, CHALLENGE_TERMS, hadBadges, plural } from './words';

/** The note that says a keeper has read what a challenge is. */
export const BRIEFED = 'challenge';

/** Marks or badges in a row, those not earned yet in outline. */
export function tokens(kind: 'marks' | 'badges', all: readonly { icon: IconName; name: string }[], earned: readonly string[]): HTMLElement {
  const got = all.filter((t) => earned.includes(t.icon));
  const label = got.length > 0 ? `${kind === 'marks' ? 'Marks' : 'Badges'}: ${got.map((t) => t.name).join(', ')}` : `No ${kind} yet`;
  return h('span', { class: 'marks', role: 'img', 'aria-label': label }, ...all.map((t) => icon(t.icon, got.includes(t) ? 'icon' : 'icon unearned')));
}
export const badges = (earned: readonly string[]): HTMLElement => tokens('badges', BADGES, earned);

export function createBriefing(actions: Actions, close: () => void, which: () => MapDef | null): Part {
  const title = h('h2', { tabindex: '-1' }, 'Challenge');
  const asks = h('p', { class: 'sentence' });
  const setAsks = text(asks);
  let map: MapDef | null = null;
  const go = button('primary', () => {
    const coast = map;
    close();
    actions.tell(BRIEFED);
    if (coast) actions.playChallenge(coast);
  }, 'Take it on');
  const el = h('div', { class: 'veil', 'data-plate': 'day' }, h('section', { class: 'paper dialog briefing', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'What a challenge is' },
    title, asks,
    h('ul', { class: 'terms' }, ...CHALLENGE_TERMS.map((t) => h('li', {}, t))),
    h('ul', { class: 'marks-won' },
      ...(['Keep the coast', 'Keep it with no ship lost and no night played twice'] as const).map((means, i) => {
        const b = BADGES[i]!;
        return h('li', { class: 'earned' }, icon(b.icon), h('span', {}, h('strong', {}, b.name), h('span', {}, means)));
      })),
    h('div', { class: 'pair' }, go, button('plain', close, 'Not now'))));
  const visible = showDialog(el, () => title);
  const ask = differ<MapDef | null>((m) => {
    if (m) setAsks(`You have kept ${m.name}. Can you keep it by eye?`);
  });
  return {
    el,
    update() {
      map = which();
      ask(map);
      visible(map !== null);
    },
  };
}

const standings = (s: Readonly<Session>, progress: Readonly<Progress>): HTMLElement =>
  h('ul', { class: 'marks-won badges' }, ...badgeLines(s, hadBadges(s, progress)).map((b) =>
    h('li', { class: b.owned ? 'earned' : '' }, icon(b.icon), h('span', {}, h('strong', {}, b.name), h('span', {}, b.means)), h('em', {}, b.so))));

/** The end of a challenge. The campaign's marks and what comes next on it have no place here. */
export function challengeSheet(s: Readonly<Session>, progress: Readonly<Progress>, actions: Actions): HTMLElement[] {
  // Whoever has both badges has nothing more to win here.
  const done = hadBadges(s, progress)?.clean;
  const ways = (['primary', 'plain'] as const).map((cls, i) => (Boolean(done) === (i === 0)
    ? button(cls, () => actions.openCharts(), 'Charts') : button(cls, () => actions.restartCoast(), 'A new deal')));
  return [
    h('h2', { tabindex: '-1' }, `${s.map.name} is kept`),
    h('p', { class: 'sentence' }, `${plural(s.reports.reduce((n, r) => n + r.home, 0), 'ship')} came home by your light, and the chart never told you where to shine it.`),
    standings(s, progress),
    h('div', { class: 'pair' }, ...ways),
  ];
}

export const lostChallengeSheet = (s: Readonly<Session>, progress: Readonly<Progress>, actions: Actions): HTMLElement[] => [
  h('h2', { tabindex: '-1' }, 'The last lantern is out'),
  h('p', { class: 'sentence' }, `${plural(s.reports.reduce((n, r) => n + r.lost, 0), 'ship')} foundered here, and each one put out a lantern.`),
  standings(s, progress),
  button('primary', () => actions.retryNight(), 'Try this night again'),
  h('div', { class: 'pair' }, button('plain', () => actions.restartCoast(), 'A new deal'), button('plain', () => actions.openCharts(), 'Charts')),
];

/** On the campaign's own sheet, until the challenge has been taken up. */
export function dareNews({ map }: Readonly<Session>, { challenges, underway }: Readonly<Progress>): HTMLElement[] {
  const coast = coastOf(map);
  if (challenges[coast]?.kept || underway[challengeId(coast)]) return [];
  return [h('p', { class: 'dare-news' }, icon('byEye'), 'Its challenge is open now. You will find it with the charts.')];
}
