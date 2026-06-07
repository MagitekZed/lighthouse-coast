import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import { CRASH_THRESHOLD } from '../../game/maps/demo';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';
import { lerp, lerpAngle } from '../interp';

/**
 * Draws ships as triangles pointing along their heading, tinted by lit-state
 * (bright when lit, dimming toward red as darkness accumulates), plus an
 * expanding ring + X crash FX on wreck. Reads interpolated positions; never
 * mutates state.
 */

const WRECK_FX_DURATION = 0.8;

export class ShipLayer {
  readonly container = new Container({ label: 'ShipLayer' });
  private readonly g = new Graphics();

  constructor() {
    this.container.addChild(this.g);
  }

  draw(state: Readonly<GameState>, t: Transform, alpha: number): void {
    this.g.clear();

    for (const ship of state.ships) {
      if (ship.status === 'wrecked') {
        this.drawWreck(
          worldToScreenX(t, ship.position.x),
          worldToScreenY(t, ship.position.y),
          ship.wreckFx,
          t.scale,
        );
        continue;
      }

      const x = worldToScreenX(
        t,
        lerp(ship.prevPosition.x, ship.position.x, alpha),
      );
      const y = worldToScreenY(
        t,
        lerp(ship.prevPosition.y, ship.position.y, alpha),
      );
      const heading = lerpAngle(ship.prevHeading, ship.heading, alpha);
      this.drawHull(x, y, heading, ship.lit, ship.darkTime, t.scale);
    }
  }

  private drawHull(
    x: number,
    y: number,
    heading: number,
    lit: boolean,
    darkTime: number,
    scale: number,
  ): void {
    const s = scale;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    // Local triangle: nose at +11, tail corners at (-7, ±6).
    const local: Array<[number, number]> = [
      [11 * s, 0],
      [-7 * s, -6 * s],
      [-7 * s, 6 * s],
    ];
    const pts: number[] = [];
    for (const [lx, ly] of local) {
      pts.push(x + lx * cos - ly * sin, y + lx * sin + ly * cos);
    }
    this.g.poly(pts, true);

    if (lit) {
      this.g.fill({ color: 0xf3f7ff, alpha: 1 });
      this.g.poly(pts, true);
      this.g.stroke({ width: 1.5, color: 0xffffff, alpha: 0.9 });
    } else {
      const danger = Math.min(1, darkTime / CRASH_THRESHOLD);
      // Dim blue-grey -> alarming red as darkness accumulates.
      const r = Math.round(90 + danger * 150);
      const gc = Math.round(110 - danger * 80);
      const b = Math.round(140 - danger * 110);
      const color = (r << 16) | (gc << 8) | b;
      this.g.fill({ color, alpha: 1 });
      this.g.poly(pts, true);
      this.g.stroke({ width: 1.5, color: 0xff785a, alpha: 0.3 + danger * 0.6 });
    }
  }

  private drawWreck(x: number, y: number, fx: number, scale: number): void {
    const t = 1 - fx / WRECK_FX_DURATION; // 0 -> 1 over the FX lifetime
    const fade = 1 - t;
    const rr = (6 + t * 38) * scale;
    this.g.circle(x, y, rr);
    this.g.stroke({ width: 2.5, color: 0xff5a46, alpha: fade });
    const k = 8 * scale;
    this.g.moveTo(x - k, y - k).lineTo(x + k, y + k);
    this.g.moveTo(x + k, y - k).lineTo(x - k, y + k);
    this.g.stroke({ width: 2, color: 0xff785a, alpha: fade });
  }
}
