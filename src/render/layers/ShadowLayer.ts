import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import type { Vec2 } from '../../game/types';
import {
  type Transform,
  worldToScreenX,
  worldToScreenY,
} from '../transform';

/**
 * Draws the hard-edged shadows terrain casts from each light, as sea-dark
 * polygons painted ON TOP of the additive light layer (carving the beam where
 * land blocks it). This is COSMETIC — the authoritative occlusion is the
 * lit-test's line-of-sight clause in src/game/lit.ts. The silhouette projection
 * is ported from the gameplay spike's buildShadow; it is consistent with that
 * test (a ship behind the headland reads unlit, and the drawn shadow covers it).
 */

/** Sea color (matches PixiRenderer's background) so shadows read as plain dark sea. */
const SHADOW_COLOR = 0x070b10;

/** Smallest signed angular difference a-b, wrapped to (-π, π]. */
function angleDiff(a: number, b: number): number {
  let d = a - b;
  const TAU = Math.PI * 2;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

/**
 * Build the shadow polygon a single occluder casts from `origin`: the two
 * silhouette-extreme vertices, plus those two projected radially away by
 * `projectDist`. Ported from the spike.
 */
function buildShadow(
  origin: Vec2,
  verts: readonly Vec2[],
  projectDist: number,
): Vec2[] {
  const n = verts.length;
  let minIdx = 0;
  let maxIdx = 0;
  let minRel = Infinity;
  let maxRel = -Infinity;
  const base = Math.atan2(verts[0]!.y - origin.y, verts[0]!.x - origin.x);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(verts[i]!.y - origin.y, verts[i]!.x - origin.x);
    const rel = angleDiff(a, base);
    if (rel < minRel) {
      minRel = rel;
      minIdx = i;
    }
    if (rel > maxRel) {
      maxRel = rel;
      maxIdx = i;
    }
  }
  const v1 = verts[minIdx]!;
  const v2 = verts[maxIdx]!;
  const project = (pt: Vec2): Vec2 => {
    const a = Math.atan2(pt.y - origin.y, pt.x - origin.x);
    return {
      x: origin.x + Math.cos(a) * projectDist,
      y: origin.y + Math.sin(a) * projectDist,
    };
  };
  return [v1, v2, project(v2), project(v1)];
}

export class ShadowLayer {
  readonly container = new Container({ label: 'ShadowLayer' });
  private readonly g = new Graphics();

  constructor() {
    this.container.addChild(this.g);
  }

  draw(state: Readonly<GameState>, t: Transform, _alpha: number): void {
    this.g.clear();
    if (state.terrain.length === 0 || state.lighthouses.length === 0) return;

    for (const lh of state.lighthouses) {
      // Project well beyond the lit range so the shadow covers all lit water.
      const projectDist = lh.lamp.range * 1.8;
      for (const poly of state.terrain) {
        if (poly.length < 3) continue;
        const shadow = buildShadow(lh.origin, poly, projectDist);
        this.pushPoly(shadow, t);
      }
    }
    this.g.fill({ color: SHADOW_COLOR, alpha: 1 });
  }

  private pushPoly(poly: readonly Vec2[], t: Transform): void {
    const pts: number[] = [];
    for (const v of poly) {
      pts.push(worldToScreenX(t, v.x), worldToScreenY(t, v.y));
    }
    this.g.poly(pts, true);
  }
}
