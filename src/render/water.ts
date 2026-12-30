// The water and the air as they are drawn. The simulation changes a tide from one step to the next; on the chart
// it is seen to turn. But what had already changed when a coast is taken up again is simply there.
import { seaOf, type Hour } from '../game/hours';
import type { Session } from '../game/session';
import type { NightDef } from '../game/types';

/** A tide that turns takes this long to come over the chart: at night, when it is watched, and before it, when one part of a night is held against another. */
const TURN_TIME = { night: 3.6, day: 0.7 };
/** The Great Storm is at its height this long after it breaks. */
const BREAK_TIME = 2.5;

export class Water {
  /** The night whose water is on the chart; null while nothing of this coast has been drawn. */
  private def: NightDef | null = null;
  /** The way it runs, how fast, and how far it has run in all. */
  x = 1;
  y = 0;
  speed = 0;
  drift = 0;
  /** How far a tide that has turned has come over the chart, 0..1, and how fast the water ran before. */
  turn = 1;
  private ran = 0;
  /** How hard the Great Storm blows, and how thick the fog lies, 0..1. */
  storm = 0;
  fog = 0;

  /** Another coast is on the chart. */
  leave(): void { this.def = null; }

  /** `hour` is the part of the night shown by day, if only one is; `run` the seconds gone by, none while paused. */
  flow(s: Readonly<Pick<Session, 'def' | 'phase' | 'night' | 'rules'>>, hour: Hour | null, run: number, still: boolean): void {
    const { def, phase, night } = s;
    const day = phase === 'day';
    const { currentX, currentY } = (day ? hour?.sea : night?.sea) ?? seaOf(def, s.rules);
    const speed = Math.hypot(currentX, currentY);
    const dir = speed > 0 ? Math.atan2(currentY, currentX) : def.currentDir;
    const [x, y] = [Math.cos(dir), Math.sin(dir)];
    const landed = this.def === null;
    // Only the water of one night is seen to turn; between one night and the next it is simply other water.
    if (this.def !== def) this.turn = 1;
    else if (this.x * x + this.y * y < -0.999) [this.turn, this.ran] = [still ? 1 : 0, this.speed];
    this.def = def;
    this.turn = Math.min(1, this.turn + run / (phase === 'night' ? TURN_TIME.night : TURN_TIME.day));
    this.speed = this.turn < 1 ? this.ran + (speed - this.ran) * this.turn : speed;
    if (!still) this.drift += this.speed * run;
    [this.x, this.y] = [x, y];

    const broken = def.last === 'storm' && (phase === 'night' || phase === 'lost') && (night?.hour ?? 0) > 0 ? 1 : 0;
    const gust = landed ? 1 : run / BREAK_TIME;
    this.storm = Math.max(0, Math.min(1, this.storm + Math.max(-gust, Math.min(gust, broken - this.storm))));
    const thick = def.weather !== 'fog' ? 0 : day ? 0.55 : 1;
    this.fog += (thick - this.fog) * (landed ? 1 : Math.min(1, run * 1.2));
  }
}
