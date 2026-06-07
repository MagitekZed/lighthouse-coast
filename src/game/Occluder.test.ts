import { describe, it, expect } from 'vitest';
import {
  expandPolygon,
  expandPolygons,
  segmentsIntersect,
  segmentBlockedByOccluders,
} from './Occluder';
import type { Polygon } from './types';
import { DEMO_MAP } from './maps/demo';

// Headless: imports nothing from src/render and no pixi.js. Proves the
// simulation geometry is testable with no canvas.

describe('expandPolygon', () => {
  it('expands a square into 4 closed edges (last wraps to first)', () => {
    const square: Polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const edges = expandPolygon(square);
    expect(edges).toHaveLength(4);
    expect(edges).toEqual([
      { ax: 0, ay: 0, bx: 10, by: 0 },
      { ax: 10, ay: 0, bx: 10, by: 10 },
      { ax: 10, ay: 10, bx: 0, by: 10 },
      { ax: 0, ay: 10, bx: 0, by: 0 },
    ]);
  });

  it('yields no edges for degenerate polygons', () => {
    expect(expandPolygon([])).toEqual([]);
    expect(expandPolygon([{ x: 1, y: 2 }])).toEqual([]);
  });

  it('produces one edge per vertex for an N-gon', () => {
    const triangle: Polygon = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 2, y: 3 },
    ];
    expect(expandPolygon(triangle)).toHaveLength(3);
  });
});

describe('expandPolygons', () => {
  it('flattens multiple polygons into one edge list (sum of vertices)', () => {
    const a: Polygon = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    const b: Polygon = [
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: 6 },
      { x: 5, y: 6 },
    ];
    expect(expandPolygons([a, b])).toHaveLength(3 + 4);
  });

  it('expands the demo coastline into its expected edge count', () => {
    // The demo headland polygon has 7 vertices -> 7 closed edges.
    const edges = expandPolygons(DEMO_MAP.terrain);
    const vertexCount = DEMO_MAP.terrain.reduce((n, p) => n + p.length, 0);
    expect(vertexCount).toBe(7);
    expect(edges).toHaveLength(7);
  });
});

describe('segmentsIntersect', () => {
  it('detects a clean crossing', () => {
    expect(segmentsIntersect(0, 0, 10, 10, 0, 10, 10, 0)).toBe(true);
  });

  it('returns false for non-crossing segments', () => {
    expect(segmentsIntersect(0, 0, 1, 0, 0, 5, 1, 5)).toBe(false);
  });

  it('returns false for parallel (degenerate) segments', () => {
    expect(segmentsIntersect(0, 0, 10, 0, 0, 1, 10, 1)).toBe(false);
  });
});

describe('segmentBlockedByOccluders', () => {
  it('reports a ray blocked when it crosses a terrain edge', () => {
    const occ = expandPolygon([
      { x: 4, y: -5 },
      { x: 4, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: -5 },
    ]);
    // Horizontal ray from left of the box to its right passes through it.
    expect(segmentBlockedByOccluders(0, 0, 10, 0, occ)).toBe(true);
    // A ray that stays left of the box is clear.
    expect(segmentBlockedByOccluders(0, 0, 3, 0, occ)).toBe(false);
  });
});
