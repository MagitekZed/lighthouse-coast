// Core types for the simulation. Nothing under src/game/ may import Pixi, the
// DOM, audio, or anything outside src/game/ (enforced by ESLint).
//
// World space is continuous, y-down, 1600 x 1000 units. Buildings snap to 40u cells.

import type { Rules } from './rules';
import type { GiftId, Offered } from './gifts';
import type { TradeId } from './crew';
import type { Pledge } from './stops';
import type { Dealt } from './deal';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}
export type Polygon = readonly Vec2[];
export interface Edge {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}
export interface Cell {
  readonly col: number;
  readonly row: number;
}

// ── Ships ────────────────────────────────────────────────────────────────────
export type ShipKind = 'sloop' | 'packet' | 'freighter' | 'derelict' | 'liner';
export type ShipState = 'sailing' | 'aground' | 'home' | 'foundered';

export interface Ship {
  readonly id: number;
  readonly kind: ShipKind;
  /** Index into World.lanes. */
  readonly lane: number;
  state: ShipState;
  /** Distance travelled along the lane. */
  s: number;
  /** How far the current has carried the ship off its lane, world units. */
  offX: number;
  offY: number;
  x: number;
  y: number;
  heading: number;
  /** Previous step, for render interpolation. */
  px: number;
  py: number;
  pHeading: number;
  /** Seconds for which the ship still knows its course. Refilled by light. */
  fix: number;
  /** Seconds since the fix ran out (0 while the ship knows its course). */
  lostFor: number;
  /** Seconds for which flat water has lain round her aground. Set only once it has. */
  keptFor?: number;
  /** In a beam this step. */
  lit: boolean;
  /** Only in the afterglow of a mirror: it can hold a course by that, but not be refloated. */
  faint: boolean;
  /** The last two lamps to light it, by building id, and the seconds since each did. */
  lamps: [number, number];
  since: [number, number];
  /** Lit this step by one of those with the other close behind: it takes cross bearings. */
  crossed: boolean;
  /** Within earshot of a bell buoy this step. */
  heard: boolean;
  /** The harbour's horn reached it this step. */
  called: boolean;
  /** Seconds spent aground this grounding. */
  groundT: number;
  /** Seconds of light received while aground; fades slowly in the dark. */
  refloatT: number;
  /** On flat water now. */
  flat: boolean;
  /** Has been aground at least once, which changes what it pays. */
  scraped: boolean;
  /** Easing back to the lane after being refloated; cannot ground meanwhile. */
  returning: boolean;
  /** Seconds since the ship left play (home / foundered), for exit effects. */
  goneFor: number;
}

// ── Buildings ────────────────────────────────────────────────────────────────
export type BuildKind = 'lamp' | 'mirror' | 'buoy' | 'field';
export type LensKind = 'standard' | 'twin' | 'long';
export type Unlock = BuildKind | 'twin' | 'long';

export interface Building {
  readonly id: number;
  readonly kind: BuildKind;
  /** Where its foot stands. */
  readonly cell: Cell;
  /** Where it works from: a lamp's lantern, otherwise the middle of the cell. */
  readonly x: number;
  readonly y: number;
  /** Lamps: bearing at nightfall (the phase). Mirrors: fixed throw direction. */
  facing: number;
  /** Lamps only. */
  lens: LensKind;
  /** Lamps only: turns against the clock. */
  counter?: boolean;
  /** Lamps only: its lens is the one the crew fits for nothing. */
  freeLens?: boolean;
  /** Track cells from the harbour, inclusive. Empty for buoys and islets. */
  readonly path: readonly Cell[];
  /** Reached by jetty rather than track. */
  readonly jetty: boolean;
  /** Total oil spent on this building, for refunds. */
  paid: number;
  /** What it cost before its track and its lens. A gift may have changed the price since. */
  readonly base?: number;
  /** Night index of the day it was built (same-day removal is free). */
  readonly builtOn: number;
  /** Lamps, where there is flat water: left out tonight, and nights burned running until now. */
  dark?: boolean;
  nights?: number;
  /** Lamps only: false when there is no oil to light it tonight. Kept current all day. */
  fuelled: boolean;
}

