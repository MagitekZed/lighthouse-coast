// The watch dial as a compass-rose clock.
import { TAU } from '../../game/tuning';
import { at, spoke } from '../../ui/dial';

const petal = (a: number, r: number): string =>
  `<path d="M0 0L${at(a - TAU / 16, 11)}L${at(a, r)}Z" class="petal"/><path d="M0 0L${at(a + TAU / 16, 11)}L${at(a, r)}Z" class="petal-line"/>`;

export const FACE = `
  <circle r="78" class="paper-disc"/><circle r="78" class="rule"/><circle r="64" class="hair"/>
  ${[1, 3, 5, 7].map((k) => petal((k * TAU) / 8, 24)).join('')}${[0, 2, 4, 6].map((k) => petal((k * TAU) / 8, 34)).join('')}
  ${Array.from({ length: 32 }, (_, k) => spoke((k * TAU) / 32, k % 4 === 0 ? 56 : 60, 64, 'grad')).join('')}
  <g class="arrivals"></g><circle r="71" class="through" pathLength="1" transform="rotate(-90)"/>
  <g class="hours"></g><g class="lamps"></g>
  <g class="hand"><path d="M0 9V-54"/><path d="M0 -62L4.5 -50H-4.5Z" class="tip"/><circle r="4" class="tip"/></g>`;
