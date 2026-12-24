// Loads a theme for a harness, which has no controller to do it.
import { FIRST_PRINT, PRINTS, type PrintId } from '../src/themes/prints';
import type { Theme } from '../src/themes/theme';

const asked = (): PrintId => PRINTS.find((p) => p.id === new URLSearchParams(location.search).get('print'))?.id ?? FIRST_PRINT;

export function wearing(apply: (theme: Theme) => void): (id?: PrintId) => Promise<void> {
  let old: HTMLStyleElement | null = null;
  return async (id = asked()) => {
    const theme = await PRINTS.find((p) => p.id === id)!.load();
    const style = document.createElement('style');
    style.textContent = theme.css;
    document.head.append(style);
    await theme.ready();
    apply(theme);
    old?.remove();
    old = style;
  };
}
