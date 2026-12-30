// Chart symbols, drawn on a 32 unit square. Ink is currentColor; magenta is the light.
import type { Art, IconName } from '../../ui/dress';

const flare = (d: string): string => `<path d="${d}" fill="var(--magenta)"/>`;
const ink = (d: string, w = 1.75): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d: string): string => `<path d="${d}" fill="currentColor"/>`;

// Small pictures the gifts share. `clear` knocks the paper out round a shape.
const P = 'var(--paper)';
const clear = (d: string, fill = P, w = 1.75): string =>
  `<path d="${d}" fill="none" stroke="${P}" stroke-width="${w + 3}" stroke-linejoin="round"/><path d="${d}" fill="${fill}" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round"/>`;
const ring = (x: number, y: number, r: number, w = 1.75, fill = 'none'): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="currentColor" stroke-width="${w}"/>`;
/** The landmark sign for a lighthouse, its light at x, y and its foot `tall` below. */
const tower = (x: number, y: number, tall: number): string =>
  clear(`M${x - 1.6} ${y + 3}L${x - 3} ${y + tall}H${x + 3}L${x + 1.6} ${y + 3}Z`, P, 1.5) + ink(`M${x - 5} ${y + tall}H${x + 5}`) + ring(x, y, 3.2, 1.75, P) + `<circle cx="${x}" cy="${y}" r="1.2" fill="currentColor"/>`;

export const ICONS: Readonly<Record<IconName, string>> = {
  lamp: flare('M14 18C18 10 23 5 29 3C28 10 23 15 14 18Z') + '<circle cx="12" cy="20" r="3.2" fill="currentColor"/>' + ink('M12 13v-2M12 29v-2M5 20H3M7 15l-1.5-1.5M7 25l-1.5 1.5M17 25l1.5 1.5'),
  mirror: flare('M18 15L30 4L30 12Z') + ink('M9 7L23 24', 3) + ink('M3 27L15 16') + ink('M7 11l-3 1M11 16l-3 1M15 21l-3 1', 1.25),
  buoy: ink('M5 25h8M19 25h8') + '<circle cx="16" cy="25" r="2.6" fill="none" stroke="currentColor" stroke-width="1.75"/>' + solid('M10 21C13 19 12 9 16 9C20 9 19 19 22 21Z') + ink('M16 9V6M6 10c-1.5 2-1.5 5 0 7M26 10c1.5 2 1.5 5 0 7'),
  field: ink('M16 28V15M7 28V20M25 28V20M16 23l-4-3M16 23l4-3') + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1.25"><circle cx="16" cy="10" r="5"/><circle cx="7" cy="17" r="3.5"/><circle cx="25" cy="17" r="3.5"/></g>',
  oil: ink('M9 5h14M9 27h14M9 5C6 12 6 20 9 27M23 5c3 7 3 15 0 22M7 12h18M7 20h18'),
  sloop: ink('M5 22h22l-4 6H9Z') + solid('M15 4v15H6Z') + ink('M18 8l7 11h-7Z'),
  packet: ink('M3 22h26l-4 6H7Z') + solid('M11 6v13H4ZM20 4v15h-7Z') + ink('M23 8l6 11h-6Z'),
  freighter: ink('M2 19h28l-3 9H5Z') + solid('M6 11h6v6H6ZM14 11h6v6h-6Z') + ink('M24 17V8h4v9'),
  derelict: ink('M2 15L6 15.4L8 20H24L30 17L26 28H6Z') + ink('M11 20V3M21 20V10M5 6.6L17.4 9.4M21 10L27.6 15') + solid('M6 7.6L10.4 8.4V14L9 11.6L8 16L6.8 11.6Z') + ink('M12 20l-1 8M18 20l.6 8', 1.25),
  tide: ink('M3 16H27M20 9l7 7-7 7', 2),
  clear: '<circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="1.75"/>' + ink('M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M7.5 24.5l2-2M22.5 9.5l2-2'),
  fog: ink('M4 9h18M10 15h18M4 21h20M12 27h12', 2),
  gale: ink('M3 12h16c6 0 6-8 1-8-3 0-4 2-3 4M3 18h22c6 0 5 9 0 8-2 0-3-2-2-4M3 24h12', 2),
  pause: solid('M10 7h4v18h-4ZM18 7h4v18h-4Z'),
  close: ink('M9 9l14 14M23 9L9 23', 2),
  turnBack: ink('M8 6v7h7M8.5 13A9.5 9.5 0 1 1 7 19', 2),
  turnOn: ink('M24 6v7h-7M23.5 13A9.5 9.5 0 1 0 25 19', 2),
  allHome: '<circle cx="16" cy="6.5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/>' + ink('M16 9v18M10 14h12M5 19c1 6 6 8 11 8s10-2 11-8', 2),
  clockwork: '<circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2"/>' + ink('M16 16V8M16 16v5M5 16h3M24 16h3', 2),
  steadyHand: ink('M12 28h9M13 28l1-14h5l1 14M13 14h7M14.5 14V9h4v5', 2) + ink('M22 11l6-2M22 8l5-4M11 11L5 9M11 8L6 4', 1.75),
  byEye: ink('M3 16C8.4 8 23.6 8 29 16C23.6 24 8.4 24 3 16Z', 2) + ring(16, 16, 4.4, 2) + '<circle cx="16" cy="16" r="1.6" fill="currentColor"/>',
  trueEye: ink('M3 21C8.4 13 23.6 13 29 21C23.6 29 8.4 29 3 21Z', 2) + '<circle cx="16" cy="21" r="5" fill="currentColor"/>' + `<path d="M16 17.6L17 20L19.4 21L17 22L16 24.4L15 22L12.6 21L15 20Z" fill="${P}"/>` + solid('M14.4 11L16 1L17.6 11ZM7.2 12.6L5 3.4L10.4 11.2ZM24.8 12.6L27 3.4L21.6 11.2Z'),
  bearings: flare('M1 2L29 23L25 29ZM31 2L3 23L7 29Z') + clear('M7 21H25L21.6 27H10.4Z') + clear('M15 7V19H8Z', 'currentColor') + clear('M18 10L23.4 19H18Z'),
  pair: flare('M7 10L0 5V15ZM25 10L32 5V15Z') + tower(10.5, 10, 17) + tower(21.5, 10, 17),
  counter: ink('M27.4 21A12.4 12.4 0 1 0 4.6 11.4', 2) + ink('M3 5.4L4.4 12L11 10.6', 2) + flare('M18 13L27 9.4V16.6Z') + tower(16, 13, 14),
  fields: flare('M8 10L-1 5V15Z') + ink('M15 13.4H30.6V29H15Z', 1.5) + '<path d="M18.4 15V27.4M22.8 15V27.4M27.2 15V27.4" fill="none" stroke="var(--colza)" stroke-width="2.6"/>' + tower(8.6, 10, 19),
  glass: flare('M0 2L8 6V14L0 18ZM21 5.6L31 10L21 14.4Z') + ring(15, 10, 7, 2, P) + ink('M11 9A4.4 4.4 0 0 1 14 6', 1.25) + ink('M15 17V21', 2.6) + ink('M9 29V24C9 21.6 10 21 12 21H20.6C22.6 21 22.6 23.6 20.6 23.6H15M20.6 23.6C22.6 23.6 22.6 26.2 20.6 26.2H15.6M20 26.2C22 26.2 21.8 28.8 20 28.8H12'),
  lash: flare('M15 8L31 2V14Z') + tower(12, 8, 21) + clear('M6.6 16.4H17.4M6.2 19.8H17.8M5.8 23.2H18.2', 'none', 2) + ink('M17.6 19.8C22 13.4 27.6 16.4 25 20C23.4 22.2 20 21 17.8 19.8C22 21.4 25 24 26 29.6', 2),
  free: ink('M5 30C5 26 3.6 24 2 20.4C1.4 18.6 3.4 17.8 4.6 19.4L6.6 22V12.6C6.6 10.6 9.4 10.6 9.4 12.6V19M9.4 19V10.6C9.4 8.6 12.2 8.6 12.2 10.6V19M12.2 19V12C12.2 10 15 10 15 12V20M15 20V15C15 13 17.8 13 17.8 15V24C17.8 27 17 28 16.6 30') + flare('M24 9V2.4A6.6 6.6 0 0 1 30.6 9Z') + ring(24, 9, 6.8) + ink('M24 9V4.4M24 9H28.6', 1.5),
  two: flare('M16 1L19 8L16 11.6L13 8Z') + ['translate(0.4 9.4)', 'translate(31.6 9.4) scale(-1 1)'].map((t) => `<g transform="${t} scale(0.74)">` + ink('M5 30C5 26 3.6 24 2 20.4C1.4 18.6 3.4 17.8 4.6 19.4L6.6 22V8.6C6.6 6.6 9.4 6.6 9.4 8.6V17M9.4 17V6.6C9.4 4.6 12.2 4.6 12.2 6.6V17M12.2 17V8C12.2 6 15 6 15 8V18M15 18V11C15 9 17.8 9 17.8 11V24C17.8 27 17 28 16.6 30', 2.3) + '</g>').join('') + ink('M9 6.6L5.6 2.6M23 6.6L26.4 2.6', 1.5),
  hall: '<path d="M1 27L9 7L19 25L27 7" fill="none" stroke="var(--magenta)" stroke-width="3"/>' + flare('M22.6 9L29.6 1.6L31 11.4Z') + ink('M3.4 5.4H14.6M13.4 27H24.6', 3) + ink('M5 2.4l-1.4 2M9 2.4l-1.4 2M13 2.4l-1.4 2M16.4 30l1.4-2M20.4 30l1.4-2M24.4 30l1.4-2', 1.25),
  afterglow: '<path d="M14 12L29 5M14 16H31M14 20L29 27" fill="none" stroke="var(--magenta)" stroke-width="3" stroke-dasharray="5 2.4 3 2.8 1.6 9"/>' + ink('M9.6 5V27', 3) + ink('M9 7l-4 2M9 12l-4 2M9 17l-4 2M9 22l-4 2', 1.25),
  bells: flare('M0 1L6 0L13.4 8L10 12Z') + clear('M8 23C11 20 10 9 16 9C22 9 21 20 24 23Z') + ink('M16 9V6M14 25.6C14.6 27.6 17.4 27.6 18 25.6') + ink('M5.4 13C3.6 16.4 3.6 20 5.4 23.4M26.6 13C28.4 16.4 28.4 20 26.6 23.4M29.4 9.4C32 14.6 32 21.6 29.4 27', 1.5),
  horn: clear('M2 13L8 12L20 4.6V26.4L8 19L2 18Z') + ink('M8 12V19M16.4 7V24M9 19.6L10.4 26H13.4L12.4 21.8', 1.5) + flare('M20 4.6C22 11 22 20 20 26.4C18.4 20 18.4 11 20 4.6Z') + ink('M23.8 10.4C25.6 13.6 25.6 17.4 23.8 20.6M27 7C30.2 12.4 30.2 18.6 27 24', 1.75),
  blind: ink('M3 6L11 4L21 6.4L29 4V26L21 28.4L11 26L3 28Z') + ink('M8 14C12 19.4 20 19.4 24 14', 2) + ink('M9.6 17L7.6 20M13.6 18.6L12.8 22M18.4 18.6L19.2 22M22.4 17L24.4 20', 1.5),
  luck: ink('M1 18L9 20.4L20 11L22.6 14L16 25H5Z') + ink('M10.4 19L5.6 4M3.4 9.4L9.6 7.4', 1.75) + [[23.4, 27.4], [23.4, 24], [23.4, 20.6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="2.6" fill="var(--colza)" stroke="currentColor" stroke-width="1.4"/>`).join(''),
  siren: clear('M16 12C13.4 6.4 8 3 2 3.4C4 9 8.4 12.6 13.6 14C13.4 18 12.4 21 10 25H22C19.6 21 18.6 18 18.4 14C23.6 12.6 28 9 30 3.4C24 3 18.6 6.4 16 12Z') + ink('M13.8 18.4C15 19.6 17 19.6 18.2 18.4M12.8 21.6C14.6 23 17.4 23 19.2 21.6', 1.25) + flare('M2 3.4C8 3 13.4 6.4 16 12C10.6 10.4 5.6 7.6 2 3.4ZM30 3.4C24 3 18.6 6.4 16 12C21.4 10.4 26.4 7.6 30 3.4Z') + ink('M1 25.4C3.6 23.4 6.2 23.4 8.6 25.4S13.6 27.4 16 25.4S21 23.4 23.4 25.4S28.4 27.4 31 25.4M4 29.8C6.4 27.8 8.6 27.8 11 29.8S15.6 31.8 18 29.8S22.6 27.8 25 29.8', 1.75),
  great: flare('M8 12L32 -1V31Z') + tower(6.4, 12, 17),
  slack: flare('M12 0.6A8.4 8.4 0 1 0 22.6 9.4A6.95 6.95 0 0 1 12 0.6Z') + ink('M3 18.8C8 21 17 21 23 18L20 25.4H6.6Z') + ink('M28 13V25.4M22.6 18.4C25 20.6 27.4 19 28 15.6') + ink('M2 25.4H30M7 29.4H25'),
  quay: ink('M2 27.4H30M6 27.4V31M16 27.4V31M26 27.4V31') + ring(12.6, 9.4, 3.2) + solid('M7.8 6.8L8.8 1.4H16.4L17.4 6.8H21V8.4H4.2V6.8Z') + solid('M8.8 13H16.4L20.2 15.6L26.6 14.4L27 16.6L20.4 18.6L21.4 25H17.4V27H14.2V25H11V27H7.8V25H3.8L5.6 15.6Z') + `<path d="M12.6 13.4V25" stroke="${P}" stroke-width="1.4"/>` + '<circle cx="27" cy="9.8" r="3" fill="var(--colza)" stroke="currentColor" stroke-width="1.25"/>',
  seed: ink('M15.4 1.6V20M7 2.8H23.8') + ink('M8.4 2.8C6.4 5.6 6.4 7.6 8 10H22.8C24.4 7.6 24.4 5.6 22.4 2.8', 1.5) + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1.25">' + [7.2, 15.4, 23.6].map((x) => `<circle cx="${x}" cy="16.4" r="3.9"/>`).join('') + '</g>' + clear('M1.4 17.6C8 21.6 23 22 30.8 14C30.4 20 28.4 25.4 25.4 29H7C4 26.4 2 22 1.4 17.6Z', P),
  rich: ink('M10.4 17V1.6M21 17V2.6') + solid('M8.8 2.4C5.4 4.4 4.2 7 4 9.8H8.8ZM12 2.4C15.8 4 18 6.6 18.6 9.4H12ZM22.6 3.4C26.4 5 28.4 7.4 29 9.8H22.6Z') + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1.25">' + [[9, 16.6], [23, 16.6], [16, 15]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.9"/>`).join('') + '</g>' + clear('M1.6 16.6C8 20 24 20 30.4 15.6L28 33H4Z') + `<path d="M0 24.6C3 21.6 5 21.6 8 24.6S13 27.6 16 24.6S21 21.6 24 24.6S29 27.6 32 24.6V32H0Z" fill="${P}"/>` + ink('M0 24.6C3 21.6 5 21.6 8 24.6S13 27.6 16 24.6S21 21.6 24 24.6S29 27.6 32 24.6M5 29.6H27'),
  pilot: solid('M3 6.6C3.4 2.4 9 0.8 15 0.8S26.6 2.4 27 6.6L23 9H7Z') + ink('M7 11.4C11 10 19 10 23 11.4', 2.6) + ink('M10 15.6h1.4M18.6 15.6H20', 2.6) + clear('M6.4 14.6C7.6 18.6 10.4 19.6 15 19.6S22.4 18.6 23.6 14.6C26 22.6 21.6 28.4 15 31C8.4 28.4 4 22.6 6.4 14.6Z') + solid('M15 18.4C12.6 17.6 9.6 19 8.4 22.4C11 23.4 13.4 23 15 21.4C16.6 23 19 23.4 21.6 22.4C20.4 19 17.4 17.6 15 18.4Z') + clear('M16.6 23.4L27 26.6V20.6H31V29.4H26L16 25.6Z', 'currentColor', 1),
  hull: '<g transform="rotate(-24 16 18)">' + ink('M10.4 13V2.6L13.2 5.4M20.4 13V6.4L22.6 8.6', 2.4) + solid('M0.6 9.6L5.4 12.4H26.6L32.4 7.6C32.4 16.6 29.4 23.6 24.4 27H7.4C3.4 23.4 1 17 0.6 9.6Z') + `<path d="M12.6 16.4L15 18L17.4 16L19.6 18.2L22.6 17.4L21.6 22L18.6 23.4L16.4 21.8L13.4 23Z" fill="${P}"/></g>` + clear('M-2 26.6C5 22.6 11 27.4 18 26S28 23.4 34 25.4V36H-2Z', P) + ink('M6 29.6h.02M13.6 30.2h.02M21 29.4h.02M27.4 30h.02', 2.2),
  chandler: ink('M4 12V30H28V12') + solid('M6 2H26L30.6 10.4A3.6 3.6 0 0 1 23.4 10.4A3.6 3.6 0 0 1 16 10.4A3.6 3.6 0 0 1 8.6 10.4A3.6 3.6 0 0 1 1.4 10.4Z') + `<path d="M11.6 3.4L9.6 10M20.4 3.4L22.4 10" stroke="${P}" stroke-width="1.6"/>` + ink('M16 13V16') + clear('M12 20L16 16L20 20L21 28.4H11Z', 'var(--colza)') + ink('M10.4 20H21.6'),
  yard: '<g transform="rotate(-42 16 16)">' + ink('M16 20V31', 3) + clear('M7.6 2.6H24.4V10H7.6Z', 'currentColor', 1.5) + `<path d="M11 2.6V10M21 2.6V10" stroke="${P}" stroke-width="1.4"/></g><g transform="rotate(42 16 16)">` + clear('M14.8 3H17.2V31H14.8Z', 'currentColor', 1) + clear('M13.4 1.6H18.6V4.6C23 5 25.6 7.4 26.4 11.4C22.6 9.4 18.6 8.8 13.4 8.8Z', 'currentColor', 1) + '</g>',
  waiting: ink('M6 2.4H26M6 29.6H26', 2.6) + ink('M8.4 3C8.4 10 11 12.6 14.4 16C11 19.4 8.4 22 8.4 29M23.6 3C23.6 10 21 12.6 17.6 16C21 19.4 23.6 22 23.6 29', 2) + solid('M10.6 9.4C12.4 8 14.2 8 16 9.4S19.6 10.8 21.4 9.4C20.4 11.6 18.4 13.4 16.4 15.6H15.6C13.6 13.4 11.6 11.6 10.6 9.4ZM10 27.6C10 25.6 10.4 24.2 11 23C12.7 21.8 14.4 21.8 16 23S19.4 24.2 21 23C21.6 24.2 22 25.6 22 27.6Z') + ink('M16 16.6V20', 1.5),
  anchorage: ([[16, 0], [8, 13.6], [24, 13.6]] as const).map(([x, y]) => `<g transform="translate(${x} ${y})">` + clear('M-1 1.6H1V11H-1Z', 'currentColor', 0.6) + ink('M-4.6 4.4H4.6', 2.2) + clear('M-7.4 9.6C-3 11.6 3 11.6 7.4 9.6L5 16H-5Z', 'currentColor', 1.25) + '</g>').join(''),
  opposite: ['', 'rotate(180 16 16)'].map((t) => `<g transform="${t}">` + flare('M11 5L25 -0.4V10.4Z') + clear('M7 7.6L5.8 14H12.2L11 7.6Z', P, 1.5) + ring(9, 5, 3, 1.75, P) + '<circle cx="9" cy="5" r="1.1" fill="currentColor"/>' + '</g>').join('') + ink('M2 16C4.4 14 6.6 14 9 16S13.6 18 16 16S20.6 14 23 16S27.6 18 30 16'),
  // What a run's map shows of the way ahead: two swells, a sea about to break, a needle in a broken line, and a hook with something still to be hung on it.
  fair: ink('M3 12.6C7.4 8.4 11.6 8.4 16 12.6S24.6 16.8 29 12.6M3 21.4C7.4 17.2 11.6 17.2 16 21.4S24.6 25.6 29 21.4', 2.8),
  rough: solid('M1 28C6 24 7 17 10 11.6C13.4 5.4 20.4 2.4 26 5.4C30 7.6 30.6 12.4 27.6 14.6C27.4 11.8 25.4 10.6 23 11.2C18.8 12.4 18.6 18.6 22 22C24.6 24.6 28 25.4 31 25.4V29.6H1Z') + ink('M2.6 13L6 6M8 4.6L9.6 1.6', 2),
  uncharted: `<circle cx="16" cy="16" r="13.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="5.7 4.98"/>` + clear('M23.4 8.6L18.8 18.8L8.6 23.4L13.2 13.2Z') + solid('M23.4 8.6L18.8 18.8L13.2 13.2Z'),
  call: ink('M9 10.6C9 5.6 12 3 16 3S23.4 5.8 23.4 10C23.4 15 16 15 16 20.4', 3.4) + solid('M16 23.4L19.6 27L16 30.6L12.4 27Z'),
  lampwrights: ink('M6 2H14L18.4 7V25L14 30H6L1.6 25V7Z') + ink('M5 8.4C7.6 5.4 12.4 5.4 15 8.4M5 23.6C7.6 26.6 12.4 26.6 15 23.6', 1.5) + ring(10, 16, 4.8, 1.5) + flare('M10 13.4A2.6 2.6 0 1 1 9.9 13.4Z') + '<g transform="translate(23.4 21.8) rotate(24)">' + clear('M-1.6 -6V-19H1.6V-6L4.8 -3V2L2.6 5V-0.6H-2.6V5L-4.8 2V-3Z', 'currentColor', 1) + '</g>',
  glaziers: flare('M4.6 14.4L13.4 4.2L17.2 3.6L5.4 18.8ZM6.6 24.4L20.6 6.4L21.4 10.8L7.4 28.6Z') + ink('M3 6L20 3L24.6 26L7.6 29Z') + '<g transform="translate(20.6 19) rotate(36)">' + clear('M-1.8 -6H1.8L5 3L-5 7.4Z') + clear('M-1.8 -18H1.8V-6H-1.8Z', 'currentColor') + '</g>',
  bellfounders: clear('M2 26C6 22 4 9 12 9C20 9 18 22 22 26Z', 'var(--colza)') + ink('M12 9V6M10 28.6C10.4 30.4 13.6 30.4 14 28.6') + '<g transform="translate(22.6 5.8) rotate(-34)">' + clear('M-5 -3.4H5V2.4H-5Z', 'currentColor') + ink('M0 2V14', 2.4) + '</g>',
  growers: ink('M10 30V12M10 24L5 18M10 22L15 16') + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1.25"><circle cx="10" cy="8" r="4"/><circle cx="4.6" cy="16" r="3"/><circle cx="15.6" cy="14.4" r="3"/></g>' + clear('M17 2.4C30 0.6 34.6 15 23 25C27 16 26 7 17 2.4Z') + ink('M22.8 25L17.6 30', 3.6),
  crew: ([[7.8, 7], [24.2, 7], [16, 12.4]] as const).map(([x, y]) => clear(`M${x - 6.4} 36V${y + 15}C${x - 6.4} ${y + 11.4} ${x - 3} ${y + 10} ${x} ${y + 10}S${x + 6.4} ${y + 11.4} ${x + 6.4} ${y + 15}V36Z`, 'currentColor') + ring(x, y + 5.4, 3.8, 1.75, P) + clear(`M${x - 6.6} ${y + 4.4}C${x - 3.6} ${y + 1} ${x - 4.4} ${y - 4.6} ${x} ${y - 4.6}S${x + 3.6} ${y + 1} ${x + 6.6} ${y + 4.4}C${x + 3} ${y + 2.8} ${x - 3} ${y + 2.8} ${x - 6.6} ${y + 4.4}Z`, 'var(--colza)', 1.5)).join(''),
  // What a run's nights may bring: a drop gone bad, vapour coming off the water, a boat with the leaves still on her, the flag of a ship nobody may board; and the three last nights.
  badOil: `<path d="M16 2C20 9 25 14 25 20.4A9 9 0 0 1 7 20.4C7 14 12 9 16 2Z" fill="var(--colza)" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>` + ink('M12 16.4L20 24.4M20 16.4L12 24.4', 2.8),
  smoke: ink('M8 19.4C4.4 15.4 11.6 12 8 7.6C6.8 6 7 4.4 8.2 2.6M16 19.4C12.4 15.4 19.6 12 16 7.6C14.8 6 15 4.4 16.2 2.6M24 19.4C20.4 15.4 27.6 12 24 7.6C22.8 6 23 4.4 24.2 2.6', 2) + ink('M1 25.4C3.6 23.4 6.2 23.4 8.6 25.4S13.6 27.4 16 25.4S21 23.4 23.4 25.4S28.4 27.4 31 25.4M5.6 30C8 28 10.6 28 13 30S18 32 20.4 30S25 28 27 29.4', 1.75),
  green: ink('M3 21H29L25 28.4H7Z') + ink('M16 21V9.6') + solid('M16 15.4C9.6 16 5.4 12.4 4.4 5.6C11.4 5.6 15.4 9 16 15.4Z') + clear('M16 11.4C16.4 5.6 20.4 2 27.6 1.8C27 8.4 22.8 12 16 11.4Z') + ink('M16.4 11L22.6 6', 1.25),
  quarantine: ink('M6 2V30', 2.4) + '<path d="M6 4.4H16.6V12.8H6ZM16.6 12.8H27.4V21.2H16.6Z" fill="var(--colza)"/>' + solid('M16.6 4.4H27.4V12.8H16.6ZM6 12.8H16.6V21.2H6Z') + ink('M6 4.4H27.4V21.2H6'),
  storm: clear('M8 16.4C3.4 16.4 1.6 13.4 2.2 10.6S6 6.8 7.8 7.2C8.6 3.6 11.6 1.8 15 2.2S20.4 4.4 21 6C25.4 5 29.8 7.6 29.6 11.6S27 16.4 23.8 16.4Z') + clear('M17.4 11L10.4 20.6H15L12.4 29.6L22 18.2H17.2L20.6 11Z', 'var(--magenta)', 1.25) + ink('M7.4 20L5.4 25M26 20L24 25', 1.75),
  dark: `<circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M14.2 14.4L12.8 25H19.2L17.8 14.4Z" fill="${P}"/><path d="M12.6 14.2H19.4M9.6 25.4H22.4" stroke="${P}" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="9.4" r="2.9" fill="none" stroke="${P}" stroke-width="1.7"/><path d="M6.6 15.4h3M8.1 13.9v3M22.4 10.4h3.2M24 8.8v3.2M23 18.6h2" stroke="${P}" stroke-width="1.4" stroke-linecap="round"/>`,
  liner: ink('M0.8 19.4H31.2L28 28H4Z') + ink('M5 19.4V14.4H27V19.4M8 14.4V11H24.4V14.4', 1.5) + solid('M8.6 3.4H12V11H8.6ZM14.4 3.4H17.8V11H14.4ZM20.2 3.4H23.6V11H20.2Z') + ink('M7.6 23.6h.02M12 23.6h.02M16.4 23.6h.02M20.8 23.6h.02M25 23.6h.02', 2) + ink('M3 19V8M29 19V8', 1.25),
};

export const LANTERN: Art = {
  box: '0 0 20 28',
  art: '<path class="flame" d="M10 9.5c4 4.5 4.5 11.5 0 12.5c-4.5-1-4-8 0-12.5Z"/>'
    + '<path d="M5 24V11l5-5 5 5v13ZM3.5 24h13M10 6V3M7.5 3h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
};
