import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import { gridWorldWidth, gridWorldHeight } from '../../game/grid';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';

/**
 * Draws the static grid. Phase 0 redraws on demand (the grid only changes when
 * the viewport transform changes). Lives in render/; reads GameState read-only.
 */
export class GridLayer {
  readonly container = new Container();
  private readonly g = new Graphics();
  private lastScale = -1;
  private lastOffsetX = Number.NaN;
  private lastOffsetY = Number.NaN;

  constructor() {
    this.container.label = 'GridLayer';
    this.container.addChild(this.g);
  }

  draw(state: Readonly<GameState>, t: Transform): void {
    // Only rebuild geometry when the transform actually changed.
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

    const { grid } = state;
    const w = gridWorldWidth(grid);
    const h = gridWorldHeight(grid);
    this.g.clear();

    for (let c = 0; c <= grid.cols; c++) {
      const x = worldToScreenX(t, c * grid.cellSize);
      this.g.moveTo(x, worldToScreenY(t, 0)).lineTo(x, worldToScreenY(t, h));
    }
    for (let r = 0; r <= grid.rows; r++) {
      const y = worldToScreenY(t, r * grid.cellSize);
      this.g.moveTo(worldToScreenX(t, 0), y).lineTo(worldToScreenX(t, w), y);
    }
    this.g.stroke({ width: 1, color: 0x14202c, alpha: 0.9 });
  }
}
