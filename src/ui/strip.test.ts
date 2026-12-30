import { vi } from 'vitest';
import type { Actions, Progress, View } from '../app/view';
import { newSession, place, remove, type Session } from '../game/session';
import { at, coast } from '../game/testkit';
import { chosenText, createStrip } from './strip';
import { fakePage, within, type Fake } from './testkit';

beforeEach(fakePage);
afterEach(() => { vi.unstubAllGlobals(); });

const focused = (): Fake | null => document.activeElement as unknown as Fake | null;
/** The last night of a watch on a coast with lamps here, shown one part at a time. */
const evening = (lamps: number): { s: Session; view: View; show: () => void; parts: () => Fake[]; all: Fake } => {
  const map = coast({ startOil: 400 });
  const s = newSession({ ...map, nights: map.nights.map((n) => ({ ...n, last: 'dark' as const })) }, 1);
  for (let k = 0; k < lamps; k++) place(s, 'lamp', at(8 + k * 7, 6));
  const view = { ghost: null, part: null } as unknown as View;
  const strip = createStrip({ showPart: (part) => { view.part = part; } } as Actions);
  const show = (): void => strip.update(s, view, {} as Progress);
  const parts = (): Fake[] => within(strip.el, (x) => x.classList.contains('part') && !x.classList.contains('all'));
  show();
  return { s, view, show, parts, all: within(strip.el, (x) => x.classList.contains('all'))[0]! };
};
const pressed = (all: readonly Fake[]): boolean[] => all.map((x) => x.getAttribute('aria-pressed') === 'true');

it('gives the keyboard back to the part on show when the night falls into others', () => {
  const { s, view, show, parts } = evening(4);
  expect(parts()).toHaveLength(4);
  view.part = -1;
  show();
  expect(pressed(parts())).toEqual([false, false, false, true]);
  parts()[3]!.focus();
  remove(s, s.buildings[0]!.id);
  show();
  expect(pressed(parts())).toEqual([false, false, true]);
  expect(focused()).toBe(parts()[2]);
});

it('gives it to the whole night where no part is on show, and takes it from nowhere else', () => {
  const { s, show, parts, all } = evening(4);
  parts()[1]!.focus();
  remove(s, s.buildings[0]!.id);
  show();
  expect(focused()).toBe(all);
  const other = document.createElement('button');
  other.focus();
  remove(s, s.buildings[0]!.id);
  show();
  expect(parts()).toHaveLength(2);
  expect(focused()).toBe(other);
});

it('says of the part on show what it is and what it costs, and nothing while all of the night is', () => {
  const { s, view } = evening(3);
  expect(chosenText(s, view)).toBe('');
  view.part = 1;
  expect(chosenText(s, view)).toMatch(/^With 2 lamps: (no trouble|one ship may need your hand|\d+ ships? in trouble)$/);
  view.part = -1;
  expect(chosenText(s, view)).toMatch(/^With 1 lamp: /);
  // An only lamp burns low for a while: before and after that there is as much light.
  const one = evening(1);
  const said = [0, 1, 2].map((part) => { one.view.part = part; return chosenText(one.s, one.view).split(':')[0]; });
  expect(said).toEqual(['First part', 'Middle part', 'Last part']);
});
