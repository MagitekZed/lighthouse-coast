// What a print has to supply. PixiRenderer decides what is on the chart, where it stands,
// in what order and when; a print decides only how each thing is drawn. One print is one
// way of drawing the whole game: see src/themes.
import type { BufferImageSource, Container, Geometry, Shader, TextStyleOptions, TextureSource, UniformGroup, WebGLRenderer } from 'pixi.js';
import type { Panel, ScreenPoint, View } from '../app/view';
import type { Night } from '../game/night';
import type { Session } from '../game/session';
import type { LensKind, Vec2 } from '../game/types';
import type { World } from '../game/world';
import type { Spell } from './failing';
import type { Field } from './field';
import type { Due, DueSize } from './due';
import type { Call } from './lay';
import type { Name } from './names';
import type { Pen } from './Pen';
import type { LanePlan, PlannedLight, Rehearsal } from './plan';
import type { Afloat, Effect, EffectLives, Effects, HandPose, HullLengths, Rescue, Wake } from './sailing';
import type { TrackMap } from './track';

/** World to css pixels: scale, then offset. */
export interface Fit { readonly s: number; readonly x: number; readonly y: number }
export interface Page {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly fit: Fit;
  /** Where the panels lie over the chart, in world units. */
  readonly panels: readonly Panel[];
}

/** Everything the renderer lends a print. It outlives the print, so none of it is the print's to destroy. */
export interface Bench {
  /** Uniforms every shader may read: see `PLATE` in glsl.ts. */
  readonly frame: UniformGroup;
  readonly mask: TextureSource;
  readonly ghost: TextureSource;
  readonly field: BufferImageSource;
  readonly noise: BufferImageSource;
  /** A unit square, for shaders that cover the page. */
  readonly quad: Geometry;
}

export interface Tower {
  /** Where its light leaves from. */
  readonly x: number;
  readonly y: number;
  /** How far below that is the middle of the cell it stands in. */
  readonly drop: number;
  readonly bearing: number;
  readonly lens: LensKind;
  /** It has oil tonight, and has not gone out. */
  readonly live: boolean;
  /** 0..1: how strongly the lantern burns; nothing by day. */
  readonly lit: number;
  readonly time: number;
  readonly alpha: number;
}

/** A lane that is open, and whether any ship sails it tonight. */
export interface Route { readonly lane: World['lanes'][number]; readonly path: readonly number[]; readonly used: boolean }

/** The vocabulary of marks. World units throughout. */
export interface Marks {
  /** Bow to stern, as drawn. */
  readonly hulls: HullLengths;
  /** Symbols stand up from the page: nearer ones go in front, and the last row may overlap the frame. */
  readonly upright: boolean;
  /** The most that symbols are ever enlarged on a small chart: see `stature` in fit.ts. */
  readonly tallest: number;
  /** How far the clock beside a failing lamp reaches from its middle, before it is enlarged. */
  readonly clockSize: number;
  /** How large the Great Ship is printed by day, before she is enlarged. */
  readonly dueSize: DueSize;
  readonly effectLife: EffectLives;
  readonly effectWords: ConstructorParameters<typeof Effects>[1];

  // By day
  reach(wash: Pen, pen: Pen, light: PlannedLight, w: World): void;
  /** `woken`: how far off it is heard once light has struck it; nothing where light does not wake bells. */
  earshot(wash: Pen, pen: Pen, x: number, y: number, woken: number): void;
  spot(pen: Pen, x: number, y: number, water: boolean): void;
  /** A shoal that was not there yesterday: `r` is as wide as it is drawn. */
  risen(pen: Pen, x: number, y: number, r: number): void;
  forecast(pen: Pen, lanes: readonly LanePlan[], clock: number, alpha: number): void;
  /** Tonight's uncharted lanes, beside any charted ones: where ships sail and which way, and no more. */
  unseen(pen: Pen, lanes: readonly Route[], alpha: number): void;
  /** The Great Ship, who sails tonight: herself, small, beside the mouth of her channel and pointing to it. */
  due(pen: Pen, her: Due, alpha: number): void;
  rehearse(pen: Pen, r: Rehearsal): void;
  /** Which way round a lamp turns, where that can be chosen. */
  turning(pen: Pen, x: number, y: number, spin: 1 | -1): void;
  /** Two lamps that make a matched pair, from lantern to lantern. */
  pair(pen: Pen, a: Vec2, b: Vec2): void;
  brackets(pen: Pen, x: number, y: number, why: 'hover' | 'selected' | 'placing'): void;
  /** The ring that turns a light: `scale` is css pixels to a world unit. */
  handle(pen: Pen, x: number, y: number, facing: number, strong: boolean, scale: number): void;
  refused(pen: Pen, x: number, y: number): void;

