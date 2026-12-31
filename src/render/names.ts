// Where each name on the chart is printed. A map says roughly where a name belongs; this finds
// the nearest place where it can be read: wholly ashore or wholly afloat, and clear of high
// ground, reefs, lanes and whatever has been built. A name stays where it is until something
// is built, or rises from the sea, on top of it.
import type { Panel } from '../app/view';
import { inPolygon, segmentDistance } from '../game/geometry';
import { WORLD_H, WORLD_W } from '../game/tuning';
import type { Session } from '../game/session';
import type { BuildKind, MapLabel, Polygon, Vec2 } from '../game/types';
import { cellCentre, type World } from '../game/world';
import { sample, type Field } from './field';
import { stature } from './fit';
import { waysOut } from './landing';
import { seaward } from './lay';

/** How far a symbol reaches: left and right, up from where it works, and down from the middle of the cell it stands in. */
export type Stand = readonly [side: number, up: number, down: number];
export interface Lettering {
  /** Half the width and height of a name cut `size` world units high, its clearing included. */
  measure(l: MapLabel, size: number): { hw: number; hh: number };
  /** World units, for a chart shown at `scale` css pixels to the unit. */
  size(l: MapLabel, scale: number): number;
  readonly stands: Readonly<Record<BuildKind, Stand>>;
  /** See `Marks` in print.ts. */
  readonly tallest: number;
}

export interface Name extends Vec2 {
  readonly label: MapLabel;
  readonly size: number;
  readonly hw: number;
  readonly hh: number;
  readonly angle: number;
  /** Nowhere on the chart can it be read. */
  readonly hidden: boolean;
}

/** Clear space wanted from each thing a name must keep off, in world units. */
interface Room { readonly shore: number; readonly surf: number; readonly rock: number; readonly lane: number }
const AMPLE: Room = { shore: 9, surf: 17, rock: 13, lane: 15 };
const TIGHT: Room = { shore: 5, surf: 10, rock: 8, lane: 11 };

const SEARCH = 300;
const STEP = 8;
/** Every step a name may be moved by, the smallest first. */
const STEPS: readonly (readonly [dx: number, dy: number, far: number])[] = (() => {
  const out: [number, number, number][] = [];
  for (let dy = -SEARCH; dy <= SEARCH; dy += STEP) {
    for (let dx = -SEARCH; dx <= SEARCH; dx += STEP) {
      const far = Math.hypot(dx, dy * 1.25);
      if (far <= SEARCH) out.push([dx, dy, far]);
    }
  }
  return out.sort((a, b) => a[2] - b[2]);
})();

/** Below this many css pixels to the unit, names are lettered larger than the chart has room for, so fewer are printed. */
const SMALL = 0.5;
/** On a small chart: the names that go first, and how far any may be moved before it says something untrue. */
const MINOR = 20;
const STRAY = { minor: 100, great: 170 } as const;
/** Rocks this near a shore, by where the map has their name, may be named ashore beside them, as on any chart. */
const CLOSE = 28;
/** What it costs such a name to be printed afloat all the same, in world units of moving away instead: there the ships that strike are marked on top of it. */
const AFLOAT = 160;
/** The town is the place on land named nearest to the harbour, if that is within the first of these. Its name is printed no further off than the second, or the third where there is no room for it. */
const TOWN = { within: 180, near: 100, far: 170 } as const;
/** World units kept clear on a small chart round a place where ships will strike: its cross, and the figure beside it. */
const STRIKE = 96;

/** What it costs a name to be printed where a panel hides it part of the time, in world units of moving away instead. */
const HIDDEN_BY_DAY = 160;
const meets = (x: number, y: number, { hw, hh }: { hw: number; hh: number }, p: Panel): boolean =>
  x + hw > p.x && x - hw < p.x + p.w && y + hh > p.y && y - hh < p.y + p.h;

/** Upright box round a name that may be printed at a slant. */
export const boxOf = (n: Pick<Name, 'hw' | 'hh' | 'angle'>): { hw: number; hh: number } => {
  const c = Math.abs(Math.cos(n.angle));
  const s = Math.abs(Math.sin(n.angle));
  return { hw: n.hw * c + n.hh * s, hh: n.hw * s + n.hh * c };
};