// ── Maps ─────────────────────────────────────────────────────────────────────
export interface Reef {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}
/** Sand near the surface: no danger to a ship, and somewhere a buoy can be moored. */
export interface Bank {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}
/** A reef the sea has thrown up since the first night. */
export interface Shoal extends Reef {
  /** Night index it first appeared. */
  readonly from: number;
}
export interface LaneDef {
  readonly name: string;
  /** Coarse control points; smoothed at load. Ends at a harbour. */
  readonly points: readonly Vec2[];
  /** First night index on which ships use this lane (default 0). */
  readonly opens?: number;
}
/** How a chart lies: as it was drawn, turned over left to right, top to bottom, or both. */
export type Flip = 'plain' | 'across' | 'down' | 'round';
export type Weather = 'clear' | 'fog' | 'gale';
/** What kind of water a coast of a run lies in. It is all that is known of a coast further off than the next. */
export type WaterId = 'fair' | 'rough' | 'uncharted';
/** A rule that one coast of a run changes for all its nights, and what the last night of the whole watch is: see twists.ts. */
export type TwistId = 'badOil' | 'smoke' | 'green' | 'quarantine';
export type LastId = 'storm' | 'dark' | 'ship';
export interface Convoy {
  readonly lane: number;
  readonly kind: ShipKind;
  readonly count: number;
}
export interface NightDef {
  readonly ships: readonly Convoy[];
  /** Direction the water moves (radians, y-down). */
  readonly currentDir: number;
  /** World units per second. */
  readonly currentSpeed: number;
  readonly weather: Weather;
  /** Set on the last night of a run. */
  readonly last?: LastId;
}
export interface MapLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** Chart convention: water names are italic, land names upright. */
  readonly kind: 'water' | 'land';
  readonly size?: number;
  readonly angle?: number;
}
export type HintWhen =
  | 'day' // from the start of the day
  | 'night' // from the start of the night
  | 'placed' // day, once something has been built today
  | 'today' // all day, after either of those
  | 'aground' // night, while a ship is aground
  | 'kept'; // night, while flat water keeps a ship aground
export interface HintDef {
  readonly night: number;
  readonly when: HintWhen;
  readonly text: string;
  /** World point the note's leader line points to. */
  readonly at?: Vec2;
  /** Said only until one of these stands: it asks for it. */
  readonly until?: BuildKind;
}
export interface PresetBuilding {
  readonly kind: BuildKind;
  /** Where its foot stands. */
  readonly cell: Cell;
  readonly facing?: number;
  readonly lens?: LensKind;
  /** Lamps: turns against the clock. */
  readonly counter?: boolean;
  /** Lamps, where there is flat water: nights burned running before the first. */
  readonly nights?: number;
}
/** What a run brings to a coast. */
export interface RunTerms {
  /** Which leg of the run it is, from 0. */
  readonly leg: number;
  /** The campaign coast it was made from. */
  readonly from: string;
  readonly water: WaterId;
  readonly twist?: TwistId;
  /** Draws the run's gifts. */
  readonly seed: number;
  /** Gifts it arrives with. */
  readonly gifts: readonly GiftId[];
  /** What was held out to it so far, once something agreed on the way has changed that; else it follows from `gifts`. */
  readonly offered?: Offered;
  /** Trades the crew has learnt. */
  readonly crew: readonly TradeId[];
  /** What was agreed on the quay about the ships that touch bottom on its first nights. */
  readonly pledge: Pledge | null;
  /** The Rich Ship was let go, and sails again on the run's last night. */
  readonly letGo?: true;
}
export interface MapDef {
  readonly id: string;
  readonly name: string;
  /** One line on the chart index. */
  readonly blurb: string;
  /** Low ground: buildable, ships ground on it, light passes over it. */
  readonly land: readonly Polygon[];
  /** High ground inside the land: unbuildable, BLOCKS LIGHT. */
  readonly ridges: readonly Polygon[];
  /** Flat inland ground where colza grows. */
  readonly meadows: readonly Polygon[];
  readonly reefs: readonly Reef[];
  /** How far from any shore the water is shallow, where that is not the usual `SHELF`. Rock stands up out of deep water. */
  readonly shelf?: number;
  /** Shallow water anywhere else. Those that overlap make one bank. */
  readonly banks?: readonly Bank[];
  /** Harbour: the root of every track. Must be on land beside the water. */
  readonly harbour: Cell;
  readonly lanes: readonly LaneDef[];
  readonly nights: readonly NightDef[];
  readonly startOil: number;
  readonly stipend: number;
  readonly lives: number;
  readonly unlocks: readonly Unlock[];
  readonly preset?: readonly PresetBuilding[];
  /** Skip the first day and open at nightfall (the opening tutorial). */
  readonly opensAtNight?: boolean;
  /** Lamp count at or under which the Steady Hand mark is earned. */
  readonly steadyLamps: number;
  readonly labels: readonly MapLabel[];
  readonly hints: readonly HintDef[];
  /** Where this coast departs from the usual rules. */
  readonly rules?: Partial<Omit<Rules, 'stipend'>>;
  /** Endless coast: nights beyond the list are generated. */
  readonly endless?: boolean;
  /** Which way this chart has been turned over, if at all. Everything on it already lies as it should. */
  readonly flip?: Flip;
  /** Shoals rise here overnight: the first night index that wakes to a new one, and the first that wakes to two. */
  readonly shoals?: { readonly from: number; readonly twice: number };
  /** Set on a coast of a run. */
  readonly run?: RunTerms;
  /** Set on a challenge. */
  readonly dealt?: Dealt;
  /** Oil that fields on coasts already left send, dawn by dawn (default none). */
  readonly sent?: readonly number[];
}

