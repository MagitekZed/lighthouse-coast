// What the player is looking at and pointing to: everything the renderer, UI and
// audio need that is not part of the simulation. Owned by the controller.
import type { BuildKind, Building, Cell, MapDef, SimEvent, Vec2 } from '../game/types';
import { cellsOf, offSquare } from '../game/world';
import type { Quote } from '../game/build';
import type { Forecast, Part } from '../game/forecast';
import type { Reach } from '../game/night';
import { DAWN_READY, type Badges, type Marks, type Session } from '../game/session';
import type { Run } from '../game/run';
import type { BoonId } from '../game/endless';
import type { GiftId } from '../game/gifts';
import type { ChoiceId } from '../game/stops';
import type { LensKind } from '../game/types';
import type { PrintId } from '../themes/prints';
import type { Theme } from '../themes/theme';
import { CAMPAIGN } from '../game/maps';
import type { Watch } from './watches';
import type { Paper } from './story';

export type Screen = 'title' | 'charts' | 'watch' | 'play';

export interface Ghost {
  readonly kind: BuildKind;
  /** Where its foot will stand. */
  readonly cell: Cell;
  /** Where it will work from, as in `Building`. */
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
  /** The print the player chose, always one they have earned. None chosen means the first. */
  print?: PrintId;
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
  /** By day, on a night that changes part-way: which part of it the chart is showing; null for the whole night, and less than nothing to count from its end. Ask `partIndex`. */
  part?: number | null;
  /** Pointer in world units, or null when off the chart. */
  pointer: Vec2 | null;
  /** Night: the lamp that would answer a press at the pointer. */
  reach: Reach | null;
  paused: boolean;
  speed: 1 | 2 | 3;
  settings: Settings;
  /** The print in use, or on its way: not the one chosen in `settings` if that could not be fetched. */
  print?: PrintId;
  /** The Long Watch in progress, in play or waiting; null when there is none. */
  run: Run | null;
  /** Seconds of the count on leaving a coast that have been shown: see leaving.ts. */
  count: number;
  /** The gift marked, of those on offer: it is taken only when the choice is confirmed. */
  choice?: BoonId | GiftId | null;
  /** The gifts on offer have been put aside to look at the chart. */
  aside?: boolean;
  /** The coast marked, of those that may come next: which of `aheadOf(run)`. Where there is only one it always is. */
  fork?: number | null;
  /** A coast is left and counted, and the way on from it is being looked at. */
  choosing?: boolean;
  /** The answer marked at a stop. */
  answer?: ChoiceId | null;
  /** A letter or a page of the log is being read. The coast behind it waits. */
  reading?: Paper | null;
  /** The browser refused the last save, so a run or a challenge lasts only as long as the page is open. */
  unsaved: boolean;
}

/** Which part of tonight the chart shows, of this forecast; null for the whole night. A lamp more or less may leave more parts or fewer than there were. */
export function partIndex({ parts }: Forecast, { part }: Readonly<View>): number | null {
  if (typeof part !== 'number' || parts.length === 0) return null;
  return Math.max(0, Math.min(parts.length - 1, part < 0 ? parts.length + part : part));
}
export function shownPart(f: Forecast, view: Readonly<View>): Part | null {
  const i = partIndex(f, view);
  return i === null ? null : f.parts[i]!;
}

/** The run the coast on screen belongs to, if it does. */
export const runInPlay = (session: Readonly<Session>, view: Readonly<View>): Run | null =>
  (view.run?.session === session ? view.run : null);

/** Seconds for which a new coast says its name, and then for its card to be gone: see `.landfall` in ui.css. */
export const LANDFALL = { said: 2.6, gone: 3 };
/** Seconds from the end of a night until its report. */
export const reportWait = (s: Readonly<Session>, view: Readonly<View>): number =>
  (view.settings.reducedMotion ? 0.5 : s.phase === 'lost' ? 1.4 : DAWN_READY);
