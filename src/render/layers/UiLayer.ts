import { Container, Graphics, Text } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';
import { lerpAngle } from '../interp';

/**
 * Top-most overlay. Phase 1 (no build UI yet) draws watchability aids: lane
 * polylines + harbor markers, lighthouse markers with a double-ended facing tick,
 * and a small HUD reading lives / arrived / wrecked. World markers use the
 * transform; the HUD text is screen-fixed.
 */
export class UiLayer {
  readonly container = new Container({ label: 'UiLayer' });
  private readonly g = new Graphics();
  private readonly hud = new Text({
    text: '',
    style: { fill: 0xcbd5e1, fontFamily: 'monospace', fontSize: 16 },
  });

  constructor() {
    this.container.addChild(this.g);
    this.hud.position.set(12, 10);
    this.container.addChild(this.hud);
  }

  draw(state: Readonly<GameState>, t: Transform, alpha: number): void {
    this.g.clear();

    // Lanes: faint dashed-ish guide lines + harbor at the final waypoint.
    for (const lane of state.lanes) {
      const wp = lane.waypoints;
      if (wp.length >= 2) {
        this.g.moveTo(worldToScreenX(t, wp[0]!.x), worldToScreenY(t, wp[0]!.y));
        for (let i = 1; i < wp.length; i++) {
          this.g.lineTo(worldToScreenX(t, wp[i]!.x), worldToScreenY(t, wp[i]!.y));
        }
        this.g.stroke({ width: 1.5, color: 0x46607a, alpha: 0.3 });
      }
      const harbor = wp[wp.length - 1]!;
      const hx = worldToScreenX(t, harbor.x);
      const hy = worldToScreenY(t, harbor.y);
      this.g.circle(hx, hy, 9);
      this.g.stroke({ width: 2, color: 0x78dcb4, alpha: 0.85 });
      this.g.circle(hx, hy, 3);
      this.g.fill({ color: 0x78dcb4, alpha: 0.95 });
    }

    // Lighthouse markers with an interpolated double-ended facing tick.
    for (const lh of state.lighthouses) {
      const cx = worldToScreenX(t, lh.origin.x);
      const cy = worldToScreenY(t, lh.origin.y);
      const bearing = lerpAngle(lh.prevBearing, lh.bearing, alpha);
      this.g.circle(cx, cy, 7);
      this.g.fill({ color: 0xfdf6e3, alpha: 1 });
      this.g.stroke({ width: 2, color: 0xffe69a, alpha: 0.8 });
      const tick = 16;
      this.g
        .moveTo(cx - Math.cos(bearing) * tick, cy - Math.sin(bearing) * tick)
        .lineTo(cx + Math.cos(bearing) * tick, cy + Math.sin(bearing) * tick);
      this.g.stroke({ width: 2, color: 0xfff3c4, alpha: 0.9 });
    }

    this.hud.text =
      `lives ${state.lives}   ` +
      `arrived ${state.arrived}   ` +
      `wrecked ${state.wrecked}`;
  }
}
