// What the panels wear: every picture in the interface that changes with the theme. The
// rest of the interface is built once and stays; changing the dress only redraws these.
import type { GiftId } from '../game/gifts';
import type { TradeId } from '../game/crew';
import type { StopId } from '../game/stops';
import { svg } from './dom';

/** On a 32 unit square. Ink is currentColor. */
export type IconName =
  | 'lamp' | 'mirror' | 'buoy' | 'field' | 'oil' | 'sloop' | 'packet' | 'freighter' | 'derelict'
  | 'tide' | 'clear' | 'fog' | 'gale' | 'pause' | 'close' | 'turnBack' | 'turnOn'
  | 'allHome' | 'clockwork' | 'steadyHand' | 'byEye' | 'trueEye'
  | GiftId | StopId | TradeId | 'crew';

export interface Art { readonly box: string; readonly art: string }

export interface Dress {
  readonly icons: Readonly<Record<IconName, string>>;
  /** One of the coast's lives. CSS puts out whatever is classed `flame`. */
  readonly lantern: Art;
  readonly dial: {
    /** On a 160 unit square about 0 0, with groups `.lamps`, `.arrivals` and `.hand`, and a `.through` ring. */
    readonly face: string;
    /** Radii: where a lamp's tick ends, how far the next one like it moves in, and how long each is. */
    readonly lamp: { readonly end: number; readonly step: number; readonly length: number; readonly marked: number };
    readonly arrival: readonly [number, number];
  };
  readonly title: {
    readonly box: string;
    readonly fit: string;
    /** `wide`: how far the window runs past 16:10, in units of a picture 900 tall. */
    draw(wide: number): string;
  };
  /** The sea in each small print of a coast; the coast itself is styled by CSS. */
  readonly sketchSea: string;
}

let worn: Dress | null = null;
const fitters: ((d: Dress) => void)[] = [];

/** Runs now and again with every change of dress. The interface is built once, so nothing is ever taken off the list. */
export function onDress(fit: (d: Dress) => void): void {
  fitters.push(fit);
  if (worn) fit(worn);
}

export function wear(dress: Dress, root: HTMLElement): void {
  worn = dress;
  for (const el of root.querySelectorAll<SVGSVGElement>('svg[data-art]')) paint(el);
  for (const el of root.querySelectorAll('.sketch .sea')) el.innerHTML = dress.sketchSea;
  for (const fit of fitters) fit(dress);
}

function paint(el: SVGSVGElement): SVGSVGElement {
  const name = el.dataset['art'] as IconName | 'lantern';
  const { box, art } = name === 'lantern' ? worn!.lantern : { box: '0 0 32 32', art: worn!.icons[name] };
  el.setAttribute('viewBox', box);
  el.innerHTML = art;
  return el;
}
const drawn = (name: IconName | 'lantern', cls: string): SVGSVGElement => {
  const el = svg('0 0 32 32', '', cls);
  el.dataset['art'] = name;
  return worn ? paint(el) : el;
};

export const icon = (name: IconName, cls = 'icon'): SVGSVGElement => drawn(name, cls);
export const lantern = (): SVGSVGElement => drawn('lantern', 'lantern');
export const sketchSea = (): string => worn?.sketchSea ?? '';
