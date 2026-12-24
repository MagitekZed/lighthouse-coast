// Changes the print the whole game is drawn in: loads a theme, waits for its lettering, then
// hands it to the chart, the panels and the page in one go, so no frame shows two at once.
import { PRINTS, type PrintId } from '../themes/prints';
import type { IRenderer, IUi } from './view';

export class Dresser {
  private worn: { id: PrintId; style: HTMLStyleElement } | null = null;
  private wanted: PrintId | null = null;

  /** What the game is really drawn in, whatever was asked for. */
  get wearing(): PrintId | null { return this.worn?.id ?? null; }

  constructor(private readonly renderer: IRenderer, private readonly ui: IUi) {}

  /** Resolves once it is worn, or a later choice has overtaken it. Rejects, changing nothing, if it cannot be loaded. */
  async wear(id: PrintId): Promise<void> {
    this.wanted = id;
    if (this.worn?.id === id) return;
    const theme = await PRINTS.find((p) => p.id === id)!.load();
    if (this.overtaken(id)) return;
    const style = document.createElement('style');
    style.textContent = theme.css;
    document.head.append(style); // before the lettering, which it declares
    await theme.ready();
    // Shaders made while the browser has lost its graphics come out blank and stay so.
    await this.renderer.ready();
    if (this.overtaken(id)) return style.remove();
    this.renderer.wear(theme);
    this.ui.wear(theme);
    for (const el of [document.documentElement, document.body]) el.style.background = theme.ground;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.ground);
    this.worn?.style.remove();
    this.worn = { id, style };
  }

  /** Another choice came in while this one was loading, or the same one twice and the first has landed. */
  private overtaken(id: PrintId): boolean {
    return this.wanted !== id || this.worn?.id === id;
  }
}
