// Just enough of a page to build a piece of the interface on, and to read back every letter of it.
import { vi } from 'vitest';

class Fake {
  readonly attrs = new Map<string, string>();
  readonly style: Record<string, string> = {};
  readonly children: (Fake | string)[] = [];
  readonly heard: Record<string, ((e: unknown) => void)[]> = {};
  inner = '';
  hidden = false;
  constructor(readonly tag: string) {}
  readonly dataset = new Proxy({} as Record<string, string>, {
    get: (_, k: string) => this.attrs.get(`data-${k}`),
    set: (_, k: string, v: string) => { this.attrs.set(`data-${k}`, v); return true; },
  });
  readonly classList = {
    add: (c: string) => { this.classList.toggle(c, true); },
    contains: (c: string) => (this.attrs.get('class') ?? '').split(' ').includes(c),
    toggle: (c: string, on: boolean) => {
      const rest = (this.attrs.get('class') ?? '').split(' ').filter((x) => x && x !== c);
      this.attrs.set('class', [...rest, ...(on ? [c] : [])].join(' '));
    },
  };
  setAttribute(k: string, v: string): void { this.attrs.set(k, v); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  append(...all: (Fake | string)[]): void { this.children.push(...all); }
  replaceChildren(...all: (Fake | string)[]): void {
    const page = document as unknown as { activeElement: Fake | null };
    // As in a browser, what is taken off the page loses focus.
    if (page.activeElement && this.contains(page.activeElement) && page.activeElement !== this) page.activeElement = null;
    this.children.splice(0, this.children.length, ...all);
  }
  contains(x: unknown): boolean { return x === this || this.children.some((c) => typeof c !== 'string' && c.contains(x)); }
  focus(): void { (document as unknown as { activeElement: Fake | null }).activeElement = this; }
  addEventListener(type: string, f: (e: unknown) => void): void { (this.heard[type] ??= []).push(f); }
  matches(): boolean { return true; }
  blur(): void {}
  set innerHTML(v: string) { this.inner = v; }
  get outerHTML(): string {
    const style = Object.entries(this.style).map(([k, v]) => `${k}:${v}`).join(';');
    const said = [...this.attrs, ...(style ? [['style', style]] : [])].map(([k, v]) => ` ${k}="${v}"`).join('');
    return `<${this.tag}${said}>${this.inner}${this.children.map((c) => (typeof c === 'string' ? c : c.outerHTML)).join('')}</${this.tag}>`;
  }
}
export type { Fake };

/** Stand it in for the browser's. `vi.unstubAllGlobals()` takes it away again. */
export function fakePage(): void {
  vi.stubGlobal('document', { activeElement: null, createElement: (tag: string) => new Fake(tag), createElementNS: (_: string, tag: string) => new Fake(tag) });
  vi.stubGlobal('HTMLElement', Fake);
  vi.stubGlobal('ResizeObserver', class { observe(): void {} });
}
/** Every element of a piece that passes, itself included. */
export const within = (el: Element, test: (x: Fake) => boolean): Fake[] => {
  const all = (x: Fake): Fake[] => [x, ...x.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))];
  return all(el as unknown as Fake).filter(test);
};
/** Have something happen to one. */
export const happen = (x: Fake, type: string, e: object = {}): void => x.heard[type]?.forEach((f) => f(e));
