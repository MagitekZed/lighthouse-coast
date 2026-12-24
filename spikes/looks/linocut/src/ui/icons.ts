// Chart symbols, drawn on a 32 unit square. Ink is currentColor; magenta is the light.
import { svg } from './dom';

const P = 'var(--paper)';
const RED = 'var(--flame)';
const HOT = 'var(--colza)';
const ink = (d: string, w = 3.2): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="miter"/>`;
const solid = (d: string, fill = 'currentColor'): string => `<path d="${d}" fill="${fill}"/>`;

const ICONS = {
  lamp: solid('M16 9L30 1L31 7ZM16 11L31 11L30 16ZM14 6L19 0L22 3Z', HOT) + solid('M7 30L9 13H7V10H8L8 5L12 1L16 5V10H17V13H15L17 30Z') + solid('M9.4 28L10.2 21L14 20L14.6 28ZM10.6 17.4L11 14H13L13.3 16.6Z', RED) + solid('M9.8 6H14.2V9.6H9.8Z', HOT),
  mirror: solid('M15 13L31 3L30 10ZM15 16L32 14L31 20ZM15 19L30 24L28 29Z', HOT) + solid('M9 3L15 1L18 9V23L15 31L9 29L3 20V12Z') + solid('M12 6L14 5L15.4 10V22L14 27L12 26Z', P) + solid('M9 8L9 24L5.6 19V13Z', RED),
  buoy: solid('M2 22L6 18L10 17L12 9L16 2L20 9L22 17L26 18L30 22L25 29H7Z') + solid('M5.4 22.4L7.4 20.4H24.6L26.6 22.4L23.6 26H8.4Z', RED) + solid('M13.4 17L14.6 10H17.4L18.6 17Z', P) + solid('M16 11L18 15.4H14Z') + ink('M5 6Q1 11 4 16M27 6Q31 11 28 16', 2.4),
  field: solid('M2 3L30 2L30 30L2 29.4Z') + [4.6, 11.2, 17.8, 24.4].map((x) => solid(`M${x} 5h3.4v22.4h-3.4Z`, HOT) + [7, 13, 19, 25].map((y) => solid(`M${x} ${y}l3.6 -2v1.6l-3.6 2Z`)).join('')).join(''),
  oil: solid('M8 3H24L28 11V21L24 29H8L4 21V11Z') + solid('M9.6 6H22.4L23.6 8.6H8.4ZM7 11.4H25V20.6H7ZM8.4 23.4H23.6L22.4 26H9.6Z', P) + solid('M16 11.4L20 17L18.6 20.6H13.4L12 17Z', RED),
  sloop: solid('M1 20L10 22L31 19L26 29H6Z') + solid('M15 1L15 19L3 18ZM17.6 4L27 17L17.6 18.6Z', RED),
  packet: solid('M0 19L10 22L32 18L27 28H5Z') + solid('M10 3L10 18L1 17ZM19 1L19 18L11.6 18ZM21 3L30 16L21 18Z', RED),
  freighter: solid('M0 17L5 20H23L32 16L28 29H4ZM5 10H17V18H5ZM21 11H27V18H21Z') + solid('M8 2H14V9H8Z', RED) + solid('M7 12h2.4v2.6H7ZM11.6 12H14v2.6h-2.4Z', P),
  tide: solid('M2 13L18 12.4L17 6L31 16L17 26L18 19.6L2 19L6 16Z'),
  clear: solid('M16 9L22 12L23 18L18 23L12 22L9 16L11 11Z') + solid('M14 7L16 0L18 7ZM14 25L16 32L18 25ZM7 14L0 16L7 18ZM25 14L32 16L25 18ZM8 11L4 4L11 8ZM21 8L28 4L24 11ZM24 21L28 28L21 24ZM11 24L4 28L8 21Z'),
  fog: solid('M2 10L10 7L24 8L29 10L22 12L8 12ZM4 17L14 14L30 16L24 19L10 19ZM1 24L12 21L22 22L27 24L20 26L6 26Z'),
  gale: ink('M2 12H18C25 12 25 4 19 4C16 4 14.6 6 15.6 8M2 18.6H25C31 18.6 30.6 27 25 27C22.6 27 21.6 25 22.4 23.4M2 25H14', 3.4),
  pause: solid('M8 5L13.4 5.4L13 27L8.4 26.6ZM18.6 5.2L24 5L23.6 26.6L18.4 27Z'),
  close: ink('M8 8L24 24M24 8L8 24', 5),
  turnBack: ink('M8.5 14A9 9 0 1 1 8 20', 4) + solid('M3 5L5 17L16 13Z'),
  turnOn: ink('M23.5 14A9 9 0 1 0 24 20', 4) + solid('M29 5L27 17L16 13Z'),
  allHome: ink('M16 10V28M9 14.5H23M5 18C6 25 10 28 16 28S26 25 27 18', 4) + ink('M16 3L20 7L16 11L12 7Z', 3.2),
  clockwork: solid('M12 2H20L30 12V20L20 30H12L2 20V12Z') + solid('M14.4 6H17.6V15L24 19L22.4 21.6L14.4 17Z', P),
  steadyHand: solid('M8 31L10 14H7V11H9V6L15 1L21 6V11H23V14H20L22 31Z') + solid('M11.6 27L12.6 19L17.8 18L18.6 27ZM12 6.6H18V11H12Z', P) + ink('M25 5L31 2M26 9H32M5 5L-1 2M4 9H-2', 2.6),
} as const;
export type IconName = keyof typeof ICONS;

export const icon = (name: IconName, cls = 'icon'): SVGSVGElement => svg('0 0 32 32', ICONS[name], cls);

/** One of the coast's lives. CSS puts the flame out. */
export const lantern = (): SVGSVGElement =>
  svg('0 0 24 32', '<path d="M4 29V12L12 4L20 12V29ZM8.5 4.5C8.5 -0.5 15.5 -0.5 15.5 4.5" class="cage" fill="currentColor" stroke="currentColor" stroke-width="2.4"/>'
    + '<path class="flame" d="M12 10C18 16 18 25 12 26C6 25 6 16 12 10Z"/>'
    + '<path d="M1.6 28.4H22.4V31.6H1.6Z" fill="currentColor"/>', 'lantern');