/** Gifts are held out now, by day only once the coast has said its name. They may have been put aside. */
export const offering = (s: Readonly<Session>, view: Readonly<View>): boolean => s.boons.length > 0
  && ((s.phase === 'dawn' && s.phaseT >= reportWait(s, view)) || (s.phase === 'day' && s.clock >= LANDFALL.gone));

/** What Continue goes back to: whatever was played last, or failing that whatever there is. */
export function nextUp(progress: Readonly<Progress>, run: Readonly<Run> | null): 'run' | 'coast' | null {
  if (run && run.stage !== 'setting-out' && (progress.last === 'run' || !progress.resume)) return 'run';
  return progress.resume ? 'coast' : null;
}

/** Progress kept between visits. */
export interface Progress {
  marks: Record<string, Marks>;
  /** What challenges have earned, by the id of the campaign coast. A badge once earned stays. */
  challenges: Record<string, Badges>;
  /** Index of the furthest unlocked campaign map. */
  unlocked: number;
  bestNights: number;
  bestHome: number;
  /** Nights reached on coasts in progress, by map id. A challenge has one of its own: see `challengeId`. */
  underway: Record<string, number>;
  /** The coast played most recently, if it is still in progress. */
  resume: { mapId: string; name: string; night: number; challenge?: true } | null;
  /** Which was played most recently, a coast of its own or a run. */
  last: 'coast' | 'run';
  /** The best runs so far, best first. */
  watches: Watch[];
  /** Notes about a run, letters and pages of the log that have been read: each is given only once. */
  told: string[];
  /** Prints earned by finishing the campaign as it then was: they stay when it grows. */
  prints?: PrintId[];
  /** Earned prints the player has been shown. */
  printsSeen?: PrintId[];
}

/** May this coast of the campaign be played? Coasts are added between others, so one kept or begun before that stays open. */
export function isOpen({ unlocked, marks, underway }: Readonly<Progress>, i: number): boolean {
  const [before, map] = [CAMPAIGN[i - 1], CAMPAIGN[i]!];
  return i <= unlocked || Boolean((before && marks[before.id]?.kept) || marks[map.id]?.kept || underway[map.id]);
}

/** Everything the UI may ask for. */
export interface Actions {
  openCharts(): void;
  openTitle(): void;
  /** The Long Watch: what it is, or where the one in progress stands. */
  openWatch(): void;
  playMap(map: MapDef): void;
  /** Take on the challenge of a campaign coast that is kept, or go on with the one in progress. */
  playChallenge(map: MapDef): void;
  resume(): void;
  chooseTool(kind: BuildKind | null): void;
  select(id: number | null): void;
  setLens(id: number, lens: LensKind): void;
  remove(id: number): void;
  turn(id: number, by: number): void;
  /** Set which way round a lamp turns. */
  setCounter(id: number, counter: boolean): void;
  /** Leave a lamp out tonight, or light it after all. */
  setDark(id: number, dark: boolean): void;
  lightLamps(): void;
  /** Show one part of a night that changes, or all of it. */
  showPart(part: number | null): void;
  /** Let go of the lamp in hand and leave it tied where it points. */
  lash(): void;
  beginDay(): void;
  /** Mark one of the gifts on offer. Another may still be marked instead. */
  choose(id: BoonId | GiftId): void;
  /** Take the one marked. At dawn that begins the day. */
  takeGift(): void;
  /** Put the gifts aside to look at the chart, or take them up again. */
  setAside(aside: boolean): void;
  retryNight(): void;
  /** From the first day again. A challenge is dealt afresh. */
  restartCoast(): void;
  /** Take up the run in progress, or see the way ahead of one that has not set out. */
  playRun(): void;
  /** Lay out another way. Any run in progress is lost. */
  newRun(): void;
  giveUpRun(): void;
  /** After a coast's last dawn: close its books and count them out. */
  leaveCoast(): void;
  /** Show the whole count at once. */
  skipCount(): void;
  /** Once a coast is counted: see the way on, or take it where there is only one. */
  lookAhead(): void;
  /** Mark one of the coasts that may come next. */
  chooseCoast(i: number): void;
  /** Set out for the one marked: from a coast that is left, only once it is all counted. */
  sailOn(): void;
  /** Mark an answer where the run is calling. */
  chooseAnswer(id: ChoiceId): void;
  /** Give it, and go on to the coast. */
  answer(): void;
  /** Take the night just gone for a dream, and wake on the morning before it. */
  wake(): void;
  /** Let a lost coast be lost instead. */
  giveIn(): void;
  /** Done with the letter or the page being read: go on to whatever comes after it. */
  putAway(): void;
  /** A note about the run has been read. */
  tell(note: string): void;
  setPaused(paused: boolean): void;
  setSpeed(speed: 1 | 2 | 3): void;
  setSettings(next: Partial<Settings>): void;
  /** The night is lifting off a print just earned. It does that once. */
  seePrint(id: PrintId): void;
}

