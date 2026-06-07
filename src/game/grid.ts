import type { Vec2 } from './types';

/**
 * Grid model. The grid is a buildings-only authoring/snapping aid: terrain,
 * occluders, ships and lights work in continuous world space (see types.ts).
 * Buildings snap to grid cells in a later phase; for now the grid only exists
 * to be drawn and to provide the world<->cell helpers those phases will need.
 */
export interface GridConfig {
  /** number of columns */
  readonly cols: number;
  /** number of rows */
  readonly rows: number;
  /** world units (pixels) per cell — tunable constant */
  readonly cellSize: number;
}

/** Integer grid cell coordinate. */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** Default tunable grid: covers the authored 1280x800 demo board at 40px cells. */
export const DEFAULT_GRID: GridConfig = {
  cols: 32,
  rows: 20,
  cellSize: 40,
};

/** Total world width covered by the grid, in pixels. */
export function gridWorldWidth(grid: GridConfig): number {
  return grid.cols * grid.cellSize;
}

/** Total world height covered by the grid, in pixels. */
export function gridWorldHeight(grid: GridConfig): number {
  return grid.rows * grid.cellSize;
}

/** World point -> the cell containing it (floor; may be out of range). */
export function worldToCell(grid: GridConfig, p: Vec2): Cell {
  return {
    col: Math.floor(p.x / grid.cellSize),
    row: Math.floor(p.y / grid.cellSize),
  };
}

/** Cell -> world position of its top-left corner. */
export function cellToWorld(grid: GridConfig, cell: Cell): Vec2 {
  return {
    x: cell.col * grid.cellSize,
    y: cell.row * grid.cellSize,
  };
}

/** Cell -> world position of its center (where a snapped building would sit). */
export function cellCenterToWorld(grid: GridConfig, cell: Cell): Vec2 {
  return {
    x: (cell.col + 0.5) * grid.cellSize,
    y: (cell.row + 0.5) * grid.cellSize,
  };
}

/** Whether a cell is inside the grid bounds. */
export function isCellInBounds(grid: GridConfig, cell: Cell): boolean {
  return cell.col >= 0 && cell.col < grid.cols && cell.row >= 0 && cell.row < grid.rows;
}
