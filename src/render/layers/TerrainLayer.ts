import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';

/**
 * Draws the coastline / terrain polygons as muted closed outlines with a faint
 * land fill. World-space polygons mapped through the transform.
 */
export class TerrainLayer {
  readonly container = new Container();
  private readonly g = new Graphics();
  private lastScale = -1;
  private lastOffsetX = Number.NaN;
  private lastOffsetY = Number.NaN;

  constructor() {
    this.container.label = 'TerrainLayer';
    this.container.addChild(this.g);
  }

  draw(state: Readonly<GameState>, t: Transform): void {
    if (
      t.scale === this.lastScale &&
      t.offsetX === this.lastOffsetX &&
      t.offsetY === this.lastOffsetY
    ) {
      return;
    }
    this.lastScale = t.scale;
    this.lastOffsetX = t.offsetX;
    this.lastOffsetY = t.offsetY;

    this.g.clear();
    for (const poly of state.terrain) {
      if (poly.length < 2) continue;
      const pts: number[] = [];
      for (const v of poly) {
        pts.push(worldToScreenX(t, v.x), worldToScreenY(t, v.y));
      }
      this.g.poly(pts, true);
    }
    this.g.fill({ color: 0x0d161f, alpha: 0.85 });

    for (const poly of state.terrain) {
      if (poly.length < 2) continue;
      const pts: number[] = [];
      for (const v of poly) {
        pts.push(worldToScreenX(t, v.x), worldToScreenY(t, v.y));
      }
      this.g.poly(pts, true);
    }
    this.g.stroke({ width: 2, color: 0x3a5168, alpha: 0.9 });
  }
}
