// The letters and the pages of the old log: one at a time as they are come by, and all of those
// that have been read together, to be read again.
import type { Actions } from '../app/view';
import { papersRead, type Paper } from '../app/story';
import { button, differ, h, showDialog, text, type Part } from './dom';

const words = (p: Paper): HTMLElement[] => {
  const paragraphs = p.text.map((t) => h('p', {}, t));
  return [h('p', { class: 'dated' }, `${p.kind === 'page' ? 'Fenn\'s log, ' : ''}${p.from}, ${p.date}`),
    ...(p.kind === 'letter' ? [h('p', {}, 'Dear Keeper,'), ...paragraphs, h('p', { class: 'signed' }, 'J. Pell')] : paragraphs)];
};

/** Long enough to be scrolled on a small window, so the keys must be able to reach it. */
const written = (name: string): HTMLElement => h('div', { class: 'written', tabindex: '0', role: 'group', 'aria-label': name });
const dialog = (name: string, ...parts: HTMLElement[]): HTMLElement =>
  // Paper is pale by night as well.
  h('div', { class: 'veil', 'data-plate': 'day' }, h('section', { class: 'paper dialog reading', role: 'dialog', 'aria-modal': 'true', 'aria-label': name }, ...parts));

export function createPaper(actions: Actions): Part {
  const title = h('h2', { tabindex: '-1' });
  const body = written('What it says');
  const go = button('primary', () => actions.putAway());
  const el = dialog('Something to read', title, body, go);
  const visible = showDialog(el, () => title);
  const setTitle = text(title);
  const setGo = text(go);
  const write = differ<Paper | null>((p) => {
    if (!p) return;
    const letter = p.kind === 'letter';
    setTitle(letter ? 'From the Harbour Office' : 'From the old log');
    setGo(letter ? 'Begin' : 'Go on');
    body.replaceChildren(...words(p));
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

export function createLetters(close: () => void, isOpen: () => boolean): Part {
  const body = written('Letters and log');
  const el = dialog('Letters and log', h('h2', { tabindex: '-1' }, 'Letters and log'), body, button('primary', close, 'Done'));
  const visible = showDialog(el, () => el.querySelector('h2')!);
  return {
    el,
    update(_s, _view, progress) {
      const open = isOpen();
      const opening = open && el.hidden;
      if (opening) body.replaceChildren(...papersRead(progress.told).map((p) => h('article', { 'data-kind': p.kind }, ...words(p))));
      visible(open);
      if (opening) body.scrollTop = 0;
    },
  };
}
