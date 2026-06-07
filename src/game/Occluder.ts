import type { OccluderEdge, Polygon } from './types';

/**
 * Pure terrain->occluder geometry. No renderer, no Pixi, no game state.
 *
 * The authoring form for terrain is a closed polygon (array of world verts).
 * The lit-test (DESIGN.md) needs a flat list of edges to test light->ship rays
 * against. This module is that authoring->edge-list pipeline.
 */

/**
 * Expand ONE closed polygon into its edges. Vertex i connects to vertex i+1,
 * and the final vertex wraps back to the first (closed loop), matching the
 * polygon edge-walk validated in the spikes.
 *
 * Degenerate inputs (fewer than 2 distinct vertices) yield no edges.
 */
export function expandPolygon(poly: Polygon): OccluderEdge[] {
  const n = poly.length;
  if (n < 2) return [];
  const edges: OccluderEdge[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    edges.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
  }
  return edges;
}

/** Expand many polygons into a single flat edge list (the occluder list). */
export function expandPolygons(polys: readonly Polygon[]): OccluderEdge[] {
  const edges: OccluderEdge[] = [];
  for (const poly of polys) {
    edges.push(...expandPolygon(poly));
  }
  return edges;
}

/**
 * Does segment p1->p2 intersect segment p3->p4? Standard parametric test,
 * lifted verbatim from the validated spike math. This is the primitive the
 * clear-line-of-sight clause of the lit-test will call against each edge.
 */
export function segmentsIntersect(
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  p4x: number,
  p4y: number,
): boolean {
  const d1x = p2x - p1x;
  const d1y = p2y - p1y;
  const d2x = p4x - p3x;
  const d2y = p4y - p3y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-9) return false;
  const t = ((p3x - p1x) * d2y - (p3y - p1y) * d2x) / denom;
  const u = ((p3x - p1x) * d1y - (p3y - p1y) * d1x) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** True if the segment a->b crosses ANY occluder edge (terrain blocks it). */
export function segmentBlockedByOccluders(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  occluders: readonly OccluderEdge[],
): boolean {
  for (const e of occluders) {
    if (segmentsIntersect(ax, ay, bx, by, e.ax, e.ay, e.bx, e.by)) return true;
  }
  return false;
}
