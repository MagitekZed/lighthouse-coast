// The prints: every way the coast can be drawn, hung side by side. One still to be earned
// hangs in the dark, where a single lamp passes over it now and then. A new print is a new
// entry in src/themes/prints.ts; nothing here knows any of them by name.
import type { Actions, Progress } from '../app/view';
import { FIRST_PRINT, PRINTS, type PrintInfo } from '../themes/prints';
import { attr, button, differ, h, showDialog, svg, text, type Part } from './dom';

/** Earned, but the player has not seen the night lift off it yet. */
export const waitingPrints = (progress: Readonly<Progress>): PrintInfo[] =>
  PRINTS.filter((p) => p.id !== FIRST_PRINT && p.earned(progress) && !progress.printsSeen?.includes(p.id));

/** `lifting` is the one time the lamp's beam opens until the whole picture is lit. */
export type PrintLight = 'dark' | 'lifting' | 'day';

export function framed(p: PrintInfo): { el: HTMLElement; light: (v: PrintLight) => void } {
  const layer = (art: string, cls: string): SVGSVGElement => svg('0 0 160 90', art, cls);
  const el = h('span', { class: 'frame' },
    h('span', { class: 'picture' }, layer(p.scrap.night, 'unlit'), layer(p.scrap.day, 'lit'), h('i', { class: 'lamp' })));
  return { el, light: attr(el, 'data-light') };
}

export function createPrints(actions: Actions, close: () => void, isOpen: () => boolean): Part {
  const choices = PRINTS.map((p) => {
    const frame = framed(p);
    const name = h('strong');
    const state = h('small');
    const c = { p, frame, el: button('print', () => { if (c.earned) actions.setSettings({ print: p.id }); }, frame.el, name, state), earned: false, fresh: false, lifting: false };
    frame.el.addEventListener('animationend', () => { c.lifting = false; });
    const setEarned = differ<boolean>((v) => {
      name.textContent = v ? p.name : 'Locked print';
      name.classList.toggle('sr', !v);
      if (v) c.el.removeAttribute('aria-disabled');
      else c.el.setAttribute('aria-disabled', 'true');
    });
    const setWorn = differ<string>((v) => {
      if (v) c.el.setAttribute('aria-pressed', v);
      else c.el.removeAttribute('aria-pressed');
    });
    return Object.assign(c, { setEarned, setWorn, setState: text(state) });
  });
  const el = h('div', { class: 'veil clear' },
    h('section', { class: 'paper dialog gallery', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Prints' },
      h('h2', {}, 'Prints'), h('p', { class: 'sentence' }, 'Choose how the coast is drawn.'),
      h('ul', { class: 'prints', role: 'list' }, ...choices.map((c) => h('li', {}, c.el))),
      button('primary', close, 'Done')));
  const visible = showDialog(el, () => (choices.find((c) => c.lifting) ?? choices.find((c) => c.el.getAttribute('aria-pressed') === 'true') ?? choices[0]!).el);
  return {
    el,
    update(_s, view, progress) {
      if (!isOpen()) {
        for (const c of choices) c.lifting = c.fresh = false;
        visible(false);
        return;
      }
      for (const p of waitingPrints(progress)) {
        const c = choices.find((x) => x.p === p)!;
        c.lifting = c.fresh = true;
        actions.seePrint(p.id);
      }
      for (const c of choices) {
        c.earned = c.p.earned(progress);
        c.setEarned(c.earned);
        c.setWorn(c.earned ? String(c.p.id === view.print) : '');
        c.setState(!c.earned ? c.p.earn : c.p.id === view.print ? 'In use' : c.fresh ? 'New' : '');
        c.frame.light(!c.earned ? 'dark' : c.lifting ? 'lifting' : 'day');
      }
      visible(true);
    },
  };
}
