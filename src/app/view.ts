// What the player is looking at and pointing to: everything the renderer, UI and
// audio need that is not part of the simulation. Owned by the controller.
import type { BuildKind, Cell, MapDef, SimEvent, Vec2 } from '../game/types';
import type { Quote } from '../game/build';
import type { Forecast } from '../game/forecast';
import type { Reach } from '../game/night';
import type { Marks, Session } from '../game/session';
import type { BoonId } from '../game/endless';
import type { LensKind } from '../game/types';

export type Screen = 'title' | 'charts' | 'play';

export interface Ghost {
  readonly kind: BuildKind;
  readonly cell: Cell;
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  readonly quote: Quote;
  /** Pressed and dragging to aim, not merely hovering. */
  readonly aiming: boolean;
  /** Tonight's forecast as if this were built; null while refused. */
  readonly forecast: Forecast | null;
}

export interface Settings {
  music: number;
  effects: number;
  reducedMotion: boolean;
  /** Softens the paper-white beams. */
  dimLight: boolean;
}

export interface View {
  screen: Screen;
  tool: BuildKind | null;
  ghost: Ghost | null;
  /** Building ids. */
  selected: number | null;
  hover: number | null;
  /** Dragging a placed lamp's or mirror's aim handle. */
  aiming: boolean;
  /** Pointer in world units, or null when off the chart. */
  pointer: Vec2 | null;
  /** Night: the lamp that would answer a press at the pointer. */
  reach: Reach | null;
  paused: boolean;
  speed: 1 | 2 | 3;
  settings: Settings;
}

/** Progress kept between visits. */
export interface Progress {
  marks: Record<string, Marks>;
  /** Index of the furthest unlocked campaign map. */
  unlocked: number;
  bestNights: number;
  bestHome: number;
  /** Nights reached on coasts in progress, by map id. */
  underway: Record<string, number>;
  /** The coast played most recently, if it is still in progress. */
  resume: { mapId: string; name: string; night: number } | null;
}

/** Everything the UI may ask for. */
export interface Actions {
  openCharts(): void;
  openTitle(): void;
  playMap(map: MapDef): void;
  resume(): void;
  chooseTool(kind: BuildKind | null): void;
  select(id: number | null): void;
  setLens(id: number, lens: LensKind): void;
  remove(id: number): void;
  turn(id: number, by: number): void;
  lightLamps(): void;
  beginDay(): void;
  takeBoon(id: BoonId): void;
  retryNight(): void;
  restartCoast(): void;
  setPaused(paused: boolean): void;
  setSpeed(speed: 1 | 2 | 3): void;
  setSettings(next: Partial<Settings>): void;
}

export interface ScreenPoint { readonly x: number; readonly y: number; readonly scale: number }

// ── Module contracts ─────────────────────────────────────────────────────────
export interface IRenderer {
  init(mount: HTMLElement): Promise<void>;
  /** Draw one frame. `alpha` is progress to the next sim step; `dt` real seconds. */
  draw(session: Readonly<Session>, view: Readonly<View>, alpha: number, dt: number): void;
  /** One-shot effects for things that just happened. */
  events(events: readonly SimEvent[], session: Readonly<Session>): void;
  /** CSS pixels <-> world units. */
  toWorld(cssX: number, cssY: number): Vec2;
  toScreen(p: Vec2): ScreenPoint;
}
export interface IUi {
  /** Called every frame; must touch the DOM only when something changed. */
  update(session: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): void;
}
export type UiSound = 'hover' | 'press' | 'place' | 'refuse' | 'remove' | 'tick' | 'solved' | 'dusk' | 'dawn' | 'won' | 'lost';
export interface IAudio {
  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void;
  events(events: readonly SimEvent[], session: Readonly<Session>): void;
  update(session: Readonly<Session>, view: Readonly<View>, dt: number): void;
  play(sound: UiSound): void;
}

// ── Shared pointer geometry ──────────────────────────────────────────────────
/** World distance from a lamp to its aim handle: far enough to grab on a small screen. */
export const handleReach = (scale: number): number => Math.max(70, 44 / scale);
/** World radius within which a press by day picks something up. */
export const grabRadius = (scale: number): number => Math.max(22, 20 / scale);
