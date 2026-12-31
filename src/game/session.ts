// A sitting at one coast: day -> dusk -> night -> dawn, and what carries over.
// The app sends commands in; renderer, UI and audio only read.
import type { BuildKind, Building, Cell, Emitter, HintDef, LensKind, MapDef, NightDef, Shoal, Unlock, Vec2 } from './types';
import { DAWN_TIME, DUSK_TIME, LENS, PERIOD, TAU } from './tuning';
import { buildWorld, cellIndex, worksAt, type World } from './world';
import { basePrice, burnOf, harvest, quote, trackPrice, upkeep, type Quote } from './build';
import { forecastNight, unchartedLanes, type Forecast } from './forecast';
import { lineOfSight } from './geometry';
import { inBeam, makeEmitters } from './light';
import {
  holdLight, knowHours, lashLight, looseLight, makeNight, nightOver, releaseLight, resumeNight, saveNight, stepNight, tollOf, type Fate, type Night, type SavedNight,
} from './night';
import { hash } from './rng';
import type { Rules } from './rules';
import { BOONS, boonsFor, endlessNight, risingShoals, type BoonId } from './endless';
import { offersOf, rulesFor, type GiftId, type Taken } from './gifts';
import { settle } from './stops';

export type Phase = 'day' | 'dusk' | 'night' | 'dawn' | 'won' | 'lost';

export interface NightReport {
  readonly night: number;
  readonly home: number;
  readonly scraped: number;
  readonly lost: number;
  readonly earned: number;
  readonly harvest: number;
  readonly stipend: number;
  /** From fields on coasts already left. */
  readonly sent: number;
  /** Paid by the man on the quay; less than nothing where he collects. */
  readonly quay: number;
  /** Seconds spent holding a lamp. */
  readonly held: number;
  readonly wrecks: readonly Vec2[];
  /** What became of the derelict, on a night when one sailed. */
  readonly derelict?: Fate;
  /** And of the Great Ship. */
  readonly liner?: Fate;
}

/** Everything needed to resume from the start of a day. Plain JSON. */
export interface Snapshot {
  readonly mapId: string;
  readonly seed: number;
  readonly nightIndex: number;
  readonly oil: number;
  readonly lives: number;
  readonly buildings: readonly Building[];
  readonly reports: readonly NightReport[];
  readonly wrecks: readonly Vec2[];
  readonly shoals: readonly Shoal[];
  readonly gifts: readonly Taken[];
  readonly nextId: number;
  /** Some night on this coast has been begun more than once. */
  readonly twice: boolean;
  /** Set when saved at the dawn report: the gifts still on offer, if any. */
  readonly dawn?: readonly (BoonId | GiftId)[];
}

/** A sitting exactly as it stands, whatever the phase and in the middle of a night too. Plain JSON. */
export interface SavedSession extends Omit<Snapshot, 'dawn'> {
  readonly phase: Phase;
  readonly phaseT: number;
  readonly clock: number;
  readonly boons: readonly (BoonId | GiftId)[];
  readonly marks: Marks | null;
  readonly night: SavedNight | null;
  readonly morning: Snapshot;
}

export interface Marks {
  /** Finished the coast. */
  readonly kept: boolean;
  /** No ship lost. */
  readonly allHome: boolean;
  /** Last night won without touching a lamp. */
  readonly clockwork: boolean;
  /** Finished with few lighthouses. */
  readonly steadyHand: boolean;
}

/** What a challenge earns. */
export interface Badges {
  /** Finished the coast. */
  readonly kept: boolean;
  /** No ship lost, and no night begun twice. */
  readonly clean: boolean;
}