interface Disc extends Vec2 { readonly r: number }
type Bar = readonly [a: Vec2, b: Vec2, r: number];
/** What has been put on the chart since it was printed. */
interface Works { readonly boxes: readonly (readonly [x0: number, y0: number, x1: number, y1: number])[]; readonly bars: readonly Bar[]; readonly discs: readonly Disc[] }

/** The name of the town, where there is one. */
export function townOf({ map, harbour }: World): MapLabel | null {
  const far = (l: MapLabel): number => Math.hypot(l.x - harbour.x, l.y - harbour.y);
  return map.labels.filter((l) => l.kind === 'land' && far(l) < TOWN.within).sort((a, b) => far(a) - far(b))[0] ?? null;
}

export class Names {
  private names: Name[] = [];
  private w!: World;
  private f!: Field;
  private lane!: Float32Array;
  private quay: readonly Disc[] = [];
  /** The name of the town: whatever is built, it stays beside it. */
  private town: MapLabel | null = null;
  private scale = 0;
  private edge = 18;
  private panels: readonly Panel[] = [];
  /** What the names were last settled round. */
  private settled = '';
  /** Something else printed on the open sea, kept clear when a name has to move. */
  keepOff: Disc | null = null;

  constructor(private readonly cut: Lettering) {}

  get all(): readonly Name[] { return this.names; }

  /** A coast, or the same one at another size, with `rim` world units along its edges out of sight and `panels` over it. The same coast with a new reef keeps the names it can. */
  lay(w: World, f: Field, scale: number, rim = 0, panels: readonly Panel[] = []): void {
    const same = this.w && w.map === this.w.map && scale === this.scale && panels === this.panels && w.reefs.length > this.w.reefs.length;
    this.settled = '';
    this.panels = panels;
    this.w = w;
    this.f = f;
    this.edge = 18 + rim;
    if (!same) {
      this.scale = scale;
      this.names = [];
      this.keepOff = null;
      this.lane = new Float32Array((WORLD_W / 8) * (WORLD_H / 8)).fill(-1);
      this.town = townOf(w);
      const { angle, reach } = seaward(f, w.harbour.x, w.harbour.y);
      const at = (d: number, r: number): Disc => ({ x: w.harbour.x + Math.cos(angle) * d, y: w.harbour.y + Math.sin(angle) * d, r });
      this.quay = [at(reach - 30, 46), at(reach + 14, 42)];
    }
    const bare: Works = { boxes: [], bars: [], discs: this.quay };
    // Great names first: they have the fewest places to go. On a small chart all are cut to one size, so it goes by what they would have been.
    const rank = (l: MapLabel): number => (this.small ? l.size ?? 0 : this.cut.size(l, scale));
    for (const label of [...w.map.labels].sort((a, b) => rank(b) - rank(a))) {
      const old = this.names.find((n) => n.label === label);
      if (old && !old.hidden && this.fits(old, old.x, old.y, bare, TIGHT, null)) continue;
      this.put(this.find(label, bare), old);
    }
  }

  private get small(): boolean { return this.scale < SMALL; }

  /** Moves the names that have been built on, and no others. True if any moved. */
  settle(s: Pick<Session, 'buildings' | 'forecast'>): boolean {
    const strikes = this.small ? s.forecast.lanes.flatMap((l) => l.marks.map(({ x, y }) => ({ x, y, r: STRIKE }))) : [];
    const now = `${s.buildings.map((b) => `${b.kind}${b.cell.col},${b.cell.row}`).join(' ')} ${strikes.map((m) => `${m.x},${m.y}`).join(' ')}`;
    if (now === this.settled) return false;
    this.settled = now;
    const works = this.works(s.buildings, strikes);
    let moved = false;
    for (const n of [...this.names]) {
      if (!n.hidden && this.free(n, n.x, n.y, works, 0)) continue;
      const next = this.find(n.label, works);
      if (n.hidden && next.hidden) continue;
      this.put(next, n);
      moved = true;
    }
    return moved;
  }

  private put(next: Name, old: Name | undefined): void {
    if (old) this.names[this.names.indexOf(old)] = next;
    else this.names.push(next);
  }

