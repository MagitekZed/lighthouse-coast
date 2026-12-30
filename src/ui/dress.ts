// What the panels wear: every picture in the interface that changes with the theme. The
// rest of the interface is built once and stays; changing the dress only redraws these.
import type { GiftId } from '../game/gifts';
import type { TradeId } from '../game/crew';
import type { StopId } from '../game/stops';
import type { TwistId, WaterId } from '../game/types';
import type { StampId } from '../app/story';
import { svg } from './dom';

/** On a 32 unit square. Ink is currentColor. */
export type IconName =
  | 'lamp' | 'mirror' | 'buoy' | 'field' | 'oil' | 'sloop' | 'packet' | 'freighter' | 'derelict'
  | 'tide' | 'clear' | 'fog' | 'gale' | 'pause' | 'close' | 'turnBack' | 'turnOn'
  | 'allHome' | 'clockwork' | 'steadyHand' | 'byEye' | 'trueEye'
  | GiftId | StopId | TradeId | 'crew'
  /** On the map of a run: the water a coast lies in, and a stop on the way that is still to be found out. */
  | WaterId | 'call'
  /** What a coast's nights bring besides, and the last nights of a run. The liner is the Great Ship herself. */
  | TwistId | 'storm' | 'dark' | 'liner';

export type { StampId };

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
  /** On the envelope of each letter. */
  readonly stamps: Readonly<Record<StampId, string>>;
  /** What the last keeper drew on each page of the log. */
  readonly leaves: Readonly<Record<StampId, string>>;
  /** What is met at each stop of a run. */
  readonly scenes: Readonly<Record<StopId, string>>;
}
/** What each kind of picture is drawn on. */
const BOX = { icons: '0 0 32 32', stamps: '0 0 60 72', leaves: '0 0 480 140', scenes: '0 0 800 240' } as const;
type Folder = keyof typeof BOX;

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
  for (const el of root.querySelectorAll('.sea')) el.innerHTML = dress.sketchSea;
  for (const fit of fitters) fit(dress);
}

function paint(el: SVGSVGElement): SVGSVGElement {
  const [folder, name] = el.dataset['art']!.split('/') as [Folder | 'lantern', string];
  const { box, art } = folder === 'lantern' ? worn!.lantern : { box: BOX[folder], art: (worn![folder] as Readonly<Record<string, string>>)[name]! };
  el.setAttribute('viewBox', box);
  el.innerHTML = art;
  return el;
}
const drawn = (path: string, cls: string): SVGSVGElement => {
  const el = svg('0 0 32 32', '', cls);
  el.dataset['art'] = path;
  return worn ? paint(el) : el;
};

export const icon = (name: IconName, cls = 'icon'): SVGSVGElement => drawn(`icons/${name}`, cls);
export const lantern = (): SVGSVGElement => drawn('lantern', 'lantern');
/** A picture that fills its frame, however the frame is shaped. */
const framed = (path: string): SVGSVGElement => {
  const el = drawn(path, 'art');
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  return el;
};
export const stamp = (id: StampId): SVGSVGElement => framed(`stamps/${id}`);
export const leaf = (id: StampId): SVGSVGElement => framed(`leaves/${id}`);
export const scene = (id: StopId): SVGSVGElement => framed(`scenes/${id}`);
export const sketchSea = (): string => worn?.sketchSea ?? '';
