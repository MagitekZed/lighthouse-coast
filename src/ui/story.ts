// The letters and the pages of the old log. Each comes once, as what it is: a letter out of its
// envelope, or a leaf of the keeper's book. Afterwards they are kept in an album, a coast to a spread.
import type { Actions, Progress } from '../app/view';
import { letterFor, OFFICE, pageFor, papersRead, type Paper } from '../app/story';
import { CAMPAIGN } from '../game/maps';
import { button, differ, h, showDialog, svg, text, type Part } from './dom';
import { icon, leaf, stamp } from './dress';

const paragraphs = (p: Paper): HTMLElement[] => p.text.map((t) => h('p', {}, t));

/** A ring with the day in it, and the waves that keep a stamp from being used twice. */
const postmark = (date: string): HTMLElement => {
  const [day, month] = date.split(' ') as [string, string];
  return h('span', { class: 'postmark' }, svg('0 0 170 70', '<circle cx="35" cy="35" r="32"/><circle cx="35" cy="35" r="25"/>'
    + [14, 25, 36, 47, 58].map((y) => `<path d="M${y === 14 || y === 58 ? 64 : 69} ${y}q9 -7 18 0t18 0t18 0t18 0t18 0"/>`).join(''), 'rings'),
  h('span', {}, h('b', {}, day), month.slice(0, 3)));
};

/** Signed with the same pen every time. */
const signature = (): HTMLElement => h('p', { class: 'signed' }, h('span', { class: 'sr' }, 'J. Pell'), svg('0 0 150 52',
  '<path d="M13 13C21 6 32 7 29 15C26 25 22 40 14 43C6 45 4 36 14 31C22 27 30 26 37 24M42 34l1.6 .6M60 10C57 22 53 33 50 43M50 15C60 4 77 7 73 18C70 26 59 27 55 25M71 35C79 34 83 28 78 27C72 26 68 38 75 39C81 40 87 34 91 28C98 16 102 5 97 6C92 8 90 34 94 38C98 40 102 32 105 26C111 14 115 4 110 5C105 8 103 34 107 38C112 42 123 36 136 30M34 49C64 42 112 45 145 37"/>', 'pen'));

const letterSheet = (p: Paper): HTMLElement => h('article', { class: 'post', 'data-plate': 'day', 'aria-label': `Letter of ${p.date}` },
  h('div', { class: 'envelope', 'aria-hidden': 'true' },
    h('p', { class: 'address' }, 'To the Keeper', h('strong', {}, pageFor(p.coast)!.from)), h('span', { class: 'stamp' }, stamp(p.coast)), postmark(p.date)),
  h('div', { class: p.from === OFFICE ? 'letter' : 'letter own' },
    h('header', {}, ...(p.from === OFFICE ? [icon('allHome'), h('strong', {}, p.from)] : []), h('span', { class: 'dated' }, p.date)),
    h('p', {}, 'Dear Keeper,'), ...paragraphs(p), signature()));

const field = (name: string, value: string): HTMLElement => h('div', {}, h('dt', {}, name), h('dd', {}, value));
const logLeaf = (p: Paper): HTMLElement => h('article', { class: 'log', 'data-plate': 'day', 'aria-label': `Fenn's log, ${p.from}` },
  h('header', {}, h('strong', {}, 'Keeper\'s log'), h('dl', {}, field('Station', p.from), field('Keeper', 'E. Fenn'), field('Date', p.date))),
  h('div', { class: 'drawing' }, leaf(p.coast)),
  h('div', { class: 'entry' }, ...paragraphs(p)));

