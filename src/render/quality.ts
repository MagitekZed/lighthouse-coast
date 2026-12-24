// Keeps slow computers playable. The page is always laid out the same; what gives way is how
// finely it is printed. Nothing changes until frames have been slow for a couple of seconds
// together, so a fast computer never leaves the first grade.

export interface Grade {
  /** The most pixels the page is printed with, and the most to one css pixel. */
  readonly pixels: number;
  readonly dense: number;
  /** Fine detail in the water, and the fading trail behind a beam. */
  readonly fine: boolean;
  readonly trail: boolean;
}
export const GRADES: readonly Grade[] = [
  { pixels: Infinity, dense: 2, fine: true, trail: true },
  { pixels: 4_000_000, dense: 1.5, fine: true, trail: true },
  { pixels: 1_600_000, dense: 1.25, fine: false, trail: false },
  { pixels: 1_000_000, dense: 1, fine: false, trail: false },
  { pixels: 620_000, dense: 1, fine: false, trail: false },
];

/** Device pixels to a css pixel for a page this size. */
export const density = (g: Grade, width: number, height: number, screen: number): number =>
  Math.min(g.dense, screen, Math.sqrt(g.pixels / (width * height)));

/** The page as the window gives it: css pixels, and device pixels to each. */
interface Sheet { readonly width: number; readonly height: number; readonly screen: number }
/** On a page this size some grades come out the same as the one before. */
const same = (a: Grade, b: Grade, { width, height, screen }: Sheet): boolean =>
  a.fine === b.fine && a.trail === b.trail && Math.abs(density(a, width, height, screen) - density(b, width, height, screen)) < 0.02;

/** A frame slower than this is a slow one, in seconds: a little under 45 a second. */
const SLOW = 0.0225;
/** Quick enough to try the finer grade again. */
const QUICK = 0.0175;
/** Longer gaps are a hidden tab. The slowest computers really do take half a second. */
const GAP = 1.5;
/** Judged on this many seconds of frames, and never on fewer frames than this. */
const SPAN = 2;
const LEAST = 5;
/** Left alone for this long after a change, while the new page is drawn. */
const SETTLE = 0.6;
/** Seconds of quick frames before a finer grade is tried again; longer each time that fails. */
const PATIENCE = 40;

export class Quality {
  private at = 0;
  private times: number[] = [];
  private sum = 0;
  private rest = SETTLE;
  private calm = 0;
  private patience = PATIENCE;
  /** The usual frame at the finest grade, to see whether all this helped. */
  private first = 0;
  private held = false;

  get level(): number { return this.at; }
  get grade(): Grade { return GRADES[this.at]!; }

  /** For testing: stay at one grade whatever happens, or null to let go. */
  hold(level: number | null): void {
    this.held = level !== null;
    if (level !== null) this.at = Math.max(0, Math.min(GRADES.length - 1, level));
    this.forget();
  }

  /** Seconds since the last frame. True when the grade has just changed. */
  frame(dt: number, page: Sheet): boolean {
    if (this.held || dt <= 0 || dt > GAP) return false;
    if (this.rest > 0) {
      this.rest -= dt;
      return false;
    }
    this.times.push(dt);
    this.sum += dt;
    if (this.sum < SPAN || this.times.length < LEAST) return false;
    const usual = [...this.times].sort((a, b) => a - b)[this.times.length >> 1]!;
    // Most of the frames have to be slow: a few long ones are something else's doing.
    const slow = this.times.filter((t) => t > SLOW).length > this.times.length * 0.7;
    const took = this.sum;
    this.times = [];
    this.sum = 0;
    if (slow) return this.coarser(usual, page);
    this.calm = usual < QUICK ? this.calm + took : 0;
    if (this.at === 0 || this.calm < this.patience) return false;
    this.patience *= 3;
    let to = this.at - 1;
    while (to > 0 && same(GRADES[to - 1]!, GRADES[to]!, page)) to--;
    return this.go(to);
  }

  private coarser(usual: number, page: Sheet): boolean {
    this.calm = 0;
    if (this.at === 0) {
      if (this.patience === Infinity) return false;
      this.first = usual;
    }
    // A very slow machine is not made to sit through every grade.
    let to = this.at + (usual > SLOW * 3 ? 2 : 1);
    while (to < GRADES.length && same(GRADES[to]!, this.grade, page)) to++;
    if (this.at < GRADES.length - 1) return this.go(Math.min(to, GRADES.length - 1));
    // A screen that only shows 30 a second is no quicker for a rougher picture, so it gets the good one back.
    if (usual < this.first * 0.9) return false;
    this.patience = Infinity;
    return this.go(0);
  }

  private go(level: number): boolean {
    this.at = level;
    this.forget();
    return true;
  }

  private forget(): void {
    this.times = [];
    this.sum = 0;
    this.calm = 0;
    this.rest = SETTLE;
  }
}