  private find(label: MapLabel, works: Works): Name {
    const angle = label.angle ?? 0;
    const full = this.cut.size(label, this.scale);
    const water = label.kind === 'water';
    // A name for land stays on its own land. One for water close in may use the shore it is close to.
    const home = water ? this.shoreBy(label) : this.w.land.find((p) => inPolygon(label.x, label.y, p)) ?? null;
    const cut = (size: number): Name => ({ label, size, angle, x: label.x, y: label.y, hidden: false, ...this.cut.measure(label, size) });
    const minor = (label.size ?? 0) <= MINOR;
    const stray = !this.small ? SEARCH : minor ? STRAY.minor : STRAY.great;
    const sizes: [Name, Room, Polygon | null][] = [[cut(full), AMPLE, home], [cut(full * 0.86), AMPLE, home], [cut(full * 0.86), TIGHT, home]];
    // An island too small for its name has it printed on the water alongside, as on any chart.
    if (home && !water) sizes.push([cut(full * 0.86), AMPLE, null], [cut(full * 0.86), TIGHT, null]);
    const tries: (readonly [...(typeof sizes)[number], number])[] = sizes.map((x) => [...x, Infinity] as const);
    // The name of the town would sooner be small than be read as the name of some other place.
    if (label === this.town) {
      if (!this.small) sizes.push([cut(full * 0.72), TIGHT, home]);
      tries.unshift(...[TOWN.near, TOWN.far].flatMap((near) => sizes.map((x) => [...x, near] as const)));
    }
    for (const [n, room, on, near] of tries) {
      const box = boxOf(n);
      let best: Vec2 | null = null;
      let least = Infinity;
      for (const [dx, dy, far] of STEPS) {
        if (far >= least || far > stray) break;
        const x = label.x + dx;
        const y = label.y + dy;
        if (near < Infinity && this.fromHarbour(x, y, box) > near) continue;
        const cost = far + (this.panels.some((p) => meets(x, y, box, p)) ? HIDDEN_BY_DAY : 0) + (water && home && sample(this.f.land, x, y) > 0 ? AFLOAT : 0);
        if (cost >= least || !this.fits(n, x, y, works, room, on)) continue;
        least = cost;
        best = { x, y };
      }
      if (best) return { ...n, ...best };
    }
    return { ...cut(full), hidden: true };
  }

