// Chart symbols, drawn on a 32 unit square. Ink is currentColor; magenta is the light.
import { svg } from './dom';

const flare = (d: string): string => `<path d="${d}" fill="var(--magenta)"/>`;
const ink = (d: string, w = 1.75): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d: string): string => `<path d="${d}" fill="currentColor"/>`;

const ICONS = {
  lamp: flare('M14 18C18 10 23 5 29 3C28 10 23 15 14 18Z') + '<circle cx="12" cy="20" r="3.2" fill="currentColor"/>' + ink('M12 13v-2M12 29v-2M5 20H3M7 15l-1.5-1.5M7 25l-1.5 1.5M17 25l1.5 1.5'),
  mirror: flare('M18 15L30 4L30 12Z') + ink('M9 7L23 24', 3) + ink('M3 27L15 16') + ink('M7 11l-3 1M11 16l-3 1M15 21l-3 1', 1.25),
  buoy: ink('M5 25h8M19 25h8') + '<circle cx="16" cy="25" r="2.6" fill="none" stroke="currentColor" stroke-width="1.75"/>' + solid('M10 21C13 19 12 9 16 9C20 9 19 19 22 21Z') + ink('M16 9V6M6 10c-1.5 2-1.5 5 0 7M26 10c1.5 2 1.5 5 0 7'),
  field: ink('M16 28V15M7 28V20M25 28V20M16 23l-4-3M16 23l4-3') + '<g fill="var(--colza)" stroke="currentColor" stroke-width="1.25"><circle cx="16" cy="10" r="5"/><circle cx="7" cy="17" r="3.5"/><circle cx="25" cy="17" r="3.5"/></g>',
  oil: ink('M9 5h14M9 27h14M9 5C6 12 6 20 9 27M23 5c3 7 3 15 0 22M7 12h18M7 20h18'),
  sloop: ink('M5 22h22l-4 6H9Z') + solid('M15 4v15H6Z') + ink('M18 8l7 11h-7Z'),
  packet: ink('M3 22h26l-4 6H7Z') + solid('M11 6v13H4ZM20 4v15h-7Z') + ink('M23 8l6 11h-6Z'),
  freighter: ink('M2 19h28l-3 9H5Z') + solid('M6 11h6v6H6ZM14 11h6v6h-6Z') + ink('M24 17V8h4v9'),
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