  // Built things
  track(pen: Pen, cells: TrackMap, fresh: boolean): void;
  jetty(pen: Pen, f: Field, x: number, y: number, alpha: number): void;
  field(pen: Pen, x: number, y: number, alpha: number): void;
  /** What runs from a field to the foot of a tower it feeds. */
  feed(pen: Pen, field: Vec2, foot: Vec2, alpha: number): void;
  /** What a lit lantern throws about itself on the page, laid under whatever feeds the tower. */
  glow(pen: Pen, t: Tower): void;
  lighthouse(pen: Pen, t: Tower): void;
  /**
   * A clock of the whole night, dusk and dawn at the top, beside a lamp that will fail: its dark part is the part of the
   * night in which the lamp is out, or burns low. `now` is how much of the night has gone; null by day.
   */
  clock(pen: Pen, x: number, y: number, spell: Spell, now: number | null): void;
  /** `glow` 0..1: how strongly it is throwing light right now; null where no lamp can ever strike it. */
  mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha: number): void;
  /** `earshot` is how far off it is heard now, nothing where it is silent, and `awake` whether that is because light woke it. */
  buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha: number, earshot: number, awake: boolean): void;
  harbour(pen: Pen, w: World, f: Field, time: number, night: boolean): void;
  /** How far the harbour's horn is heard, by day and by night, and its call on the way there. */
  horn(pen: Pen, harbour: Vec2, earshot: number, call: Call): void;

  // By night
  /** The Great Storm, over the water and under everything that matters. `lean` is the way it drives. */
  rain(pen: Pen, strength: number, clock: number, lean: 1 | -1): void;
  /** The rope on a lamp tied in place. */
  lashing(pen: Pen, t: Pick<Tower, 'x' | 'y' | 'drop' | 'bearing'>): void;
  /** A lamp that stays on a ship though nobody holds it. `left` 0..1 is how much of its time remains. */
  minding(pen: Pen, lamp: Vec2, ship: Vec2, length: number, left: number): void;
  /** `alpha` is how far night has closed over the forecast. */
  lanes(pen: Pen, lanes: readonly Route[], alpha: number): void;
  wake(pen: Pen, wake: Wake, length: number, alpha: number): void;
  /** The water a ship still knows, from its middle to exactly where that runs out. */
  course(pen: Pen, path: readonly number[], length: number, short: boolean): void;
  drift(pen: Pen, path: readonly number[], length: number): void;
  ship(pen: Pen, at: Afloat, n: Night, moving: boolean): void;
  /** Boats coming for a ship that flat water keeps aground, and round her how long they still need. */
  boats(pen: Pen, at: Afloat, rescue: Rescue, clock: number): void;
  hand(pen: Pen, pose: HandPose, clock: number): void;
  wreck(pen: Pen, x: number, y: number, scale: number, alpha: number): void;
  /** `t` runs 0 to 1 over its life, `out` the same but easing. */
  effect(pen: Pen, e: Effect, t: number, out: number): void;
}

/** The few words printed on the chart that change: forecast shares, pay, and what a print cries out. */
export interface NoteStyle {
  readonly type: Partial<TextStyleOptions>;
  readonly halo: number;
  size(scale: number): number;
  /** Fill, then halo. */
  readonly shareDay: readonly [number, number];
  readonly shareNight: readonly [number, number];
  /** Room for each figure of a share, as a part of its height. */
  readonly wide: number;
  /** How far a cross reaches from its middle, in world units. */
  readonly cross: number;
  /** `clear` is the least room, in css pixels, that a word needs from what it is about. */
  shout(e: Effect, t: number, at: ScreenPoint, clear: number): { fill: number; halo: number; alpha: number; big: number; y: number };
}

/** Time as one frame sees it. `run` is nothing while paused; `still` is reduced motion. */
export interface Moment { readonly run: number; readonly still: boolean; readonly alpha: number }

export interface Print {
  /** Behind everything. */
  readonly ground: number;
  /** How fast the memory of a beam fades. */
  readonly fade: number;
  readonly marks: Marks;
  readonly notes: NoteStyle;
  /** Drawn to the mask: r is how brightly each pixel is lit. */
  readonly light: Container;
  /** Drawn to the page. */
  readonly scene: Container;
  /** Washes, marks, and whatever the keeper is handling. The last two may be one pen. */
  readonly wash: Pen;
  readonly pen: Pen;
  readonly top: Pen;
  /** Shaders that read the fading memory of the beams, which is a different texture every frame. */
  readonly remembering: readonly Shader[];

  /** `title`: the chart is only the picture behind the title. */
  fit(width: number, height: number, title: boolean): Fit;
  /** Another coast. */
  load(w: World, f: Field): void;
  /** Another size of page. */
  lay(page: Page): void;
  /** Before anything is drawn: bring whatever is drawn seldom up to date. */
  prepare(s: Readonly<Session>, view: Readonly<View>): void;
  /** Fill `light`. `lit` is null while no lamp burns, `plan` what the lamp in hand would light. */
  cast(w: World, lit: Night | null, plan: PlannedLight | null, moment: Moment): void;
  /** Names as they are printed now, for other lettering to keep off. */
  readonly names: readonly Name[];
  /** The compass printed on open water, if there was room for one. */
  readonly rose: (Vec2 & { readonly r: number }) | null;
  /** How much of the chart along each edge its frame hides, in world units. */
  readonly rim: number;
  /** Anything else to draw off the page once the light is known. */
  extra?(renderer: WebGLRenderer): void;
  /** After the marks, before the page is printed. */
  finish?(s: Readonly<Session>, effects: Effects, moment: Moment): void;
  /** The browser lost what was drawn on 2D canvases. */
  reprint(): void;
  destroy(): void;
}