export interface Session {
  readonly map: MapDef;
  /** Replaced, never changed, when a shoal rises. */
  world: World;
  readonly seed: number;
  phase: Phase;
  /** Seconds in the current phase. */
  phaseT: number;
  /** Free-running clock for day-time rehearsal and ambience. */
  clock: number;
  nightIndex: number;
  /** Tonight, or the night just gone. */
  def: NightDef;
  oil: number;
  lives: number;
  buildings: Building[];
  night: Night | null;
  forecast: Forecast;
  reports: NightReport[];
  /** Wreck symbols, printed on the chart for good. */
  wrecks: Vec2[];
  /** Hazards the sea has added to this coast. */
  shoals: Shoal[];
  /** A note about what changed overnight. */
  notice: HintDef | null;
  /** Replaced, never changed, when a gift or a morning alters them. */
  rules: Rules;
  /** Gifts taken on this coast. What a run brought with it stands in `map.run`. */
  gifts: Taken[];
  /** Gifts on offer. Nothing else can be done until one is taken. */
  boons: (BoonId | GiftId)[];
  nextId: number;
  /** Some night on this coast has been begun more than once. */
  twice: boolean;
  dayStart: Snapshot;
  marks: Marks | null;
}

const nightDef = (map: MapDef, seed: number, i: number): NightDef =>
  map.nights[i] ?? (map.endless ? endlessNight(map, seed, i) : map.nights[map.nights.length - 1]!);

function shoalNotice(shoals: readonly Shoal[], night: number): HintDef | null {
  const fresh = shoals.filter((x) => x.from === night);
  if (fresh.length === 0) return null;
  const text = fresh.length > 1 ? 'Two new shoals rose overnight. Both are ringed on the chart.' : 'A new shoal rose here overnight.';
  return { night, when: 'day', text, at: fresh[0]! };
}

/** A run holds out gifts before its first day, and at the first dawn on every coast. */
function runOffers({ run }: MapDef, here: readonly Taken[]): GiftId[] {
  if (!run) return [];
  const { taken, turns } = run.offered ?? { taken: run.gifts, turns: [] };
  return offersOf(run.seed, [...taken, ...here.map((t) => t.id as GiftId)], turns);
}

function snapshotOf(s: Omit<Session, 'dayStart'>): Snapshot {
  return structuredClone({
    mapId: s.map.id, seed: s.seed, nightIndex: s.nightIndex, oil: s.oil, lives: s.lives,
    buildings: s.buildings, reports: s.reports, wrecks: s.wrecks, shoals: s.shoals, gifts: s.gifts, nextId: s.nextId, twice: s.twice,
  });
}

/** The state of play, still without a forecast. */
function setOut(map: MapDef, seed: number, from?: Snapshot): Session {
  const shoals = [...(from?.shoals ?? [])];
  const world = buildWorld(map, shoals);
  const buildings: Building[] = [];
  let nextId = 1;
  if (!from) {
    for (const p of map.preset ?? []) {
      const q = quote(world, buildings, Infinity, p.kind, p.cell);
      buildings.push({
        id: nextId++, kind: p.kind, cell: p.cell, ...worksAt(p.kind, p.cell), facing: p.facing ?? 0,
        lens: p.lens ?? 'standard', path: q.path, jetty: q.jetty, paid: 0, builtOn: -1, fuelled: true,
        ...(p.counter && { counter: true }), ...(p.nights && { nights: p.nights }),
      });
    }
  }
  const base = {
    map, world, seed: from?.seed ?? seed, phase: (from?.dawn ? 'dawn' : 'day') as Phase, phaseT: 0, clock: 0,
    nightIndex: from?.nightIndex ?? 0,
    def: nightDef(map, from?.seed ?? seed, from?.nightIndex ?? 0),
    oil: from?.oil ?? map.startOil, lives: from?.lives ?? map.lives,
    buildings: from ? structuredClone(from.buildings) as Building[] : buildings,
    night: null, forecast: { lanes: [], trouble: 0, ships: 0, uncharted: [], unknown: 0, parts: [], liner: null },
    reports: [...(from?.reports ?? [])], wrecks: [...(from?.wrecks ?? [])],
    shoals, notice: shoalNotice(shoals, from?.nightIndex ?? 0),
    rules: rulesFor(map, from?.gifts ?? [], from?.nightIndex ?? 0), gifts: [...(from?.gifts ?? [])],
    boons: from ? [...(from.dawn ?? [])] : map.run?.leg === 0 ? runOffers(map, []) : [], nextId: from?.nextId ?? nextId, twice: from?.twice ?? false, marks: null,
  };
  return { ...base, dayStart: snapshotOf(base) };
}