  /** The land a name for water may be printed on: none, unless its place is close under it. */
  private shoreBy({ x, y }: Vec2): Polygon | null {
    if (sample(this.f.land, x, y) >= CLOSE) return null;
    const far = (p: Polygon): number => Math.min(...p.map((a, i) => segmentDistance(x, y, a, p[(i + 1) % p.length]!)));
    return [...this.w.land].sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** From the harbour to the nearest part of a name. */
  private fromHarbour(x: number, y: number, { hw, hh }: { hw: number; hh: number }): number {
    const { harbour } = this.w;
    return Math.hypot(Math.max(0, Math.abs(harbour.x - x) - hw), Math.max(0, Math.abs(harbour.y - y) - hh));
  }

  private fits(n: Name, x: number, y: number, works: Works, room: Room, home: Polygon | null): boolean {
    const box = boxOf(n);
    if (x - box.hw < this.edge || x + box.hw > WORLD_W - this.edge || y - box.hh < this.edge || y + box.hh > WORLD_H - this.edge) return false;
    if (this.panels.some((p) => p.always && meets(x, y, box, p))) return false;
    const { land, ridge, reef } = this.f;
    const ashore = sample(land, x, y) < 0;
    // On the water a name for land must still be beside it; a name for water comes ashore only where it is close in.
    if (ashore ? !home || !inPolygon(x, y, home) : home !== null && n.label.kind === 'land') return false;
    // Two small names a line apart are read as one.
    const line = [n.size, n.size * 0.8] as const;
    if (this.names.some((o) => {
      if (o.label === n.label || o.hidden) return false;
      const [across, down] = this.small || n.label === this.town || o.label === this.town ? line : [10, 6];
      const b = boxOf(o);
      return Math.abs(o.x - x) < b.hw + box.hw + across && Math.abs(o.y - y) < b.hh + box.hh + down;
    })) return false;
    return this.every(n, x, y, (px, py) => {
      const d = sample(land, px, py);
      return (ashore ? d < -room.shore : d > room.surf) && sample(ridge, px, py) > 10 && sample(reef, px, py) > room.rock && this.laneAt(px, py) > room.lane;
    }) && this.free(n, x, y, works, 5);
  }

  private free(n: Name, x: number, y: number, { boxes, bars, discs }: Works, pad: number): boolean {
    return this.every(n, x, y, (px, py) => boxes.every((b) => px < b[0] - pad || px > b[2] + pad || py < b[1] - pad || py > b[3] + pad)
      && bars.every(([a, b, r]) => segmentDistance(px, py, a, b) > r + pad)
      && discs.every((d) => Math.hypot(px - d.x, py - d.y) > d.r + pad));
  }

  /** Tests points all over a name, close enough together that nothing slips between them. */
  private every(n: Name, x: number, y: number, test: (x: number, y: number) => boolean): boolean {
    const c = Math.cos(n.angle);
    const s = Math.sin(n.angle);
    const cols = Math.max(2, Math.ceil(n.hw / 5));
    const rows = Math.max(2, Math.ceil(n.hh / 5));
    // The corners fail first almost everywhere, so they are asked first.
    for (const q of [-n.hh, n.hh]) for (const p of [-n.hw, n.hw]) if (!test(x + p * c - q * s, y + p * s + q * c)) return false;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = ((i / cols) * 2 - 1) * n.hw;
        const v = ((j / rows) * 2 - 1) * n.hh;
        if (!test(x + u * c - v * s, y + u * s + v * c)) return false;
      }
    }
    return true;
  }

  private works(buildings: Session['buildings'], strikes: readonly Disc[]): Works {
    const bars: Bar[] = [];
    for (const { path, shore } of waysOut(this.w, this.f, buildings)) {
      for (let i = 1; i < path.length; i++) bars.push([cellCentre(path[i - 1]!), cellCentre(path[i]!), 6]);
      if (!shore) continue;
      const { angle, reach } = seaward(this.f, shore.x, shore.y);
      bars.push([shore, { x: shore.x + Math.cos(angle) * (reach + 18), y: shore.y + Math.sin(angle) * (reach + 18) }, 9]);
    }
    const boxes = buildings.map((b) => {
      const k = b.kind === 'field' ? 1 : stature(this.scale, this.cut.tallest);
      const [side, up, down] = this.cut.stands[b.kind].map((v) => v * k) as [number, number, number];
      for (let i = 1; i < b.path.length; i++) bars.push([cellCentre(b.path[i - 1]!), cellCentre(b.path[i]!), 6]);
      return [b.x - side, b.y - up, b.x + side, cellCentre(b.cell).y + down] as const;
    });
    return { boxes, bars, discs: [...this.quay, ...strikes, ...(this.keepOff ? [this.keepOff] : [])] };
  }

  /** Distance to the nearest lane, whether or not ships use it yet; worked out where it is asked for. */
  private laneAt(x: number, y: number): number {
    const i = Math.max(0, Math.min(WORLD_W / 8 - 1, Math.floor(x / 8)));
    const j = Math.max(0, Math.min(WORLD_H / 8 - 1, Math.floor(y / 8)));
    const k = j * (WORLD_W / 8) + i;
    if (this.lane[k]! < 0) {
      let near = Infinity;
      for (const l of this.w.lanes) for (let p = 0; p < l.points.length; p += 2) near = Math.min(near, Math.hypot(l.points[p]!.x - i * 8 - 4, l.points[p]!.y - j * 8 - 4));
      this.lane[k] = near;
    }
    return this.lane[k]!;
  }
}

export const clearOfNames = (names: readonly Name[], x: number, y: number, pad: number): boolean =>
  names.every((n) => {
    if (n.hidden) return true;
    const { hw, hh } = boxOf(n);
    return Math.abs(x - n.x) > hw + pad || Math.abs(y - n.y) > hh + pad;
  });

/** Widths as the browser will really set them. `style` readies the context for letters `size` high. */
export function measurer(style: (ctx: CanvasRenderingContext2D, l: MapLabel, size: number) => string): (l: MapLabel) => number {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const known = new Map<MapLabel, number>();
  return (l) => {
    let wide = known.get(l);
    if (wide === undefined) known.set(l, (wide = ctx.measureText(style(ctx, l, 100)).width / 100));
    return wide;
  };
}
