// Chart symbols, drawn on a 32 unit square. Ink is currentColor; magenta is the light.
import { svg } from './dom';

const flare = (d: string): string => `<path d="${d}" fill="var(--magenta)"/>`;
const ink = (d: string, w = 1.75): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d: string): string => `<path d="${d}" fill="currentColor"/>`;

const ICONS = {
  lamp: flare('M17 6.5L31 1.5L31 5.5ZM17 7.5L31 8L30 12Z') + ink('M9.5 12.5L7.5 27H18.5L16.5 12.5M8 12.5H18L16.5 10H9.5Z', 1.3) + ink('M10 10V5.5H16V10', 1.3) + flare('M8.8 5.5Q10 1.5 13 1.2Q16 1.5 17.2 5.5Z') + ink('M13.5 15.5H16.6M13.4 18H17M13.2 20.5H17.4M13 23H17.7M12.8 25.3H18M11 16V18M11 21V23', 1) + ink('M3 30Q8 25.5 13 27Q19 25 23 30Z', 1.3) + ink('M15 29.5L16.5 27M18 29.5L19 27.5', .9),
  mirror: flare('M17 10L31 3L31 9ZM17 13L31 13L30 18Z') + '<ellipse cx="12" cy="12" rx="5" ry="9.5" fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(-10 12 12)"/>' + ink('M9.5 14L14 7M9.8 17.5L14.6 10', .9) + ink('M5 30L11 21.5M19 30L13.5 21.5M8 26H16.5M3 30H21', 1.4),
  buoy: ink('M6 24H26L22 29H10ZM10 24L14 9H18L22 24', 1.4) + flare('M14 9L16 3L18 9Z') + solid('M12.6 20Q14 18.6 14 15.5Q14.4 13 16 12.8Q17.6 13 18 15.5Q18 18.6 19.4 20Z') + ink('M17 26H23.5M16.5 27.6H22.4M5 13Q3 17 5 21M27 13Q29 17 27 21M2 31H9M12 31H22M25 31H30', 1),
  field: ink('M3 29H29M8 29V17M16 29V11M24 29V17M16 22L12 18M16 24L20 20M8 24L5 21M24 24L27 21', 1.3) + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1"><circle cx="16" cy="5.5" r="2.6"/><circle cx="12.6" cy="8.6" r="2.6"/><circle cx="19.4" cy="8.6" r="2.6"/><circle cx="8" cy="12" r="2.3"/><circle cx="5.2" cy="15" r="2.3"/><circle cx="10.6" cy="15.2" r="2.3"/><circle cx="24" cy="12" r="2.3"/><circle cx="21.4" cy="15.2" r="2.3"/><circle cx="26.8" cy="15" r="2.3"/></g>',
  oil: ink('M9 4.5H23M9 27.5H23M9 4.5C5.5 12 5.5 20 9 27.5M23 4.5C26.5 12 26.5 20 23 27.5', 1.6) + ink('M6.8 10.5H25.2M6.3 13H25.7M6.3 19H25.7M6.8 21.5H25.2', 1.2) + ink('M13 5V10M12.5 13.5V18.5M13 22V27M19 5V10M19.5 13.5V18.5M19 22V27M22 6V10M23 14V18M22 22V26', .8),
  sloop: solid('M3 22.5L6 28.5H22L28 21.5L18 23.5H9Z') + ink('M15 23V2.5M14 5L8 3.5L3.5 20.5L14 21.5ZM16.5 5L29 19.5L16.5 21.5Z', 1.3) + ink('M9.5 5L7 20.5M11.8 6L10.5 21M19.5 10V20.5M22.5 13.5V20', .8),
  packet: solid('M2 21.5L5 28.5H24L30 20.5L20 23H9Z') + ink('M10 23V2M20 23V1M26 21L31.5 18', 1.3) + ink('M6.5 4.5H13.5L14 10H6ZM5.5 11.5H14.5L15 20H5ZM16.5 3.5H23.5L24 9.5H16ZM15.8 11H24.5L25 20H15.5ZM25 5L31 18L26 19Z', 1.1),
  freighter: solid('M1 20L4 28.5H28L31 19L24 21H8Z') + solid('M12 7H17L17.6 17H11.4Z') + ink('M5 21V6M26 20V6M7 20.5V16.5H23V20.5', 1.3) + ink('M14 5C12 2 9 4.5 8 2.5M15.5 5C15 1.5 11 2.5 10 .8', 1),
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
} as const;
export type IconName = keyof typeof ICONS;

export const icon = (name: IconName, cls = 'icon'): SVGSVGElement => svg('0 0 32 32', ICONS[name], cls);

/** One of the coast's lives. CSS puts the flame out. */
export const lantern = (): SVGSVGElement =>
  svg('0 0 20 28', '<path class="flame" d="M10 9.5c4 4.5 4.5 11.5 0 12.5c-4.5-1-4-8 0-12.5Z"/>'
    + '<path d="M5 24V11l5-5 5 5v13ZM3.5 24h13M10 6V3M7.5 3h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>', 'lantern');
