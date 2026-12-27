// Draw a chart as a PNG, and print how close danger lies down-current of each lane.
//   npx vite-node tools/preview.ts <outDir> [mapId ...]
// Every coast a run may call at is drawn on every leg it may stand on, under ids such as run-equinox-4. Turned
// over it is drawn only when asked for by name: run-equinox-4-across, -down or -round.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import type { Polygon, Vec2 } from '../src/game/types';
import { CAMPAIGN, LONG_WATCH } from '../src/game/maps';
import { inAny } from '../src/game/geometry';
import { CELL, HULL, PILOT, WORLD_H, WORLD_W } from '../src/game/tuning';
import { buildWorld, cellCentre, hazardDistance, laneAt, LANE_STEP, worksAt, type World } from '../src/game/world';
import { FLIPS } from '../src/game/flip';
import { everyStand } from './runs';

type Rgb = readonly [number, number, number];

class Canvas {
  readonly px: Uint8Array;
  constructor(readonly w: number, readonly h: number) {
    this.px = new Uint8Array(w * h * 3);
  }
  set(x: number, y: number, [r, g, b]: Rgb): void {
    const i = Math.floor(x);
    const j = Math.floor(y);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return;
    this.px.set([r, g, b], (j * this.w + i) * 3);
  }
  dot(p: Vec2, r: number, c: Rgb): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) this.set(p.x + x, p.y + y, c);
  }
  line(a: Vec2, b: Vec2, c: Rgb, r = 1): void {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) || 1;
    for (let i = 0; i <= n; i++) this.dot({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, r, c);
  }
  outline(p: Polygon, c: Rgb, r = 1): void {
    p.forEach((a, i) => this.line(a, p[(i + 1) % p.length]!, c, r));
  }
  png(): Buffer {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) raw.set(this.px.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1);
    const chunk = (type: string, data: Buffer): Buffer => {
      const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
      const out = Buffer.alloc(body.length + 8);
      out.writeUInt32BE(data.length, 0);
      body.copy(out, 4);
      out.writeUInt32BE(crc32(body), body.length + 4);
      return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(this.w, 0);
    head.writeUInt32BE(this.h, 4);
    head.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

/** Clear water between the lane at `s` and the first rock the current would carry a ship onto. */
function leeway(w: World, lane: number, s: number, dir: number): number {
  const p = laneAt(w.lanes[lane]!, s);
  let d = 0;
  while (d < 400 && hazardDistance(w, p.x + Math.cos(dir) * d, p.y + Math.sin(dir) * d) > HULL) d += 4;
  return d;
}

const LAND: Rgb = [226, 198, 122];
const RIDGE: Rgb = [178, 140, 74];
const MEADOW: Rgb = [244, 214, 90];
const INK: Rgb = [29, 43, 54];
const RED: Rgb = [200, 55, 31];

function draw(w: World): Canvas {
  const c = new Canvas(WORLD_W, WORLD_H);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const d = hazardDistance(w, x, y);
      const land = inAny(x, y, w.land);
      const col: Rgb = land
        ? inAny(x, y, w.ridges) ? RIDGE : inAny(x, y, w.meadows) ? MEADOW : LAND
        : d < 0 ? [140, 123, 90] : d < 22 ? [180, 215, 223] : d < 60 ? [210, 230, 232] : [234, 241, 239];
      c.set(x, y, x % CELL === 0 || y % CELL === 0 ? [col[0] - 8, col[1] - 8, col[2] - 8] : col);
    }
  }
  for (const p of w.land) c.outline(p, INK);
  for (const p of w.ridges) c.outline(p, [120, 90, 40]);
  // Interface overlays, so key water can be kept clear of them.
  for (const [x0, y0, x1, y1] of [[0, 0, 1599, 70], [0, 850, 420, 999], [1400, 800, 1599, 999], [1300, 70, 1599, 999]] as const) {
    c.outline([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], [190, 190, 190], 0);
  }
  w.lanes.forEach((lane, li) => {
    lane.points.forEach((p) => c.dot(p, 2, [168, 30, 99]));
    const seen = new Set<number>();
    for (const n of w.map.nights) {
      if (seen.has(n.currentDir)) continue;
      seen.add(n.currentDir);
      for (let s = 0; s < lane.length - PILOT; s += 20) {
        const gap = leeway(w, li, s, n.currentDir);
        if (gap > 100) continue;
        const p = laneAt(lane, s);
        c.line(p, { x: p.x + Math.cos(n.currentDir) * gap, y: p.y + Math.sin(n.currentDir) * gap }, gap < 32 ? RED : [230, 150, 60], 0);
      }
    }
  });
  const h = w.harbour;
  c.outline([{ x: h.x - 16, y: h.y - 16 }, { x: h.x + 16, y: h.y - 16 }, { x: h.x + 16, y: h.y + 16 }, { x: h.x - 16, y: h.y + 16 }], INK, 2);
  for (const b of w.map.preset ?? []) {
    c.line(cellCentre(b.cell), worksAt(b.kind, b.cell), INK, 3);
    c.dot(worksAt(b.kind, b.cell), 9, [168, 30, 99]);
  }
  for (const l of w.map.labels) {
    const len = (l.text.length * (l.size ?? 22) * 0.5) / 2;
    const a = l.angle ?? 0;
    const end = (k: number): Vec2 => ({ x: l.x + Math.cos(a) * len * k, y: l.y + Math.sin(a) * len * k });
    c.line(end(-1), end(1), l.kind === 'water' ? [40, 90, 200] : [90, 60, 20], Math.round((l.size ?? 22) / 4));
  }
  return c;
}

function main(outDir: string, ids: readonly string[]): void {
  for (const map of [...CAMPAIGN, LONG_WATCH, ...FLIPS.flatMap((flip) => everyStand(flip).flat())]) {
    if (ids.length > 0 ? !ids.includes(map.id) : (map.flip ?? 'plain') !== 'plain') continue;
    const w = buildWorld(map);
    writeFileSync(join(outDir, `${map.id}.png`), draw(w).png());
    w.lanes.forEach((lane, li) => {
      const near = Math.min(...lane.points.slice(0, -PILOT / LANE_STEP).map((p) => hazardDistance(w, p.x, p.y)));
      const end = lane.points[lane.points.length - 1]!;
      console.log(`${map.id} / ${lane.name}: ${lane.length}u, closest rock ${near.toFixed(0)}u, ends ${Math.hypot(end.x - w.harbour.x, end.y - w.harbour.y).toFixed(0)}u from the harbour`);
      for (const dir of new Set(map.nights.map((n) => n.currentDir))) {
        const gaps: string[] = [];
        for (let s = 280; s < lane.length - PILOT; s += 40) gaps.push(String(Math.min(leeway(w, li, s, dir), 199)));
        console.log(`   current ${Math.round((dir * 180) / Math.PI + 90)}deg, leeway from s=280 by 40: ${gaps.join(' ')}`);
      }
    });
  }
}

main(process.argv[2] ?? '.', process.argv.slice(3));
