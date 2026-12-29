import { heldButton } from './dom';
import { fakePage, happen, type Fake } from './testkit';

describe('a button that goes on for as long as it is held', () => {
  beforeEach(() => {
    fakePage();
    vi.stubGlobal('window', globalThis);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const make = (): { el: Fake; presses: () => number } => {
    let n = 0;
    return { el: heldButton('tool', () => { n++; }) as unknown as Fake, presses: () => n };
  };
  const down = { button: 0 };

  it('presses once for a tap, and once for a key', () => {
    const { el, presses } = make();
    happen(el, 'pointerdown', down);
    vi.advanceTimersByTime(120);
    happen(el, 'pointerup');
    happen(el, 'click', { detail: 1 });
    expect(presses()).toBe(1);
    happen(el, 'click', { detail: 0 });
    expect(presses()).toBe(2);
  });

  it('repeats while held, and letting go is not one more', () => {
    const { el, presses } = make();
    happen(el, 'pointerdown', down);
    vi.advanceTimersByTime(1000);
    const held = presses();
    expect(held).toBeGreaterThan(5);
    happen(el, 'pointerup');
    happen(el, 'click', { detail: 1 });
    vi.advanceTimersByTime(1000);
    expect(presses()).toBe(held);
    // The next tap counts again, even if the last press was let go of somewhere else.
    happen(el, 'pointerdown', down);
    vi.advanceTimersByTime(500);
    happen(el, 'pointerleave');
    const then = presses();
    happen(el, 'pointerdown', down);
    happen(el, 'pointerup');
    happen(el, 'click', { detail: 1 });
    expect(presses()).toBe(then + 1);
  });

  it('stops when its card is put away', () => {
    const { el, presses } = make();
    happen(el, 'pointerdown', down);
    (el as unknown as { offsetParent: null }).offsetParent = null;
    vi.advanceTimersByTime(1000);
    expect(presses()).toBe(0);
  });
});