export interface ScreenPoint { readonly x: number; readonly y: number; readonly scale: number }
/** An upright box, x and y its top left corner. */
export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** A piece of the interface over the chart. */
export interface Panel extends Box {
  /** There day and night. The rest come and go, so what they hide is only hidden for a while. */
  readonly always: boolean;
}

// ── Module contracts ─────────────────────────────────────────────────────────
export interface IRenderer {
  init(mount: HTMLElement): Promise<void>;
  /** Settles once the browser can draw: at once, unless it has lost its graphics for now. */
  ready(): Promise<void>;
  /** Change to another print between frames. Nothing is drawn before the first one. */
  wear(theme: Theme): void;
  /** Draw one frame. `alpha` is progress to the next sim step; `dt` real seconds. */
  draw(session: Readonly<Session>, view: Readonly<View>, alpha: number, dt: number): void;
  /** Print names clear of these. True if that is news, and the frame just drawn is out of date. */
  clearOf(panels: readonly Panel[]): boolean;
  /** One-shot effects for things that just happened. */
  events(events: readonly SimEvent[], session: Readonly<Session>): void;
  /** CSS pixels <-> world units. */
  toWorld(cssX: number, cssY: number): Vec2;
  toScreen(p: Vec2): ScreenPoint;
}
export interface IUi {
  /** Change to another print. Must come before the first update. */
  wear(theme: Theme): void;
  /** Called every frame; must touch the DOM only when something changed. */
  update(session: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): void;
  /** Where the panels lie, in css pixels. The same list until the coast, the print or the window changes. */
  readonly panels: readonly Panel[];
}
export type UiSound = 'hover' | 'press' | 'place' | 'refuse' | 'remove' | 'tick' | 'solved' | 'dusk' | 'dawn' | 'won' | 'lost'
  | 'coin' | 'lantern' | 'cask';
export interface IAudio {
  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void;
  events(events: readonly SimEvent[], session: Readonly<Session>): void;
  update(session: Readonly<Session>, view: Readonly<View>, dt: number): void;
  /** `step`: how far along a count this one is. Later ones sound higher. */
  play(sound: UiSound, step?: number): void;
}

// ── Shared pointer geometry ──────────────────────────────────────────────────
/** Aim snaps to eighths of a second of the turn; hold Shift for free aim. */
export const AIM_STOPS = 64;
/** World distance from a lamp to its aim handle: far enough to grab on a small screen. */
export const handleReach = (scale: number): number => Math.max(70, 44 / scale);
/** World radius within which a press by day picks something up. */
export const grabRadius = (scale: number): number => Math.max(22, 20 / scale);
/** How far a point is from the ground a building fills, lantern and foot alike; nothing on it. */
export function offBuilding(b: Pick<Building, 'kind' | 'cell'>, p: Vec2): number {
  return Math.min(...cellsOf(b.kind, b.cell).map((c) => offSquare(c, p)));
}