export function newSession(map: MapDef, seed = map.dealt?.seed ?? hash(map.id), from?: Snapshot): Session {
  const s = setOut(map, seed, from);
  refresh(s);
  if (map.opensAtNight && s.nightIndex === 0 && s.phase === 'day') lightLamps(s);
  return s;
}

export const saveSession = (s: Session): SavedSession => ({
  ...snapshotOf(s),
  ...structuredClone({ phase: s.phase, phaseT: s.phaseT, clock: s.clock, boons: s.boons, marks: s.marks, morning: s.dayStart }),
  night: s.night && saveNight(s.night),
});

/** Take a sitting up again at the very step it was saved. It then plays on as if it had never stopped. */
export function resumeSession(map: MapDef, saved: SavedSession): Session {
  const { phase, phaseT, clock, boons, marks, night, morning, ...now } = structuredClone(saved);
  const s = setOut(map, now.seed, now);
  Object.assign(s, { phase, phaseT, clock, boons, marks, dayStart: morning });
  if (night) knowHours(s.world, s.night = resumeNight(night, s.def, s.rules), s.buildings);
  s.forecast = foretell(s, s.buildings);
  return s;
}

/** Light what the oil allows, in the order the lamps were built. Returns the oil left. */
function fuel(s: Session, buildings: readonly Building[], oil: number): number {
  let free = s.rules.upkeepOff;
  for (const b of buildings) {
    if (b.kind !== 'lamp') continue;
    const burn = burnOf(buildings, b, s.rules);
    const need = Math.max(0, burn - free);
    b.fuelled = !b.dark && oil >= need;
    if (!b.fuelled) continue;
    oil -= need;
    free = Math.max(0, free - burn);
  }
  return oil;
}

const foretell = (s: Session, buildings: readonly Building[]): Forecast =>
  forecastNight(s.world, buildings, s.def, s.rules, undefined, unchartedLanes(s.map, s.nightIndex, s.def, s.rules));

function refresh(s: Session): void {
  fuel(s, s.buildings, s.oil);
  s.forecast = foretell(s, s.buildings);
}

/** By day, with no gift waiting to be chosen. */
export const canWork = (s: Session): boolean => s.phase === 'day' && s.boons.length === 0;
export const canUse = (s: Session, u: Unlock): boolean =>
  s.map.unlocks.includes(u) && !(s.rules.greatLight && (u === 'twin' || u === 'long'));
export const nightUpkeep = (s: Session): number => Math.max(0, upkeep(s.buildings, s.rules) - s.rules.upkeepOff);
/** Seconds of holding a lamp that tonight's spare oil would buy. None without a lamp to hold. */
export const handSeconds = (s: Session): number =>
  !s.buildings.some((b) => b.kind === 'lamp' && b.fuelled) ? 0 : Math.max(0, s.phase === 'night' || s.phase === 'dusk' ? s.oil : s.oil - nightUpkeep(s)) / s.rules.handOil;

// ── Day commands ─────────────────────────────────────────────────────────────
export const quoteAt = (s: Session, kind: BuildKind, cell: Cell): Quote =>
  quote(s.world, s.buildings, s.oil, kind, cell, s.rules);

/** What tonight would look like with this built, without building it. */
export const rehearse = (s: Session, kind: BuildKind, cell: Cell, facing: number): Forecast => foretell(s, withOneMore(s, kind, cell, facing));

/** Everything as it would stand with this built and paid for. What is new comes last. */
export function withOneMore(s: Session, kind: BuildKind, cell: Cell, facing: number, { cost } = quoteAt(s, kind, cell)): Building[] {
  const all = [...s.buildings, draft(s, kind, cell, facing)].map((b) => ({ ...b }));
  // Paid for, if it can be: spending the last cask on a tower leaves nothing to light it with.
  const left = s.oil - cost;
  fuel(s, all, left < 0 ? Infinity : left);
  return all;
}

