// A night that changes part-way, laid out as a strip under the forecast: all of it, or one part at a time, and what holds in that.
import { partIndex, type Actions, type View } from '../app/view';
import type { Forecast } from '../game/forecast';
import { lastLight } from '../game/hours';
import { withOneMore, type Session } from '../game/session';
import type { Building } from '../game/types';
import { attr, button, differ, h, show, text, type Part } from './dom';
import { icon } from './dress';
import { isRisky, partCost, partName, partText } from './tonight';

/** Tonight as the chart shows it: with whatever is in hand built, and what then stands. */
function planned(s: Readonly<Session>, { ghost: g }: Readonly<View>): { forecast: Forecast; built: readonly Building[] } {
  return g?.forecast ? { forecast: g.forecast, built: withOneMore(s, g.kind, g.cell, g.facing, g.quote) } : { forecast: s.forecast, built: s.buildings };
}

/** The part of the night on show and what it would cost, for where the strip itself has made way for a card. Empty while all of the night is shown. */
export function chosenText(s: Readonly<Session>, view: Readonly<View>): string {
  const { forecast: f, built } = planned(s, view);
  const i = partIndex(f, view);
  const cost = i === null ? '' : partCost(f, i);
  if (i === null || cost === '') return '';
  const [name, of] = partName(f, i, built, s.def);
  // Where a lamp burns again, the first and the last part have as many of them, so there it is told by its place.
  const called = s.def.last === 'storm' ? name : f.parts.at(-1)!.hour.failing.size > 0 ? `With ${name}${of}` : `${['First', 'Middle'][i] ?? 'Last'} part`;
  return `${called}: ${cost.charAt(0).toLowerCase()}${cost.slice(1)}`;
}

export interface Strip extends Part {
  /** Take the room it needs on a night that changes, for as long as the panels are measured. */
  stretch(full: boolean): void;
}
/** A figure and the word after it need this much, in css pixels. Where one part has less, a small lamp stands beside the figure in all of them. */
const WORDS = 66;

type Say = (v: string) => void;
export function createStrip(actions: Actions): Strip {
  const all = button('part all', () => actions.showPart(null), 'All night');
  const bar = h('div', { class: 'parts' });
  const holds = h('span');
  const cost = h('strong');
  const el = h('div', { class: 'hours', role: 'group', 'aria-label': 'Parts of the night' }, all, bar, h('p', { class: 'holds', 'aria-live': 'polite' }, holds, ' ', cost));
  const visible = show(el);
  const setHolds = text(holds);
  const setCost = text(cost);
  const setWarning = attr(cost, 'data-warning');
  const pressAll = attr(all, 'aria-pressed');
  let parts: { readonly el: HTMLElement; readonly label: Say; readonly name: Say; readonly of: Say; readonly counts: Say; readonly pressed: Say; readonly warning: Say }[] = [];
  const setTight = attr(bar, 'data-tight');
  const fit = (): void => { if (bar.clientWidth > 0) setTight(String(parts.some((p) => p.el.offsetWidth < WORDS))); };
  new ResizeObserver(fit).observe(bar);
  /** The keyboard was on a part that has just been taken away. */
  let bereft = false;
  // Made again only when the night falls into other parts, so whoever goes along it by keyboard keeps their place.
  const lay = differ<string>((v) => {
    const wide = v.split(' ').filter(Boolean);
    bereft = bar.contains(document.activeElement);
    parts = [];
    bar.replaceChildren(...wide.map((w, i) => {
      const name = h('span');
      const of = h('span', { class: 'of' });
      const b = button('part', () => actions.showPart(i), name, icon('lamp'), of);
      b.style.flexGrow = w;
      parts.push({ el: b, label: attr(b, 'aria-label'), name: text(name), of: text(of), counts: attr(b, 'data-counts'), pressed: attr(b, 'aria-pressed'), warning: attr(b, 'data-warning') });
      return b;
    }));
    fit();
  });
  let was: readonly unknown[] = [];
  return {
    el,
    stretch(full) { el.hidden = full ? false : parts.length === 0; },
    update(s, view) {
      const f = view.ghost?.forecast ?? s.forecast;
      const shown = partIndex(f, view);
      visible(f.parts.length > 0);
      const now = [f, shown, s.def];
      if (now.every((x, i) => x === was[i])) return;
      was = now;
      const end = lastLight(s.def);
      lay(f.parts.map((p) => ((Math.min(p.to, end) - p.hour.from) / end).toFixed(3)).join(' '));
      if (f.parts.length === 0) return;
      const { built } = planned(s, view);
      pressAll(String(shown === null));
      parts.forEach((p, i) => {
        const [name, of] = partName(f, i, built, s.def);
        p.name(name);
        p.of(of);
        p.counts(String(of !== ''));
        p.label([partText(f, i, built, s.def), partCost(f, i)].filter(Boolean).join(' '));
        p.pressed(String(shown === i));
        p.warning(String(isRisky(f, i)));
      });
      if (bereft) (shown === null ? all : parts[shown]!.el).focus({ preventScroll: true });
      bereft = false;
      setHolds(partText(f, shown, built, s.def));
      setCost(shown === null || f.ships === 0 ? '' : `${partCost(f, shown)}.`);
      setWarning(String(shown !== null && isRisky(f, shown)));
    },
  };
}