/** Long enough to be scrolled on a small window, so the keys must be able to reach it. */
const written = (name: string): HTMLElement => h('div', { class: 'written', tabindex: '0', role: 'group', 'aria-label': name });
// Paper is pale by night as well; what it lies on is dark by day.
const dialog = (cls: 'arriving' | 'album', name: string, ...parts: HTMLElement[]): HTMLElement =>
  h('div', { class: 'veil', 'data-plate': 'night' }, h('section', { class: `reading ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': name }, ...parts));

export function createPaper(actions: Actions): Part {
  // The paper says what it is to whoever sees it.
  const title = h('h2', { class: 'sr', tabindex: '-1' });
  const body = written('What it says');
  const go = button('primary', () => actions.putAway());
  const el = dialog('arriving', 'Something to read', title, body, go);
  const visible = showDialog(el, () => title);
  const setTitle = text(title);
  const setGo = text(go);
  const write = differ<Paper | null>((p) => {
    // Nothing is left behind: two copies of a drawing on the page would mix up what each refers to.
    if (!p) return body.replaceChildren();
    const letter = p.kind === 'letter';
    setTitle(!letter ? 'From the old log' : p.from === OFFICE ? `From the ${OFFICE}` : `From ${p.from}`);
    setGo(letter ? 'Begin' : 'Go on');
    body.replaceChildren(letter ? letterSheet(p) : logLeaf(p));
    // One may follow another without the panel ever closing.
    body.scrollTop = 0;
    title.focus();
  });
  return {
    el,
    update(_s, { reading = null }) {
      visible(reading !== null);
      write(reading);
    },
  };
}

export interface Album extends Part {
  /** To the coast before this one or after it, -1 or 1. */
  turn(by: number): void;
}

/** What has been read, a coast at a time: the letter that came before it, and the page that was left there. */
export function createLetters(close: () => void, isOpen: () => boolean): Album {
  let told: Progress['told'] = [];
  let at = 0;
  const has = (i: number): boolean => papersRead(told).some((p) => p.coast === CAMPAIGN[i]!.id);
  /** The nearest coast that way with something to read; there may be gaps. */
  const beyond = (by: number): number | null => {
    for (let i = at + by; i >= 0 && i < CAMPAIGN.length; i += by) if (has(i)) return i;
    return null;
  };
  const title = h('h2', { tabindex: '-1' });
  const turned = h('p', { class: 'sr', 'aria-live': 'polite' });
  const body = written('Letters and log');
  const tabs = CAMPAIGN.map((m, i) => {
    const b = button('tab', () => open(i), h('span', {}, String(i + 1)));
    b.setAttribute('aria-label', `${i + 1}. ${m.name}`);
    return b;
  });
  const back = button('plain', () => turn(-1), icon('tide'), 'Previous');
  const on = button('plain', () => turn(1), 'Next', icon('tide'));
  const el = dialog('album', 'Letters and log', h('header', {}, title, h('nav', { 'aria-label': 'Coasts' }, ...tabs), turned), body,
    h('div', { class: 'leafing' }, back, button('primary', close, 'Done'), on));
  const visible = showDialog(el, () => title);
  const open = (i: number): void => {
    at = i;
    const { id, name } = CAMPAIGN[i]!;
    const [letter, page] = [letterFor(id), pageFor(id)].map((p) => (p && told.includes(p.id) ? p : null));
    title.replaceChildren(name);
    body.replaceChildren(h('div', { class: 'spread' },
      letter ? letterSheet(letter) : h('p', { class: 'nothing' }, icon('lamp'), `Open ${name} to read the letter that came for it.`),
      page ? logLeaf(page) : h('p', { class: 'nothing' }, icon('lamp'), `Keep ${name} to find the page that was left there.`)));
    body.scrollTop = 0;
    tabs.forEach((b, k) => { b.disabled = !has(k); b.setAttribute('aria-current', String(k === i)); });
    const held = document.activeElement;
    back.disabled = beyond(-1) === null;
    on.disabled = beyond(1) === null;
    // A button that shuts under the finger must not drop the focus out of the album.
    if ((held === back && back.disabled) || (held === on && on.disabled)) title.focus();
  };
  const turn = (by: number): void => {
    const to = beyond(by);
    if (to === null) return;
    open(to);
    turned.textContent = CAMPAIGN[to]!.name;
  };
  return {
    el,
    turn,
    update(_s, _view, progress) {
      const now = isOpen();
      if (now && el.hidden) {
        told = progress.told;
        turned.textContent = '';
        open(Math.max(0, ...CAMPAIGN.map((_, i) => (has(i) ? i : 0))));
      }
      if (!now && !el.hidden) body.replaceChildren();
      visible(now);
    },
  };
}