const turned = (facing: number): number => (Number.isFinite(facing) ? ((facing % TAU) + TAU) % TAU : 0);

function draft(s: Session, kind: BuildKind, cell: Cell, facing: number, q?: Quote): Building {
  return {
    id: s.nextId, kind, cell, ...worksAt(kind, cell), facing: turned(facing), lens: 'standard',
    path: q?.path ?? [], jetty: q?.jetty ?? false, paid: q?.cost ?? 0, base: basePrice(s.buildings, kind, s.rules), builtOn: s.nightIndex, fuelled: true,
  };
}

export function place(s: Session, kind: BuildKind, cell: Cell, facing = 0): Building | null {
  if (!canWork(s) || !canUse(s, kind)) return null;
  const q = quoteAt(s, kind, cell);
  if (q.refusal) return null;
  const b = draft(s, kind, cell, facing, q);
  s.nextId++;
  s.oil -= q.cost;
  s.buildings.push(b);
  refresh(s);
  return b;
}

/** The building as it stood this morning; undefined if it was built today. */
const thisMorning = (s: Session, b: Building): Building | undefined =>
  b.builtOn === s.nightIndex ? undefined : s.dayStart.buildings.find((x) => x.id === b.id);

/**
 * What removing a building gives back: today's spending in full, older spending by half, or not at
 * all for a field where the rules say so.
 * A stretch of track belongs to the first building that runs on it. If others run on it too it
 * stays paid for, and that debt passes to the next of them; otherwise a far lamp could be built,
 * borrowed from and handed back for free. The next was always built later, so nothing spent
 * today is ever tied to something from before.
 */
function salvage(s: Session, b: Building): { refund: number; debts: Map<Building, number> } {
  const old = thisMorning(s, b)?.paid ?? 0;
  const sells = b.kind !== 'field' || s.rules.field.sells;
  const worth = Math.max(0, b.paid - old) + (sells ? Math.floor(Math.min(b.paid, old) / 2) : 0);

  const harbour = cellIndex(s.map.harbour);
  const users = (k: number): Building[] => s.buildings.filter((x) => x.path.some((c) => cellIndex(c) === k));
  const own = b.path.map(cellIndex).filter((k) => k !== harbour).map(users).filter((u) => u[0] === b);
  const heirs = own.flatMap((u) => u.slice(1, 2));
  const track = b.paid - (b.base ?? s.rules.cost[b.kind]) - lensPaid(b);
  const freed = trackPrice(own.length - heirs.length);
  const tied = heirs.length > 0 ? Math.max(0, track - freed) : 0;
  const owed = !sells ? Math.min(worth, tied) : old > 0 ? Math.floor(tied / 2) : tied;
  const debts = new Map<Building, number>();
  heirs.forEach((heir, i) => {
    const share = Math.floor((owed * (i + 1)) / heirs.length) - Math.floor((owed * i) / heirs.length);
    debts.set(heir, (debts.get(heir) ?? 0) + share);
  });
  return { refund: worth - owed, debts };
}

export const refundFor = (s: Session, b: Building): number => salvage(s, b).refund;

export function remove(s: Session, id: number): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || !canWork(s)) return false;
  const { refund, debts } = salvage(s, b);
  s.oil += refund;
  for (const [heir, owed] of debts) heir.paid += owed;
  s.buildings = s.buildings.filter((x) => x.id !== id);
  refresh(s);
  return true;
}

/** Turn a lamp's starting bearing or a mirror. Always free, by day. */
export function setFacing(s: Session, id: number, facing: number): void {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || !canWork(s)) return;
  b.facing = turned(facing);
  refresh(s);
}

/** Leave a lamp out for tonight, or light it after all. Free, by day, where there is flat water to keep away. */
export function setDark(s: Session, id: number, dark: boolean): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || b.kind !== 'lamp' || !canWork(s) || s.rules.flat === 'none') return false;
  if (dark) b.dark = true;
  else delete b.dark;
  refresh(s);
  return true;
}

