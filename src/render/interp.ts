/**
 * Render-side interpolation helpers. The simulation steps at a fixed rate and
 * stores prev + current state per entity; the renderer lerps between them by the
 * loop's `alpha` for smoothness. Pixi-free so it stays trivially testable.
 */

/** Linear interpolation. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Interpolate an angle the short way around the circle (handles the 0/2π seam),
 * for smoothly-rotating beams that don't snap when they wrap.
 */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  const TAU = Math.PI * 2;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return a + d * t;
}
