// The country behind the coast: a patchwork of enclosed fields, woods, farms and
// lanes, all cut in line. It carries no rule, so by night it all but disappears and
// a passing beam finds it again.
import { hash, rng } from '../game/rng';
import { TAU, WORLD_H, WORLD_W } from '../game/tuning';
import type { World } from '../game/world';
import { sample, type Field } from './field';
import { INK } from './palette';
import type { Pen } from './Pen';
import { cottage } from './symbols';

type Open = (x: number, y: number, pad: number) => boolean;

function tree(pen: Pen, x: number, y: number, s: number): void {
  pen.taper(x - s * 0.4, y + s * 0.25, x + s * 1.7, y + s * 0.35, 1.2, 0.3, INK.scene);
  pen.line(x, y, x, y - s * 0.7, 0.9, INK.scene);
  const cy = y - s * 1.25;
  pen.disc(x, cy, s * 0.84, INK.scene);
  pen.disc(x, cy, s * 0.84 - 0.75, INK.leaf);
  // Foliage in short curls, thick on the side away from the light.
  for (let k = 0; k < 3; k++) {
    const v = cy - s * 0.35 + k * s * 0.36;
    pen.taper(x + s * 0.68, v, x - s * 0.05 * k, v + s * 0.18, 1.3, 0.2, INK.scene);
  }
}

function pine(pen: Pen, x: number, y: number, s: number): void {
  pen.taper(x, y + 0.5, x + s * 1.5, y + 0.6, 1.1, 0.2, INK.scene);
  pen.fill([x, y - s * 2.5, x + s * 0.62, y - s * 0.3, x - s * 0.62, y - s * 0.3], INK.leaf);
  pen.line(x, y, x, y - s * 2.6, 0.8, INK.scene);
  for (let k = 1; k <= 4; k++) {
    const v = y - s * 2.5 + (k * s * 2.2) / 4;
    const h = (s * 0.68 * k) / 4;
    pen.taper(x, v - h * 0.5, x + h, v, 1.4, 0.4, INK.scene);
    pen.taper(x, v - h * 0.5, x - h, v, 0.8, 0.3, INK.scene);
  }
}

function windmill(pen: Pen, x: number, y: number): void {
  pen.shape([x - 6, y, x - 3.8, y - 17, x + 3.8, y - 17, x + 6, y], INK.scenePaper, INK.scene, 1);
  pen.hatch([x + 0.6, y - 17, x + 3.8, y - 17, x + 6, y, x + 1.5, y], 0, 1.9, 0.7, INK.scene);
  pen.shape([x - 4.4, y - 17, x, y - 22, x + 4.4, y - 17], INK.sceneRoof, INK.scene, 0.9);
  for (let k = 0; k < 4; k++) {
    const a = 0.5 + (k * TAU) / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pen.line(x, y - 18, x + c * 15, y - 18 + s * 15, 1, INK.scene);
    for (let t = 5; t < 15; t += 2.4) pen.line(x + c * t, y - 18 + s * t, x + c * t - s * 4, y - 18 + s * t + c * 4, 0.55, INK.scene);
    pen.line(x + c * 5 - s * 4, y - 18 + s * 5 + c * 4, x + c * 15 - s * 4, y - 18 + s * 15 + c * 4, 0.7, INK.scene);
  }
}