/** Set which way round a lamp turns. Free, by day. */
export function setCounter(s: Session, id: number, counter: boolean): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || b.kind !== 'lamp' || !canWork(s) || !s.rules.counterTurn) return false;
  b.counter = counter;
  refresh(s);
  return true;
}

/** What the lens on this lamp cost. */
const lensPaid = (b: Pick<Building, 'lens' | 'freeLens'>): number => (b.freeLens ? 0 : LENS[b.lens].cost);
/** Would this lens be the one the crew fits for nothing? It goes to the first plain lamp that asks for one. */
const crewFits = (s: Session, b: Building, lens: LensKind): boolean => lens !== 'standard'
  && (b.freeLens ?? (s.rules.firstLens && b.lens === 'standard' && !s.buildings.some((x) => x.freeLens)));

/**
 * What the change costs today; negative gives oil back. Worked out from this morning's lens,
 * so trying lenses in any order and going back is free, and selling an old one returns half.
 */
export function lensPrice(s: Session, b: Building, lens: LensKind): number {
  const old = thisMorning(s, b);
  const spent = (cost: number): number => {
    const d = cost - (old ? lensPaid(old) : 0);
    return d >= 0 ? d : -Math.floor(Math.min(-d, old?.paid ?? 0) / 2);
  };
  return spent(lensPaid({ lens, freeLens: crewFits(s, b, lens) })) - spent(lensPaid(b));
}

export function setLens(s: Session, id: number, lens: LensKind): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || b.kind !== 'lamp' || !canWork(s) || b.lens === lens) return false;
  if (lens !== 'standard' && !canUse(s, lens)) return false;
  const price = lensPrice(s, b, lens);
  if (price > s.oil) return false;
  s.oil -= price;
  const old = thisMorning(s, b);
  const inPaid = (cost: number): number => Math.max(-(old?.paid ?? 0), cost - (old ? lensPaid(old) : 0));
  const freeLens = crewFits(s, b, lens);
  b.paid += inPaid(lensPaid({ lens, freeLens })) - inPaid(lensPaid(b));
  b.lens = lens;
  if (freeLens) b.freeLens = true;
  else delete b.freeLens;
  refresh(s);
  return true;
}

/** End the day. Lamps draw their oil; what is left is tonight's hand. */
export function lightLamps(s: Session): void {
  if (!canWork(s)) return;
  s.oil = fuel(s, s.buildings, s.oil);
  s.night = makeNight(s.buildings, s.def, { seed: s.seed + s.nightIndex * 7919, oil: s.oil, rules: s.rules });
  knowHours(s.world, s.night, s.buildings);
  enter(s, 'dusk');
}

// ── Night commands ───────────────────────────────────────────────────────────
export function hold(s: Session, target: Vec2, lamp?: number): void {
  if (s.phase === 'night' && s.night) holdLight(s.world, s.night, target, lamp);
}
export function release(s: Session): void {
  if (s.night) releaseLight(s.night);
}
/** Let go of the lamp in hand and leave it tied where it points. */
export const lash = (s: Session): boolean => s.phase === 'night' && s.night !== null && lashLight(s.night);
/** Untie the lamp that was left so. */
export function loose(s: Session): void {
  if (s.night) looseLight(s.night);
}

// ── Dawn commands ────────────────────────────────────────────────────────────
export function takeBoon(s: Session, id: BoonId | GiftId): void {
  if (!s.boons.includes(id)) return;
  if (id in BOONS) BOONS[id as BoonId].now?.(s);
  s.gifts.push({ id, night: s.nightIndex });
  s.rules = rulesFor(s.map, s.gifts, s.nightIndex);
  s.boons = [];
  if (id === 'great') clearLamps(s);
  if (s.phase !== 'day') return;
  // A run's first gift comes before its first morning is properly begun.
  s.dayStart = snapshotOf(s);
  refresh(s);
}

