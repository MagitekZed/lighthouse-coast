// A theme is one way of printing the whole game: the chart, the panels over it, and the
// colour behind both. It never says what is on screen, where it sits or what it reads:
// that is shared, so a new screen is built once. Themes read the simulation; the
// simulation knows nothing of them.
import type { Bench, Print } from '../render/print';
import type { Dress } from '../ui/dress';
import type { PrintId } from './prints';

export interface Theme {
  readonly id: PrintId;
  /** Page colour behind the canvas. */
  readonly ground: string;
  /** Fonts and panels: see `scoped`. It is on the page only while the theme is worn. */
  readonly css: string;
  /** Settles once the theme's lettering can be drawn. */
  ready(): Promise<unknown>;
  print(bench: Bench): Print;
  readonly dress: Dress;
}

/** Loads faces declared in a theme's css. Missing ones fall back: the game plays on. */
export const loadFaces = (...faces: readonly string[]): Promise<unknown> =>
  Promise.all(faces.map((f) => document.fonts.load(`${f} 20px "Alegreya Sans"`, 'Aa1').catch(() => [])));

/** Holds panel rules to the interface root while it wears this theme, at no cost in specificity. */
export const scoped = (id: PrintId, css: string): string => css.replace(/\.lc-ui(?![\w-])/g, `.lc-ui:where([data-theme='${id}'])`);