// ── Light ────────────────────────────────────────────────────────────────────
/** Anything throwing light this step. The renderer draws exactly these. */
export interface Emitter {
  /** Building id. */
  readonly id: number;
  readonly kind: 'lamp' | 'mirror';
  x: number;
  y: number;
  /** Bearing of beam 0; others are evenly spaced. */
  bearing: number;
  prevBearing: number;
  beams: number;
  halfArc: number;
  /** How far it reaches now; and by itself, and in the keeper's hand. */
  range: number;
  reach: number;
  grasp: number;
  /** Lamps: 1 with the clock, -1 against it. */
  readonly spin: 1 | -1;
  /** Lamps: true when fuelled, unless this hour of the night has put it out. Mirrors: throwing light, whether struck or still glowing. */
  on: boolean;
  /** Mirrors: light that began at a burning lamp falls on it this step. Only that is ever passed on. */
  struck: boolean;
  /** Mirrors: seconds of afterglow left. */
  ember: number;
  /** Smoothed 0..1 brightness, for the renderer. */
  glow: number;
  /** Lamps: under the keeper's hand. */
  held: boolean;
  /** Lamps: seconds it may still be held for no oil. */
  free: number;
  /** Lamps: beside a field, by rules under which that feeds it, so that holding it burns nothing. */
  readonly fed: boolean;
}
/** A bell buoy at night. */
export interface Bell extends Vec2 {
  /** Seconds for which it is still heard further. */
  awake: number;
}

// ── Events (drained by audio and effects) ────────────────────────────────────
export type SimEvent =
  | { readonly type: 'flash'; readonly emitter: number; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'spawn'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'lost'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'aground'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'refloat'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'home'; readonly ship: number; readonly x: number; readonly y: number; readonly pay: number }
  | { readonly type: 'foundered'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'hold'; readonly emitter: number }
  | { readonly type: 'release'; readonly emitter: number }
  | { readonly type: 'lash'; readonly emitter: number }
  | { readonly type: 'mind'; readonly emitter: number; readonly ship: number }
  | { readonly type: 'horn' }
  | { readonly type: 'crossed'; readonly ship: number; readonly x: number; readonly y: number }
  | { readonly type: 'woken'; readonly x: number; readonly y: number }
  | { readonly type: 'dry' }
  /** The tide has turned right round. */
  | { readonly type: 'turned' }
  /** A lamp has gone out, burns low, or is as it was. */
  | { readonly type: 'out' | 'low' | 'relit'; readonly emitter: number };
