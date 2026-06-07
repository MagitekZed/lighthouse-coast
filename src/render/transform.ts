/**
 * World->screen transform. The simulation works in continuous world coordinates;
 * the renderer maps them to screen pixels. Phase 0 uses a simple
 * uniform-scale + offset transform (the world board is letterboxed/centered to
 * fit the window). Pan/zoom can extend this later without touching the sim.
 *
 * This file is renderer-side but deliberately Pixi-free so it stays trivially
 * testable.
 */

export interface Transform {
  /** uniform scale (world px -> screen px) */
  readonly scale: number;
  /** screen-space offset applied after scaling */
  readonly offsetX: number;
  readonly offsetY: number;
}

export const IDENTITY_TRANSFORM: Transform = { scale: 1, offsetX: 0, offsetY: 0 };

/**
 * Fit a world rect of `worldW`x`worldH` into a `screenW`x`screenH` viewport,
 * preserving aspect ratio and centering (letterbox). Returns the transform.
 */
export function fitTransform(
  worldW: number,
  worldH: number,
  screenW: number,
  screenH: number,
): Transform {
  const scale = Math.min(screenW / worldW, screenH / worldH);
  const offsetX = (screenW - worldW * scale) / 2;
  const offsetY = (screenH - worldH * scale) / 2;
  return { scale, offsetX, offsetY };
}

export function worldToScreenX(t: Transform, x: number): number {
  return x * t.scale + t.offsetX;
}

export function worldToScreenY(t: Transform, y: number): number {
  return y * t.scale + t.offsetY;
}

export function screenToWorldX(t: Transform, sx: number): number {
  return (sx - t.offsetX) / t.scale;
}

export function screenToWorldY(t: Transform, sy: number): number {
  return (sy - t.offsetY) / t.scale;
}
