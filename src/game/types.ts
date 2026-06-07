// Renderer-agnostic core types. NOTHING under src/game/ may import pixi.js.
//
// Coordinate convention (matches the validated spikes): continuous world space,
// y-DOWN, origin at top-left. Terrain, occluders, ships and lights all live in
// world coordinates; only buildings will snap to the grid (later phases).

/** A point in continuous world space (pixels, y-down). */
export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/**
 * One occluder edge in world space: the segment a->b.
 * The lit-test's clear-line-of-sight clause (DESIGN.md) tests a light->ship ray
 * against every edge in a single flat list. We flatten authored polygons into
 * this representation up front so consumers never re-walk polygon structure.
 */
export interface OccluderEdge {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

/**
 * A closed polygon in world space (authoring form for terrain / coastline).
 * The last vertex is implicitly connected back to the first.
 */
export type Polygon = readonly Vec2[];