/** Every lighthouse comes down for all that was paid for it, so that the one to come may stand anywhere. */
function clearLamps(s: Session): void {
  const lamps = s.buildings.filter((b) => b.kind === 'lamp');
  if (lamps.length === 0) return;
  s.oil += lamps.reduce((sum, b) => sum + b.paid, 0);
  s.buildings = s.buildings.filter((b) => b.kind !== 'lamp');
}

export function beginDay(s: Session): void {
  if (s.phase !== 'dawn' || s.boons.length > 0) return;
  s.nightIndex++;
  s.rules = rulesFor(s.map, s.gifts, s.nightIndex);
  s.def = nightDef(s.map, s.seed, s.nightIndex);
  if (s.map.endless || s.map.shoals) {
    const fresh = risingShoals(s.world, s.def, s.seed, s.nightIndex, s.shoals.length, s.buildings);
    if (fresh.length > 0) {
      s.shoals = [...s.shoals, ...fresh];
      s.world = buildWorld(s.map, s.shoals);
    }
    s.notice = shoalNotice(s.shoals, s.nightIndex);
  }
  s.night = null;
  for (const b of s.buildings) {
    b.fuelled = true;
    delete b.dark;
  }
  enter(s, 'day');
  s.dayStart = snapshotOf(s);
  refresh(s);
}

// ── Time ─────────────────────────────────────────────────────────────────────
function enter(s: Session, phase: Phase): void {
  s.phase = phase;
  s.phaseT = 0;
}

/** Advance by one fixed step. */
export function step(s: Session, dt: number): void {
  s.phaseT += dt;
  s.clock = (s.clock + dt) % (PERIOD * 4096);
  if (s.phase === 'dusk' && s.phaseT >= DUSK_TIME) enter(s, 'night');
  if (s.phase === 'night' && s.night) {
    stepNight(s.world, s.night, s.buildings, dt);
    s.oil = s.night.oil;
    if (tollOf(s.night) >= s.lives) {
      closeNight(s, false);
      enter(s, 'lost');
    } else if (nightOver(s.night)) {
      dawn(s);
    }
  }
}

/** Without a dawn, when the coast was lost, nothing comes in but what the ships paid. */
function closeNight(s: Session, dawn: boolean): NightReport {
  const n = s.night!;
  releaseLight(n);
  const came = {
    earned: n.earned, harvest: dawn ? harvest(s.buildings, s.rules) : 0,
    stipend: dawn ? s.rules.stipend : 0, sent: dawn ? s.map.sent?.[s.nightIndex] ?? 0 : 0,
  };
  const inStore = Math.round(s.oil) + came.earned + came.harvest + came.stipend + came.sent;
  const report: NightReport = {
    night: s.nightIndex, home: n.home, scraped: n.scraped, lost: n.lost, ...came,
    // He cannot take what is not there, and does not come back for it.
    quay: dawn && s.map.run?.pledge ? Math.max(-inStore, settle(s.map.run.pledge, s.reports, n)) || 0 : 0,
    held: n.held, wrecks: n.wrecks, ...(n.derelict && { derelict: n.derelict }), ...(n.liner && { liner: n.liner }),
  };
  s.reports.push(report);
  s.wrecks.push(...n.wrecks);
  s.lives = Math.max(0, s.lives - tollOf(n));
  return report;
}

