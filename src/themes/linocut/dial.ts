// The watch dial, cut from one round block.
import { TAU } from '../../game/tuning';
import { at } from '../../ui/dial';

const petal = (a: number, r: number): string =>
  `<path d="M0 0L${at(a - TAU / 16, 13)}L${at(a, r)}Z" class="petal"/><path d="M0 0L${at(a + TAU / 16, 13)}L${at(a, r)}Z" class="petal-line"/>`;
const wedge = (a: number, r0: number, r1: number, half: number): string =>
  `<path class="grad" d="M${at(a, r0)}L${at(a - half, r1)}L${at(a + half, r1)}Z"/>`;
/** A circle as a knife leaves it: many short flats. */
const flats = (r: number, seed: number, cls: string, dx = 0, dy = 0): string => `<path class="${cls}" d="M${Array.from({ length: 30 }, (_, k) => {
  const q = r + Math.sin(k * 12.9 + seed) * 0.9;
  const a = (k / 30) * TAU;
  return `${(Math.cos(a) * q + dx).toFixed(1)} ${(Math.sin(a) * q + dy).toFixed(1)}`;
}).join('L')}Z"/>`;

export const FACE = `
  ${flats(78, 1, 'slip', 4, 4)}${flats(78, 2, 'rim')}<circle r="71" class="through" pathLength="1" transform="rotate(-90)"/><g class="arrivals"></g>${flats(64, 3, 'paper-disc')}
  ${Array.from({ length: 16 }, (_, k) => wedge((k * TAU) / 16, k % 2 === 0 ? 47 : 53, 60, 0.035)).join('')}
  ${[1, 3, 5, 7].map((k) => petal((k * TAU) / 8, 27)).join('')}${[0, 2, 4, 6].map((k) => petal((k * TAU) / 8, 40)).join('')}
  <g class="hours"></g><g class="lamps"></g>
  <g class="hand"><path d="M-4 14L-3 -36L-10 -36L0 -61L10 -36L3 -36L4 14Z"/><circle r="6"/></g>`;
