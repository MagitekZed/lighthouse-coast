import type { Polygon } from '../types';
import { DEFAULT_GRID, type GridConfig } from '../grid';

/**
 * Hardcoded demo map. Maps are coordinate data, not images (DESIGN.md pillar 4).
 *
 * The coastline polygon is the validated "headland" from gameplay-spike.html
 * scenario 2 — a peninsula jutting up from the bottom coast into mid-sea. It is
 * a closed polygon in world space (y-down), authored on the 1280x800 board.
 */
export interface MapDef {
  readonly name: string;
  readonly grid: GridConfig;
  /** Closed terrain polygons (the coastline). World-space, y-down. */
  readonly terrain: readonly Polygon[];
}

const HEADLAND: Polygon = [
  { x: 560, y: 760 },
  { x: 560, y: 430 },
  { x: 640, y: 360 },
  { x: 740, y: 380 },
  { x: 760, y: 470 },
  { x: 720, y: 560 },
  { x: 700, y: 760 },
];

export const DEMO_MAP: MapDef = {
  name: 'demo — The Headland',
  grid: DEFAULT_GRID,
  terrain: [HEADLAND],
};
