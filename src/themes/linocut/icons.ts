// Chart symbols, drawn on a 32 unit square. Ink is currentColor; magenta is the light.
import type { Art, IconName } from '../../ui/dress';

const P = 'var(--paper)';
const RED = 'var(--flame)';
const HOT = 'var(--colza)';
const ink = (d: string, w = 3.2): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="miter"/>`;
const solid = (d: string, fill = 'currentColor'): string => `<path d="${d}" fill="${fill}"/>`;

// Small pictures the gifts share. `clear` cuts round a shape, so that it stands off whatever is behind it.
const clear = (d: string, fill = 'currentColor'): string => `<path d="${d}" fill="${fill}" stroke="${P}" stroke-width="3.4" paint-order="stroke"/>`;
/** A lighthouse with its lantern at x, y; 30 units tall at full size. */
const tower = (x: number, y: number, wide = 1, high = wide): string => `<g transform="translate(${x} ${y}) scale(${wide} ${high})">`
  + clear('M-4 -4L0 -9L4 -4V5H6V8.4H4.4L6 22H-6L-4.4 8.4H-6V5H-4Z') + solid('M-2.4 -2.6H2.4V4H-2.4Z', HOT) + solid('M-3 11L3.2 10L3.7 14L-3.5 15.4Z', RED) + '</g>';
/** A slab of glass seen edge on, silvered on the side the light strikes. */
const slab = (x: number, y: number, turn: number): string =>
  `<g transform="translate(${x} ${y}) rotate(${turn})">${solid('M-6.4 -1L-5 -3.6H5L6.4 -1V2H-6.4Z')}${solid('M-5 -2.2H5V-0.4H-5Z', P)}</g>`;

export const ICONS: Readonly<Record<IconName, string>> = {
  lamp: solid('M16 9L30 1L31 7ZM16 11L31 11L30 16ZM14 6L19 0L22 3Z', HOT) + solid('M7 30L9 13H7V10H8L8 5L12 1L16 5V10H17V13H15L17 30Z') + solid('M9.4 28L10.2 21L14 20L14.6 28ZM10.6 17.4L11 14H13L13.3 16.6Z', RED) + solid('M9.8 6H14.2V9.6H9.8Z', HOT),
  mirror: solid('M15 13L31 3L30 10ZM15 16L32 14L31 20ZM15 19L30 24L28 29Z', HOT) + solid('M9 3L15 1L18 9V23L15 31L9 29L3 20V12Z') + solid('M12 6L14 5L15.4 10V22L14 27L12 26Z', P) + solid('M9 8L9 24L5.6 19V13Z', RED),
  buoy: solid('M2 22L6 18L10 17L12 9L16 2L20 9L22 17L26 18L30 22L25 29H7Z') + solid('M5.4 22.4L7.4 20.4H24.6L26.6 22.4L23.6 26H8.4Z', RED) + solid('M13.4 17L14.6 10H17.4L18.6 17Z', P) + solid('M16 11L18 15.4H14Z') + ink('M5 6Q1 11 4 16M27 6Q31 11 28 16', 2.4),
  field: solid('M2 3L30 2L30 30L2 29.4Z') + [4.6, 11.2, 17.8, 24.4].map((x) => solid(`M${x} 5h3.4v22.4h-3.4Z`, HOT) + [7, 13, 19, 25].map((y) => solid(`M${x} ${y}l3.6 -2v1.6l-3.6 2Z`)).join('')).join(''),
  oil: solid('M8 3H24L28 11V21L24 29H8L4 21V11Z') + solid('M9.6 6H22.4L23.6 8.6H8.4ZM7 11.4H25V20.6H7ZM8.4 23.4H23.6L22.4 26H9.6Z', P) + solid('M16 11.4L20 17L18.6 20.6H13.4L12 17Z', RED),
  sloop: solid('M1 20L10 22L31 19L26 29H6Z') + solid('M15 1L15 19L3 18ZM17.6 4L27 17L17.6 18.6Z', RED),
  packet: solid('M0 19L10 22L32 18L27 28H5Z') + solid('M10 3L10 18L1 17ZM19 1L19 18L11.6 18ZM21 3L30 16L21 18Z', RED),
  freighter: solid('M0 17L5 20H23L32 16L28 29H4ZM5 10H17V18H5ZM21 11H27V18H21Z') + solid('M8 2H14V9H8Z', RED) + solid('M7 12h2.4v2.6H7ZM11.6 12H14v2.6h-2.4Z', P),
  derelict: solid('M0 14L6 14.6L8 20H23L31 16L27 29H4Z') + solid('M10 1L12.4 1.4V21H10ZM20 11L22.4 9.6V21H20Z') + solid('M3.4 5.6L18.6 9L18 11.4L2.8 8ZM22.6 9.6L29.6 15.4L28.2 17.2L21.4 11.4Z') + solid('M4 9L9.6 10.2V15.4L8 13L7 18.4L5.6 13.4ZM12.8 11L17 12L15.8 17L14.6 14.4L13.4 15.6Z', RED) + solid('M10 22.6H12.6V26.4H10ZM15.4 22.6H18V26.4H15.4ZM20.8 22.6H23.4L22.6 26.4H20.8Z', P),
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
  byEye: solid('M-1 16L6 8.4L16 5L26 8.4L33 16L26 23.6L16 27L6 23.6Z') + solid('M4.4 16L9.6 11.2L16 9L22.4 11.2L27.6 16L22.4 20.8L16 23L9.6 20.8Z', P) + solid('M16 10L20.4 12L22 16L20.4 20L16 22L11.6 20L10 16L11.6 12Z') + solid('M13 14L15.4 12.2L16.4 14.4L14 16.4Z', P),
  trueEye: solid('M-1 21.4L6 14.4L16 11.4L26 14.4L33 21.4L26 28.6L16 32L6 28.6Z') + solid('M4.4 21.4L9.6 17.2L16 15.2L22.4 17.2L27.6 21.4L22.4 26L16 28L9.6 26Z', P) + solid('M16 15.6L20.8 17.4L22.4 21.4L20.8 25.8L16 27.6L11.2 25.8L9.6 21.4L11.2 17.4Z') + solid('M16 17L17.6 20L20.6 21.6L17.6 23.2L16 26.2L14.4 23.2L11.4 21.6L14.4 20Z', HOT) + solid('M13.8 9.4L16 -1L18.2 9.4ZM5.6 12.4L4 2L10.6 10.4ZM26.4 12.4L28 2L21.4 10.4ZM-0.6 17.6L-3 9.6L3.4 14.4ZM32.6 17.6L35 9.6L28.6 14.4Z'),
  bearings: solid('M-3 3L3 -3L34 21L25 34ZM35 3L29 -3L-2 21L7 34Z', HOT) + clear('M7.4 20L12.4 21.2L25.4 19.6L21.8 26.6H10.6Z') + clear('M15.2 8.6V19.2L8.6 18.2ZM17.4 10.8L23.4 18.2L17.4 19Z', RED),
  pair: solid('M8 11L-1 2V20ZM24 11L33 2V20Z', HOT) + tower(11.6, 9.4, 0.72, 0.98) + tower(20.4, 9.4, 0.72, 0.98),
  counter: ink('M28.6 21A13 13 0 1 0 5 12', 4) + solid('M0 9.6L10.6 9L6 19.6Z', RED) + tower(16, 14.6, 0.78),
  fields: solid('M7 8L-2 1V17Z', HOT) + solid('M13 14.6L32 13.4V32H13Z') + [16.4, 21.6, 26.8].map((x) => solid(`M${x} 16.6h3v13.2h-3Z`, HOT) + [18.6, 23.4, 28.2].map((y) => solid(`M${x} ${y}l3.2 -1.8v1.4l-3.2 1.8Z`)).join('')).join('') + tower(9.6, 9.4, 0.96),
  glass: solid('M0 0L10 4V16L0 20ZM22 5L32 10L22 15Z', HOT) + solid('M16 0L23 3L26 10L23 17L18.4 19.4V23H13.6V19.4L9 17L6 10L9 3Z') + solid('M16 3.4L20.6 5.4L22.6 10L20.6 14.6L16 16.6L11.4 14.6L9.4 10L11.4 5.4Z', HOT) + solid('M12 10L13.4 6.6L16.6 5.2L14.6 9.6Z', P) + clear('M8.6 24L11 21.4H24L25.6 23.4L24.6 25.2L26 27L24.8 29L25.4 32H10L4 28L6.6 22L9.6 19L12 20.6Z') + solid('M13 24.4H25V25.8H13ZM13 28H25.2V29.4H13Z', P),
  lash: solid('M18 8L32 1V15Z', HOT) + tower(14, 9) + ['M5.4 14.4L22.6 12.6L23.4 15.8L5.8 17.8Z', 'M4.6 19L23.4 17L24.2 20.2L5 22.4Z'].map((d) => clear(d, RED)).join('') + clear('M22 13L27 11.4L30.4 15L28 19.4L31 28L27 29.6L23.4 20.4L20.6 17Z', RED) + solid('M25 14.4L27 15.4L25.8 17.4L23.8 16.4Z', P),
  free: solid('M4 32L3.4 25L0 19L2.8 17L6 20.6V10H9V19H10V7.6H13V19H14V9.4H17V20H18V13.4H20.8V26L18.6 32Z') + solid('M23.6 0.6L29 2.6L31.6 8L29.4 13.4L24 15.8L18.6 13.4L16.2 8L18.4 2.8Z') + solid('M24 3L18.8 5.4L18.6 10.6L21 13L24 13.4L27 13L29.4 10.8V8.6H24Z', P) + solid('M24.8 2.6L28 4L29.6 7.4H24.8Z', HOT),
  two: solid('M16 0L20 8.4L16 13L12 8.4ZM4.6 1.6L10 7.6L8.6 9.4L3 4.6ZM27.4 1.6L22 7.6L23.4 9.4L29 4.6Z', HOT) + ['translate(-0.4 9.6)', 'translate(32.4 9.6) scale(-1 1)'].map((t) => `<g transform="${t} scale(0.7)">` + solid('M4 32L3.4 25L0 19L2.8 17L6 20.6V8H9V18H10V5.6H13V18H14V7.4H17V19H18V11.4H20.8V26L18.6 32Z') + solid('M5.6 27H17.4L16.8 29.4H6Z', RED) + '</g>').join(''),
  hall: `<path d="M-1 25L8 8L18 25L27 5" fill="none" stroke="${HOT}" stroke-width="5"/>` + solid('M22.4 7L30.4 0L31.6 10.6Z', HOT) + slab(8, 5, 180) + slab(18, 28, 0),
  afterglow: solid('M15.4 12L20 9.4L20.8 12.6ZM15.4 16L20.6 14V18ZM15.4 20L20.8 19.4L20 22.6ZM22 8.4L25.6 6.4L26.2 9ZM22.6 14.8H26.6V17.2H22.6ZM22 23.6L26.2 23L25.6 25.6ZM27.6 5.2L30 3.8L30.4 5.6ZM28.6 15.2H31V16.8H28.6ZM27.6 26.8L30.4 26.4L30 28.2Z', HOT) + solid('M7 3L12 1L14.4 9V23L12 31L7 29L1.6 20V12Z') + solid('M9.4 6L11 5L12 10V22L11 27L9.4 26Z', HOT) + solid('M7 8.4V23.6L4 19V13Z', RED),
  bells: solid('M0 0H9L14 8L8 12Z', HOT) + clear('M14.4 3H17.6V6L21.4 8.6L23 19L26 24H6L9 19L10.6 8.6L14.4 6ZM13.4 25.4H18.6L17.4 29H14.6Z') + solid('M9.6 19.4H22.4L23 21.6H9Z', RED) + solid('M13 9.6L15 8.6L14 17H11.8Z', P) + ink('M4.6 13Q2 19 4 25M27.4 13Q30 19 28 25', 2.4) + ink('M27 5Q34 15 31.4 28', 2.4),
  horn: clear('M1 12.4L7 11L20.6 2.6V28.4L7 20L1 18.8Z') + solid('M17 8.6L20.6 6.4V24.6L17 22.4Z', HOT) + solid('M7.6 12.6L10.8 10.8V20.4L7.6 18.4Z', RED) + solid('M7.4 21.4L12 24L11 30H7.4Z') + ink('M23.6 9.4Q27 15.6 23.6 21.8M27.4 5.4Q33 15.6 27.4 25.8', 3),
  blind: solid('M1 4L10 2L22 4.4L31 2V28L22 30.4L10 28L1 30Z') + solid('M3.6 6.4L10 5L22 7.2L28.4 5.6V26L22 27.6L10 25.4L3.6 26.8Z', P) + ink('M7 13.4Q16 22 25 13.4', 3.2) + ink('M8.6 17L6 21M13.4 19.4L12.4 24M18.6 19.4L19.6 24M23.4 17L26 21', 2.6),
  luck: solid('M0 17L9 19.6L22 8L25 12L17 25H4Z') + solid('M11 17L5.6 2L8.6 1L14.4 14Z') + solid('M9 4L18 3.4L15 6.4L17.4 9.4L11 9.6Z', RED) + solid('M4 21.4L15 19L14 21L5 23.4Z', P) + [[24, 27.4], [17, 28], [24, 21.6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="3.6" fill="${HOT}" stroke="currentColor" stroke-width="2.2"/>`).join(''),
  siren: clear('M16 11.4L11 4.6L4 1.4L0.6 2.4L3.4 8.4L8.4 12.6L13.2 14.2L11 22L8.6 27H23.4L21 22L18.8 14.2L23.6 12.6L28.6 8.4L31.4 2.4L28 1.4L21 4.6Z') + solid('M12.4 21.4L14.4 16L16 18.6L17.6 16L19.6 21.4L16 24.4Z', RED) + solid('M4.4 4L10 7L13.4 11L8.4 9ZM27.6 4L22 7L18.6 11L23.6 9Z', P) + clear('M-1 25.4L4 22.6L8.4 25.6L13 22.8L17.4 25.6L22 22.8L26.6 25.6L33 22.6V33H-1Z') + solid('M1 28.4L4.6 26.4L8.4 29L13 26.4L17.4 29L22 26.4L26.4 29L31 26.4V28.6L26.4 31L22 28.6L17.4 31L13 28.6L8.4 31L4.6 28.6L1 30.6Z', HOT),
  great: solid('M5 13L32 -2V32H20Z', HOT) + solid('M14 12L32 4.4V8ZM15 15L32 15.6V19.6ZM14 18L32 26.4V30.6Z') + tower(6.6, 12, 0.9),
  slack: solid('M9.4 0L4 4.4L3.4 9.8L7 14.6L13 15.8L18.8 13.4L21.4 8.6L16 10.6L11 9.2L8.2 5.4Z', HOT) + solid('M1 17.8L7 20.6H17L24 16.8L20.6 25H5.6Z') + solid('M27 11H31.4V27H27Z') + ink('M21 18.6Q26 21 29 14.6', 2) + solid('M0 26.4H32V29H0ZM6 30.4H26V32H6Z'),
  quay: solid('M0 26.8H32V32H0Z') + solid('M6 28.6H8.2V32H6ZM18 28.6H20.2V32H18Z', P) + solid('M8.6 0.6L12.6 1.6L16.8 0.6L17.8 6H21.4V8.6H17.4V11.4L21.4 14L27 13.4V17L21.2 18.6L22.4 24.6H18V27H14.2V24.6H12V27H8V24.6H3.4L5.4 14L8.8 11.4V8.6H4.8V6H8Z') + solid('M8.2 3.6H17.4L17.9 6H7.9Z', RED) + solid('M10.4 8.6H15.8V10.6L13.2 12.6L10.4 10.6ZM12.4 14.4H13.8L14.2 24.6H12Z', P) + `<circle cx="28.2" cy="10" r="3.6" fill="${HOT}"/>`,
  seed: solid('M4.4 22L3.4 18L5.2 15L8.4 14L11 15.4L13 13.4L16 12.6L19 14L20.4 15.6L23 14.2L26 15.6L27.6 18.6L26 22Z', HOT) + solid('M14 0H17V22H14Z') + solid('M7.6 3L24 2.4L27 6.4L24.6 10.6H8L5 6.8Z', RED) + solid('M5.4 1.2L26 0.4V3L5.4 3.8Z') + solid('M0 17L5 21H25L32 13.4L29 25L24 31H7L2.4 26Z') + solid('M4.6 24.4H27L25.8 26.4H5.6Z', P),
  rich: solid('M10 0H12.4V19H10ZM20.6 1.4H23V19H20.6Z') + solid('M3.8 1.8L10 1V9.4L2.6 10.4ZM12.4 2.2L18.8 3.4L20 9L12.4 9.8ZM23 3L29.6 9.4L23 10.2Z', RED) + solid('M5 19.4L6.4 14.6L9 15.4L11.4 12L15 13.4L17.4 11.4L20.6 13L23 12.2L25 15.6L27 15L28.4 19.4Z', HOT) + solid('M-1 14.6L6 18.4H26.4L33 13.6L31 26H2Z') + solid('M-1 24.4L3 21.4L7 24L11 21.4L15 24L19 21.4L23 24L27 21.4L33 24.4V32H-1Z', P) + solid('M-1 26L3 23L7 25.6L11 23L15 25.6L19 23L23 25.6L27 23L33 26V28.4L27 25.6L23 28.2L19 25.6L15 28.2L11 25.6L7 28.2L3 25.6L-1 28.4ZM4 30.4H28V32H4Z'),
  lampwrights: solid('M6 0H14L19 7V25L16 32H4L1 25V7Z') + solid('M4 9V6.2L10 2.4L16 6.2V9L10 5.6ZM4 23V25.8L10 29.6L16 25.8V23L10 26.4Z', HOT) + `<circle cx="10" cy="16" r="5" fill="${HOT}" stroke="${P}" stroke-width="2"/>` + '<g transform="translate(24 22.6) rotate(24)">' + clear('M-2.3 -21H2.3V-7.4L6.4 -3.6V3.6L3.4 7.4V0H-3.4V7.4L-6.4 3.6V-3.6L-2.3 -7.4Z') + solid('M-2.3 -21H2.3V-7.4H-2.3Z', RED) + '</g>',
  glaziers: `<path d="M3 5.4L20.4 2.4L25 26.6L7.6 29.6Z" fill="${P}"/>` + solid('M4 12L12 4H16.4L5.2 17.4ZM6 22.6L20 6L21.4 11L7.4 27.4Z', HOT) + ink('M3 5.4L20.4 2.4L25 26.6L7.6 29.6Z', 3.2) + '<g transform="translate(20.6 19) rotate(36)">' + clear('M-2.6 -19H2.6V-6H3L6 3L-5.6 8.4L-3 -6H-2.6Z') + solid('M-2.6 -19H2.6V-6H-2.6Z', RED) + '</g>',
  bellfounders: clear('M8.4 6.6H14V9L18 12L20 21L23 26.4H-0.6L2.4 21L4.4 12L8.4 9Z') + solid('M9 12H13.4L15.4 14L16.6 21.6L18 24H4.4L5.8 21.6L7 14Z', HOT) + solid('M8.4 28H14L12.8 32H9.6Z') + '<g transform="translate(22 5.8) rotate(-34)">' + clear('M-6 -4.6H6V2.4H2.2V15.6H-2.2V2.4H-6Z') + solid('M-2.2 2.4H2.2V15.6H-2.2Z', RED) + '</g>',
  growers: ink('M10 31V12M10 25L4.6 18M10 22L16 15.6', 2.6) + [[10, 7], [4.2, 15.4], [16, 13.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.8" fill="${HOT}" stroke="currentColor" stroke-width="2"/>`).join('') + clear('M14.4 0.6L23 1L29.8 6.4L31.6 15L28.4 22.6L24.4 26L16.4 32.4L13 28.2L19.8 23L24.4 18.6L26 14L24 8.4L20 4Z') + solid('M20.6 22.4L24.4 26L16.4 32.4L13 28.2Z', RED),
  crew: [[6.6, 6.4, 0.66], [25.4, 6.4, 0.66], [16, 11.6, 0.9]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">` + clear('M-11.6 40L-11 17L-5.4 12.6V2H5.4V12.6L11 17L11.6 40Z') + solid('M-3.4 3.4H3.4V8.4L0 11L-3.4 8.4Z', P) + `<path d="M-9.6 6L-6.4 0L-4.8 -5L0 -7.2L4.8 -5L6.4 0L9.6 6L4.6 3.8H-4.6Z" fill="${HOT}" stroke="currentColor" stroke-width="2.2"/></g>`).join('') + solid('M11 22.6L16 25.4L21 22.6L22.2 25.6L17.6 28L19 33H13L14.4 28L9.8 25.6Z', RED),
};

export const LANTERN: Art = {
  box: '0 0 24 32',
  art: '<path d="M4 29V12L12 4L20 12V29ZM8.5 4.5C8.5 -0.5 15.5 -0.5 15.5 4.5" class="cage" fill="currentColor" stroke="currentColor" stroke-width="2.4"/>'
    + '<path class="flame" d="M12 10C18 16 18 25 12 26C6 25 6 16 12 10Z"/>'
    + '<path d="M1.6 28.4H22.4V31.6H1.6Z" fill="currentColor"/>',
};
