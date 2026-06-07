import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';
import { lerpAngle } from '../interp';

/**
 * The light layer. Lights composite ADDITIVELY (overlapping beams brighten), so
 * this container has blendMode 'add'. Each lighthouse draws its lamp's beams
 * (beamCount equally-spaced wedges — the default lamp is double-ended) with a
 * warm pale-yellow radial falloff ported from the gameplay spike.
 *
 * This is COSMETIC only. The authoritative lit-test lives in src/game/lit.ts.
 * Shadows are punched separately by ShadowLayer; if they ever disagree, the
 * lit-test wins.
 */

/** Warm pale-yellow, matching the spike's lamp tint. */
const LIGHT_COLOR = 0xffe69a;
/** Concentric falloff bands per wedge: more = smoother gradient. */
const BANDS = 7;

export class LightLayer {
  readonly container = new Container({ blendMode: 'add', label: 'LightLayer' });
  private readonly g = new Graphics();

  constructor() {
    this.container.addChild(this.g);
  }

  draw(state: Readonly<GameState>, t: Transform, alpha: number): void {
    this.g.clear();

    for (const lh of state.lighthouses) {
      const cx = worldToScreenX(t, lh.origin.x);
      const cy = worldToScreenY(t, lh.origin.y);
      const range = lh.lamp.range * t.scale;
      const halfArc = lh.lamp.halfArc;
      const bearing = lerpAngle(lh.prevBearing, lh.bearing, alpha);
      const step = (Math.PI * 2) / lh.lamp.beamCount;

      for (let k = 0; k < lh.lamp.beamCount; k++) {
        this.drawBeam(cx, cy, range, bearing + k * step, halfArc);
      }
    }
  }

  /** Draw one wedge as concentric ring-bands fading outward (radial falloff). */
  private drawBeam(
    cx: number,
    cy: number,
    range: number,
    center: number,
    halfArc: number,
  ): void {
    const start = center - halfArc;
    const end = center + halfArc;
    for (let i = 0; i < BANDS; i++) {
      const r0 = (range * i) / BANDS;
      const r1 = (range * (i + 1)) / BANDS;
      // Alpha falls off with distance: bright near the lamp, transparent at range.
      const a = 0.5 * (1 - i / BANDS) * (1 - i / BANDS);
      this.g.moveTo(cx + Math.cos(start) * r0, cy + Math.sin(start) * r0);
      this.g.arc(cx, cy, r1, start, end);
      this.g.arc(cx, cy, r0, end, start, true);
      this.g.closePath();
      this.g.fill({ color: LIGHT_COLOR, alpha: a });
    }
  }
}