function dawn(s: Session): void {
  const r = closeNight(s, true);
  // What flat water goes by.
  if (s.rules.flat !== 'none') for (const b of s.buildings) if (b.kind === 'lamp') b.nights = b.fuelled ? (b.nights ?? 0) + 1 : 0;
  // The hand burns fractions; the harbour counts whole casks.
  s.oil = Math.round(s.oil) + r.earned + r.harvest + r.stipend + r.sent + r.quay;
  if (!s.map.endless && s.nightIndex >= s.map.nights.length - 1) {
    const lamps = s.buildings.filter((b) => b.kind === 'lamp').length;
    // The campaign's marks are won in the campaign: a coast on a run is only a leg of it, and a challenge has badges of its own.
    s.marks = s.map.run || s.map.dealt ? null : {
      kept: true,
      allHome: s.reports.every((x) => x.lost === 0),
      clockwork: r.held === 0 && r.lost === 0,
      steadyHand: lamps <= s.map.steadyLamps,
    };
    enter(s, 'won');
    return;
  }
  if (s.map.run && s.nightIndex === 0) s.boons = runOffers(s.map, s.gifts);
  if (s.map.endless) {
    if (r.lost === 0 && r.scraped === 0 && s.lives < s.map.lives) s.lives++;
    if ((s.nightIndex + 1) % 3 === 0) s.boons = boonsFor(s.seed, s.nightIndex, s.lives >= s.map.lives);
  }
  enter(s, 'dawn');
}

export const DAWN_READY = DAWN_TIME;
/** The state of play at the dawn report, so a finished night is never lost. */
export const dawnSnapshot = (s: Session): Snapshot => ({ ...snapshotOf(s), dawn: [...s.boons] });

export type Today = Pick<Snapshot, 'oil' | 'buildings' | 'nextId'>;
/** Put back what had been built since morning, keeping the morning itself for a restart. */
export function resumeToday(s: Session, today: Today): void {
  if (s.phase !== 'day') return;
  s.oil = today.oil;
  s.buildings = structuredClone(today.buildings) as Building[];
  s.nextId = today.nextId;
  refresh(s);
}

/** Could any lamp ever light this spot, by itself or in the keeper's hand? */
export const reachedByLamp = (s: Session, x: number, y: number): boolean => reached(s, lightsOf(s), x, y);

const lightsOf = (s: Session): Emitter[] => makeEmitters(s.buildings, s.def, s.rules);
const reached = ({ world }: Session, lights: readonly Emitter[], x: number, y: number): boolean =>
  lights.some((e) => e.kind === 'lamp' && e.on && Math.hypot(e.x - x, e.y - y) <= e.grasp && lineOfSight(e.x, e.y, x, y, world.occluders));

/** Could any light at all strike a mirror here? Where none can it is only furniture. */
export const canFeed = (s: Session, x: number, y: number): boolean => (s.rules.chain ? canLight(s, x, y) : reachedByLamp(s, x, y));

/** Could a lamp or a mirror ever light this spot? */
export function canLight(s: Session, x: number, y: number): boolean {
  const lights = lightsOf(s);
  if (reached(s, lights, x, y)) return true;
  // Follow the light on from each mirror a lamp can reach, and on again where mirrors light mirrors.
  const dark = new Set(lights.filter((e) => e.kind === 'mirror'));
  const thrown = (m: Emitter, px: number, py: number): boolean => inBeam(m, px, py) && lineOfSight(m.x, m.y, px, py, s.world.occluders);
  let from = [...dark].filter((m) => reached(s, lights, m.x, m.y));
  while (from.length > 0) {
    if (from.some((m) => thrown(m, x, y))) return true;
    if (!s.rules.chain) return false;
    for (const m of from) dark.delete(m);
    const lit = from;
    from = [...dark].filter((m) => lit.some((k) => thrown(k, m.x, m.y)));
  }
  return false;
}

/** Replay from the start of the current day. A night counts as begun from the moment its lamps are lit. */
export const retryNight = (s: Session): Session => newSession(s.map, s.seed, { ...s.dayStart, twice: s.twice || s.phase !== 'day' });

/** Whether no ship has been lost so far, tonight's among them, and no night begun twice. */
export const isClean = (s: Pick<Session, 'night' | 'reports' | 'twice'>): boolean =>
  !s.twice && !s.night?.lost && s.reports.every((r) => r.lost === 0);
/** What a challenge has earned, once its last dawn has come. Null at any other time, and on any other coast. */
export const badgesOf = (s: Pick<Session, 'map' | 'phase' | 'night' | 'reports' | 'twice'>): Badges | null =>
  (s.map.dealt && s.phase === 'won' ? { kept: true, clean: isClean(s) } : null);