/** One enclosed field: a quadrilateral, its wash and its crop. */
function parcel(pen: Pen, q: readonly number[], r: () => number): void {
  const shrink = (k: number): number[] => {
    const cx = (q[0]! + q[2]! + q[4]! + q[6]!) / 4;
    const cy = (q[1]! + q[3]! + q[5]! + q[7]!) / 4;
    return q.map((v, i) => (i % 2 === 0 ? cx + (v - cx) * k : cy + (v - cy) * k));
  };
  const wash = [INK.washGreen, INK.washOchre, INK.washRose, null, INK.washGreen, INK.washOchre][Math.floor(r() * 6)];
  if (wash) pen.fill(q, wash);
  const inner = shrink(0.86);
  const side = Math.atan2(q[3]! - q[1]!, q[2]! - q[0]!);
  const crop = r();
  if (crop < 0.42) pen.hatch(inner, side + (r() < 0.5 ? 0 : Math.PI / 2), 3.6 + r() * 1.2, 0.7, INK.sceneSoft);
  else if (crop < 0.72) {
    // Stubble or pasture, in broken rows.
    const c = Math.cos(side);
    const s = Math.sin(side);
    const cx = (q[0]! + q[4]!) / 2;
    const cy = (q[1]! + q[5]!) / 2;
    const lu = Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!) * 0.4;
    const lv = Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!) * 0.38;
    const dots = crop < 0.58;
    for (let v = -lv; v <= lv; v += dots ? 4.6 : 7) {
      for (let u = -lu + ((Math.round(v) % 2) * 2.5); u <= lu; u += dots ? 5 : 9) {
        const x = cx + c * u - s * v;
        const y = cy + s * u + c * v;
        if (dots) pen.disc(x, y, 0.7, INK.sceneSoft);
        else for (const d of [-1.6, 0, 1.6]) pen.taper(x + d * 0.5, y, x + d, y - 3.2, 0.8, 0.3, INK.scene);
      }
    }
  } else if (crop < 0.84) {
    for (const [u, v] of [[0.24, 0.3], [0.5, 0.28], [0.76, 0.3], [0.24, 0.74], [0.5, 0.72], [0.76, 0.74]] as const) {
      const x = (q[0]! * (1 - u) + q[2]! * u) * (1 - v) + (q[6]! * (1 - u) + q[4]! * u) * v;
      const y = (q[1]! * (1 - u) + q[3]! * u) * (1 - v) + (q[7]! * (1 - u) + q[5]! * u) * v;
      tree(pen, x, y + 3, 4.1);
    }
  }
  pen.path(q, 0.95, INK.scene, 1, 1, true);
  // Hedgerow bushes along two sides; the other two belong to the neighbours.
  for (let i = 0; i < 2; i++) {
    for (let t = 0.1; t < 1; t += 0.13 + r() * 0.1) {
      if (r() < 0.42) pen.disc(q[i * 2]! + (q[i * 2 + 2]! - q[i * 2]!) * t, q[i * 2 + 1]! + (q[i * 2 + 3]! - q[i * 2 + 1]!) * t, 1.2 + r() * 0.9, INK.scene);
    }
  }
}

export function drawScenery(pen: Pen, w: World, f: Field, clear: (x: number, y: number, pad: number) => boolean): void {
  const r = rng(hash(`${w.map.id} country`));
  const h = w.harbour;
  const open: Open = (x, y, pad) =>
    x > 26 && y > 26 && x < WORLD_W - 26 && y < WORLD_H - 26
    && sample(f.land, x, y) < -pad && sample(f.ridge, x, y) > pad * 0.55 && sample(f.meadow, x, y) > 8
    && Math.hypot(x - h.x, y - h.y) > 88 && clear(x, y, 5);

  // Corners are shared, so neighbouring fields share their hedges.
  const turn = -0.32 + r() * 0.64;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const cols = 60;
  const rows = 54;
  const px: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = (i - cols / 2) * 39 + (r() - 0.5) * 17 + Math.sin(j * 0.7) * 12;
      const v = (j - rows / 2) * 30 + (r() - 0.5) * 13 + Math.sin(i * 0.55) * 12;
      px.push(WORLD_W / 2 + c * u - s * v, WORLD_H / 2 + s * u + c * v);
    }
  }
  const things: { y: number; draw: () => void }[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = (j * (cols + 1) + i) * 2;
      const n = (cols + 1) * 2;
      const q = [px[k]!, px[k + 1]!, px[k + 2]!, px[k + 3]!, px[k + n + 2]!, px[k + n + 3]!, px[k + n]!, px[k + n + 1]!];
      const cx = (q[0]! + q[4]!) / 2;
      const cy = (q[1]! + q[5]!) / 2;
      const inside = [0, 2, 4, 6].every((e) => open(q[e]!, q[e + 1]!, 8));
      const luck = r();
      if (inside && open(cx, cy, 11) && luck < 0.84) {
        parcel(pen, q, r);
        if (r() < 0.1) things.push({ y: cy, draw: () => cottage(pen, cx, cy + 4, 15, 10, INK.scenePaper, INK.sceneRoof, INK.scene) });
        continue;
      }
      if (!open(cx, cy, 9)) continue;
      // Between the fields: woods, a farm, or a mill.
      if (luck > 0.985) things.push({ y: cy, draw: () => windmill(pen, cx, cy + 6) });
      else if (luck > 0.94) things.push({ y: cy, draw: () => cottage(pen, cx, cy + 4, 16, 11, INK.scenePaper, INK.sceneRoof, INK.scene) });
      else {
        const wood = r() < 0.4;
        const size = 4 + Math.floor(r() * 9);
        for (let t = 0; t < size; t++) {
          const x = cx + (r() - 0.5) * 42;
          const y = cy + (r() - 0.5) * 32;
          const big = 4 + r() * 1.7;
          if (open(x, y, 9)) things.push({ y, draw: () => (wood ? pine(pen, x, y, big * 0.95) : tree(pen, x, y, big)) });
        }
      }
    }
  }
  for (const t of things.sort((a, b) => a.y - b.y)) t.draw();
}
