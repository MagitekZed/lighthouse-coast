// The little DOM layer the UI is built from. Everything is created once and then
// changed through `differ`, so an idle frame costs no DOM work at all.
import type { Progress, View } from '../app/view';
import type { Session } from '../game/session';

export interface Part {
  readonly el: HTMLElement | SVGElement;
  update(session: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): void;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Readonly<Record<string, string>> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** Trusted markup only: icons and drawings made in code. */
export function svg(viewBox: string, inner: string, cls = 'icon'): SVGSVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = inner;
  return el;
}

export function button(cls: string, press: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  const b = h('button', { type: 'button', class: cls }, ...children);
  b.addEventListener('click', (e) => {
    press();
    // A mouse press must not leave focus behind, or the next Space presses it again.
    if (e.detail > 0) b.blur();
  });
  return b;
}

/** Seconds a button is held before it presses itself again, and between those presses. */
const HELD = { first: 0.35, next: 0.07 };
/** A button that goes on pressing for as long as it is held down. */
export function heldButton(cls: string, press: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  let timer = 0;
  let again = false;
  const b = button(cls, () => {
    // Letting go of a long press is not one more press.
    if (!again) press();
    again = false;
  }, ...children);
  const stop = (): void => clearTimeout(timer);
  const go = (): void => {
    // The card may have been put away under the finger.
    if (b.offsetParent === null) return;
    again = true;
    press();
    timer = window.setTimeout(go, HELD.next * 1000);
  };
  b.addEventListener('pointerdown', (e) => {
    stop();
    again = false;
    if (e.button === 0) timer = window.setTimeout(go, HELD.first * 1000);
  });
  for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, stop);
  // What a long press brings up on a phone.
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return b;
}

/** A button that has to be pressed twice: the first press only asks. A double click is still one press. */
export function sureButton(label: string, asks: string, press: () => void): { el: HTMLButtonElement; reset: () => void } {
  const el = h('button', { type: 'button', class: 'plain' });
  let sure = false;
  const elsewhere = (e: PointerEvent): void => { if (!(e.target instanceof Node && el.contains(e.target))) ask(false); };
  const ask = differ<boolean>((v) => {
    sure = v;
    // Neither leaving nor losing focus can be counted on where there is only a finger.
    if (v) window.addEventListener('pointerdown', elsewhere, true);
    else window.removeEventListener('pointerdown', elsewhere, true);
    el.textContent = v ? asks : label;
    el.classList.toggle('warn', v);
  });
  const reset = (): void => ask(false);
  reset();
  el.addEventListener('click', (e) => {
    if (e.detail > 1) return;
    if (sure) press();
    else ask(true);
  });
  // A key held down would ask and answer in one.
  el.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });
  el.addEventListener('blur', () => { if (!el.matches(':hover')) reset(); });
  // A finger leaves whenever it lifts, which is before its press has counted.
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') reset(); });
  return { el, reset };
}

/** Runs `apply` only when the value differs from last time. */
export function differ<T>(apply: (v: T) => void): (v: T) => void {
  let last: T | undefined;
  let fresh = true;
  return (v) => {
    if (!fresh && Object.is(v, last)) return;
    fresh = false;
    last = v;
    apply(v);
  };
}

export const text = (el: Element): ((v: string) => void) => differ((v) => { el.textContent = v; });
export const attr = (el: Element, name: string): ((v: string) => void) => differ((v) => el.setAttribute(name, v));
export const show = (el: HTMLElement): ((v: boolean) => void) => differ((v) => { el.hidden = !v; });

/** Like `show`, but moves focus in on opening and hands it back on closing. */
export function showDialog(el: HTMLElement, first: () => HTMLElement): (v: boolean) => void {
  let back: Element | null = null;
  let open = false;
  el.hidden = true;
  return differ((v) => {
    el.hidden = !v;
    if (v) {
      back = document.activeElement;
      first().focus();
    } else if (open && back instanceof HTMLElement) {
      const now = document.activeElement;
      if (now === document.body || el.contains(now)) back.focus();
    }
    open = v;
  });
}
