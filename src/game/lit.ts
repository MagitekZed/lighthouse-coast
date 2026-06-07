// The authoritative lit-test (DESIGN.md, signature mechanic). Renderer-agnostic:
// NO pixi, no src/render. If the cosmetic shadow ever disagrees with this test,
// THIS wins. Never read GPU pixels to decide lit-state.

import type { OccluderEdge, Vec2, LampConfig } from './types';
import { segmentBlockedByOccluders } from './Occluder';

const TAU = Math.PI * 2;

/** Smallest signed angular difference a-b, wrapped to (-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

/**
 * Hysteresis epsilon (radians) added to the arc half-width when re-testing an
 * ALREADY-lit ship, so a ship grazing a beam edge / shoreline does not strobe
 * lit/unlit per frame. Off-by-default for newly-lit ships (stricter to turn on,
 * lenient to turn off).
 */
const ARC_HYSTERESIS = 0.04;

/** A cone snapshot fed to the lit-test: a lamp origin + its live primary bearing. */
export interface Cone {
  readonly origin: Vec2;
  /** Live bearing of the primary beam, radians. */
  readonly bearing: number;
  readonly lamp: LampConfig;
}

/**
 * Is `point` within ANY of the cone's beams angularly? Beams are equally spaced
 * around the circle: beam k faces `bearing + k * (2π / beamCount)`. For the
 * default double-ended lamp (beamCount 2) this is the forward wedge OR the
 * opposed wedge, 180° apart. Wrap-aware at the 0/2π seam via angleDiff.
 */
export function inArc(
  point: Vec2,
  cone: Cone,
  hysteresis = 0,
): boolean {
  const ang = Math.atan2(point.y - cone.origin.y, point.x - cone.origin.x);
  const limit = cone.lamp.halfArc + hysteresis;
  const step = TAU / cone.lamp.beamCount;
  for (let k = 0; k < cone.lamp.beamCount; k++) {
    if (Math.abs(angleDiff(ang, cone.bearing + k * step)) <= limit) return true;
  }
  return false;
}

/** Is `point` within the cone's range? */
export function inRange(point: Vec2, cone: Cone): boolean {
  const dx = point.x - cone.origin.x;
  const dy = point.y - cone.origin.y;
  return dx * dx + dy * dy <= cone.lamp.range * cone.lamp.range;
}

/** Clear line of sight: no occluder edge between the lamp origin and the point. */
export function clearLineOfSight(
  point: Vec2,
  cone: Cone,
  occluders: readonly OccluderEdge[],
): boolean {
  return !segmentBlockedByOccluders(
    cone.origin.x,
    cone.origin.y,
    point.x,
    point.y,
    occluders,
  );
}

/**
 * The three-clause lit-test for ONE cone: inArc AND inRange AND clearLineOfSight.
 * `wasLit` enables arc hysteresis (a ship already lit gets a slightly wider arc
 * before it counts as dark) to prevent per-frame strobing at beam/shore edges.
 */
export function isLitByCone(
  point: Vec2,
  cone: Cone,
  occluders: readonly OccluderEdge[],
  wasLit = false,
): boolean {
  if (!inRange(point, cone)) return false;
  if (!inArc(point, cone, wasLit ? ARC_HYSTERESIS : 0)) return false;
  return clearLineOfSight(point, cone, occluders);
}

/** A point is lit if ANY cone lights it (all share the same occluder list). */
export function isLit(
  point: Vec2,
  cones: readonly Cone[],
  occluders: readonly OccluderEdge[],
  wasLit = false,
): boolean {
  for (const cone of cones) {
    if (isLitByCone(point, cone, occluders, wasLit)) return true;
  }
  return false;
}
