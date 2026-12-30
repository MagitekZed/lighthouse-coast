// The few words on the chart that change.
import { Container, Text } from 'pixi.js';
import type { ScreenPoint } from '../app/view';
import type { NoteStyle } from './print';
import { isGreat, type Effects } from './sailing';
import type { ShareNote } from './shares';

export class Notes {
  readonly view = new Container();
  private readonly pool: Text[] = [];
  private used = 0;

  constructor(private readonly style: NoteStyle) {}

  /** `turned` says whether the day plate is showing at a point across the page, 0..1. */
  write(shares: readonly ShareNote[], strength: number, turned: (u: number) => boolean, effects: Effects, toScreen: (p: { x: number; y: number }) => ScreenPoint, width: number, dpr: number): void {
    this.used = 0;
    const { style } = this;
    const size = style.size(toScreen({ x: 0, y: 0 }).scale);
    for (const m of shares) {
      const p = toScreen(m);
      // Words cannot change plate halfway through, so each turns as the front passes it.
      const [fill, halo] = turned(p.x / width) ? style.shareDay : style.shareNight;
      this.note(`${m.share}%`, fill, halo, strength, size, dpr).position.set(Math.round(p.x), Math.round(p.y));
    }
    // Words stop shrinking with the chart, so the room they need does too.
    const clear = size / 2 + 9;
    // Nothing else is lettered over what becomes of the Great Ship.
    for (const e of [...effects.live].sort((a, b) => Number(isGreat(a.type)) - Number(isGreat(b.type)))) {
      if (!e.text) continue;
      const p = toScreen(e);
      const { fill, halo, alpha, big, y } = style.shout(e, effects.progress(e), p, clear);
      const t = this.note(e.text, fill, halo, alpha, size * big, dpr);
      // A word about something near the edge of the page stays on it.
      const half = Math.min(width / 2, t.width / 2 + 4);
      t.position.set(Math.round(Math.max(half, Math.min(width - half, p.x))), Math.round(y));
    }
    for (let i = this.used; i < this.pool.length; i++) this.pool[i]!.visible = false;
  }

  private note(text: string, fill: number, halo: number, alpha: number, size: number, dpr: number): Text {
    let t = this.pool[this.used];
    if (!t) {
      t = new Text({ text, style: { ...this.style.type, fontSize: 17 } });
      t.anchor.set(0.5);
      this.pool.push(t);
      this.view.addChild(t);
    }
    this.used++;
    if (t.text !== text) t.text = text;
    if (t.style.fontSize !== size) t.style.fontSize = size;
    if (t.style.fill !== fill) {
      t.style.fill = fill;
      t.style.stroke = { color: halo, width: this.style.halo, join: 'round' };
    }
    if (t.resolution !== dpr) t.resolution = dpr;
    t.alpha = alpha;
    t.visible = true;
    return t;
  }

  /** The browser lost their pictures; they are drawn again as they are next needed. */
  clear(): void {
    for (const t of this.pool.splice(0)) t.destroy();
  }

  destroy(): void {
    this.clear();
    this.view.destroy();
  }
}
