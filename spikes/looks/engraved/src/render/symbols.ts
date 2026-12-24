// Chart symbols for everything the keeper builds, and for what the sea keeps.
import { BUOY_RADIUS, CELL, TAU } from '../game/tuning';
import type { Cell, LensKind, ShipKind } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK, type Ink } from './palette';
import { arcPoints, type Pen } from './Pen';

/** How far below its lantern a tower stands. The lantern itself is exactly where the light leaves from. */
export const TOWER = 62;
const GROW = 1.2;

const AIM: Readonly<Record<LensKind, readonly [number, number]>> = {
  standard: [40, 0.2], twin: [32, 0.2], long: [58, 0.1],
};

/** Half width of the tower at depth y below the lantern: a waisted column, spreading at the foot. */
const waist = (y: number): number => 5.6 + 2.2 * ((y - 9) / 36) + 2.6 * ((y - 9) / 36) ** 4;

/** A small house in elevation: gable end lit, long side ruled in shade. */
export function cottage(pen: Pen, x: number, y: number, w: number, hgt: number, wall: Ink, roof: Ink, line: Ink, alpha = 1): void {
  const g = w * 0.36;
  const r = hgt * 0.72;
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  pen.fill([x0, y, x0, y - hgt * 0.62, x1, y - hgt * 0.62, x1, y], wall, alpha);
  pen.fill([x0 + g / 2, y - hgt * 0.62 - r, x1 - g / 2, y - hgt * 0.62 - r, x1 + 1, y - hgt * 0.58, x0 + g, y - hgt * 0.58], roof, alpha);
  pen.fill([x0, y, x0 - 0.5, y - hgt * 0.6, x0 + g / 2, y - hgt * 0.62 - r, x0 + g, y - hgt * 0.6, x0 + g, y], wall, alpha);
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    pen.line(x0 + g * (0.5 + 0.5 * t), y - hgt * 0.62 - r * (1 - t), x1 - g * 0.5 * (1 - t) + t, y - hgt * 0.62 - r * (1 - t), 0.55, line, alpha * 0.8);
  }
  for (let v = x0 + g + 1.6; v < x1; v += 1.7) pen.line(v, y - hgt * 0.55, v, y, 0.5, line, alpha * 0.55);
  pen.path([x0, y, x0, y - hgt * 0.6, x0 + g / 2, y - hgt * 0.62 - r, x1 - g / 2, y - hgt * 0.62 - r, x1 + 0.6, y - hgt * 0.58, x1, y], 0.85, line, alpha, alpha, true);
  pen.path([x0 + g / 2, y - hgt * 0.62 - r, x0 + g, y - hgt * 0.58, x0 + g, y], 0.75, line, alpha);
}

/** A tower in elevation, as the old charts drew them. (x, y) is the lantern. */
export function lighthouse(pen: Pen, x: number, y: number, bearing: number, lens: LensKind, live: boolean, alpha = 1, glow = 0): void {
  const beams = lens === 'twin' ? 2 : 1;
  const [reach, spread] = AIM[lens];
  pen.at(x, y);
  pen.glow(0, 31, 52, INK.paper, alpha * 0.95);
  pen.glow(0, 4, 30, INK.paper, alpha * 0.9);
  if (glow > 0.02) {
    // By night the lantern burns: a soft halo with ruled rays standing out of it.
    pen.glow(0, 0, 74, INK.gold, 0.34 * glow * alpha);
    pen.glow(0, 0, 30, INK.lantern, 0.85 * glow * alpha);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      const l = (i % 4 === 0 ? 34 : i % 2 === 0 ? 25 : 19) * (0.75 + 0.25 * glow);
      pen.taper(Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * l, Math.sin(a) * l, 1.5, 0.2, INK.lantern, alpha * glow * 0.9);
    }
  }
  if (live && glow < 0.3) {
    for (let k = 0; k < beams; k++) {
      const face = bearing + (k * TAU) / beams;
      for (let i = -3; i <= 3; i++) {
        const a = face + (i / 3) * spread;
        const l = reach - Math.abs(i) * 3.5;
        pen.taper(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * l, Math.sin(a) * l, 3.1 - Math.abs(i) * 0.45, 0.3, INK.magenta, alpha);
      }
    }
  }
  // The rock it stands on.
  pen.at(x, y, 0, GROW);
  const rock = [-21, 55, -19, 48.5, -13, 46.5, -9, 43, 8, 42.5, 13, 46, 19, 47, 23, 53, 21, 56.5, 8, 58.5, -10, 58.5];
  pen.shape(rock, INK.stone, INK.main, 1.3, alpha);
  pen.hatch([2, 58, 4, 46, 13, 46.5, 19, 47.5, 22.5, 53, 21, 56, 8, 58], 1.9, 2, 0.8, INK.etch, alpha * 0.8);
  pen.hatch([-19, 55, -17, 50, -10, 47, -8, 57], 1.25, 3, 0.6, INK.etch, alpha * 0.6);
  cottage(pen, 17.5, 50, 15, 10.5, INK.tower, INK.roof, INK.etch, alpha);
  // The tower.
  const left: number[] = [];
  const right: number[] = [];
  for (let v = 9; v <= 46; v += 6.16) {
    left.push(-waist(v), v);
    right.unshift(waist(v), v);
  }
  const body: number[] = [...left];
  for (let v = 45.96; v >= 8.9; v -= 6.16) body.push(waist(v), v);
  pen.fill(body, INK.tower, alpha);
  if (lens !== 'standard') {
    // Its lens is painted on its walls: hoops for a twin, a barber's twist for a long one.
    for (const v of lens === 'twin' ? [13, 24, 35] : [11, 20, 29, 38]) {
      const drop = lens === 'twin' ? 0 : 5.5;
      const t = lens === 'twin' ? 5.5 : 4;
      pen.fill([-waist(v), v, waist(v + drop), v + drop, waist(v + drop + t), v + drop + t, -waist(v + t), v + t], INK.towerDark, alpha);
    }
  }
  // Round in the light: ruled courses that thicken into the shaded side.
  for (let v = 10.5; v < 46; v += 1.95) {
    const h = waist(v);
    pen.path([h * 0.02, v + 0.75, h * 0.55, v + 0.45, h, v - 0.3], 0.85, INK.etch, alpha * 0.25, alpha);
    pen.line(-h, v - 0.2, -h * 0.72, v + 0.25, 0.6, INK.etch, alpha * 0.6);
  }
  pen.path(left, 1.5, INK.main, alpha);
  pen.path(right, 2, INK.main, alpha);
  pen.shape([-2.4, 46, -2.4, 40.5, 0, 38.6, 2.4, 40.5, 2.4, 46], INK.etch, INK.etch, 0.6, alpha);
  pen.line(-1, 18, -1, 21, 1.9, INK.etch, alpha);
  pen.line(-1, 29, -1, 32, 1.9, INK.etch, alpha);
  // Gallery, lantern room, dome, ball and vane.
  pen.shape([-9.6, 6.4, 9.6, 6.4, 7, 10, -7, 10], INK.tower, INK.main, 1.2, alpha);
  pen.line(-6, 8.6, 6, 8.6, 0.6, INK.etch, alpha * 0.8);
  pen.line(-10, 2.9, 10, 2.9, 0.8, INK.main, alpha);
  for (const v of [-9.4, -7.2, 7.2, 9.4]) pen.line(v, 2.9, v, 6.4, 0.75, INK.main, alpha);
  pen.shape([-5.6, 6.2, -5.6, -5.6, 5.6, -5.6, 5.6, 6.2], live ? INK.lantern : INK.hull, INK.main, 1.3, alpha);
  if (live) pen.disc(0, 0.4, 3.1, INK.pale, alpha);
  for (const v of [-2, 2]) pen.line(v, -5.6, v, 6.2, 0.7, INK.etch, alpha * 0.85);
  pen.shape([-7.6, -5.6, -6.3, -9.2, -3.6, -12, 0, -13.2, 3.6, -12, 6.3, -9.2, 7.6, -5.6], INK.towerDark, INK.main, 1.2, alpha);
  pen.taper(3.8, -6.4, 1.2, -12, 1.3, 0.4, INK.etch, alpha * 0.8);
  pen.line(0, -13.2, 0, -20.5, 1.1, INK.main, alpha);
  pen.disc(0, -15.4, 1.6, INK.main, alpha);
  pen.line(-3, -19.4, 4, -19.4, 1, INK.main, alpha);
  if (!live) {
    pen.line(-9, 9, 9, -9, 2.4, INK.danger, alpha);
    pen.line(-9, -9, 9, 9, 2.4, INK.danger, alpha);
  }
  pen.home();
}

/** `glow` 0..1: how strongly it is throwing light right now; null where no lamp can ever strike it. */
export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha = 1): void {
  pen.at(x, y);
  pen.glow(0, 2, 28, INK.paper, alpha * 0.9);
  if (glow !== null) {
    for (let i = -2; i <= 2; i++) {
      const a = facing + i * 0.13;
      pen.taper(Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * (42 - Math.abs(i) * 4), Math.sin(a) * (42 - Math.abs(i) * 4), 2.8, 0.3, INK.magenta, alpha * (0.4 + 0.6 * glow));
    }
    if (glow > 0.3) pen.glow(0, 0, 34, INK.lantern, alpha * 0.6 * glow);
  }
  // A swinging glass on a trestle, turned to the way it throws.
  pen.at(x, y, 0, 1.25);
  pen.path([-9, 17, 0, 2, 9, 17], 1.9, INK.main, alpha);
  pen.line(-6, 12, 6, 12, 1.2, INK.main, alpha);
  pen.taper(-13, 18, 13, 18, 1, 1.8, INK.main, alpha);
  pen.at(x, y, facing, 1.25);
  const oval = (rx: number, ry: number): number[] => arcPoints(0, 0, 1, 0, TAU).map((v, i) => v * (i % 2 === 0 ? rx : ry));
  pen.shape(oval(5.2, 13), INK.towerDark, INK.main, 1.4, alpha);
  pen.fill(oval(3.2, 10.6), INK.pale, alpha);
  pen.path(oval(3.2, 10.6), 0.9, INK.etch, alpha);
  for (const v of [-5, -1.5, 2]) pen.line(-2, v + 3, 2, v, 0.7, INK.etch, alpha * 0.7);
  pen.home();
}

/** Bell buoy: a caged bell on its float, with earshot rippling out. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha = 1): void {
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * TAU;
    pen.path(arcPoints(x, y, BUOY_RADIUS, a, a + TAU / 112), 1.3, INK.quiet, alpha * 0.9);
  }
  if (moving) {
    for (const k of [0, 0.5]) {
      const t = (time / 4 + k) % 1;
      pen.ring(x, y, 14 + (BUOY_RADIUS - 14) * t, 1.2, INK.quiet, alpha * Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.6);
    }
  }
  pen.at(x, y);
  pen.glow(0, -2, 26, INK.paper, alpha * 0.9);
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.14 : 0;
  pen.at(x, y + 11, lean, 1.35);
  pen.shape([-12, 0, -9.5, -5.5, 9.5, -5.5, 12, 0, 7, 5, -7, 5], INK.towerDark, INK.main, 1.4, alpha);
  pen.hatch([1, -5, 9, -5, 11.5, 0, 7, 4.5, 1, 4.5], 0, 1.7, 0.7, INK.etch, alpha * 0.9);
  pen.path([-7.5, -5.5, -3, -23, 3, -23, 7.5, -5.5], 1.5, INK.main, alpha);
  pen.shape([-4.6, -10, -3.4, -12, -2.6, -17.5, 0, -19.4, 2.6, -17.5, 3.4, -12, 4.6, -10], INK.gold, INK.main, 1, alpha);
  pen.disc(0, -8.8, 1.3, INK.main, alpha);
  pen.shape([-4, -23, 0, -30, 4, -23], INK.magenta, INK.main, 1.1, alpha);
  pen.home();
  for (const [dx, l] of [[-15, 9], [6, 11], [-4, 7]] as const) pen.taper(x + dx * 1.3, y + 19 + (l % 3), x + dx * 1.3 + l * 1.3, y + 19 + (l % 3), 1.2, 0.3, INK.quiet, alpha);
}

/** Colza in flower, planted in rows and drawn in elevation. */
export function colza(pen: Pen, x: number, y: number, alpha = 1): void {
  const h = CELL / 2 - 1;
  pen.at(x, y);
  pen.fill([-h, -h, h, -h, h, h, -h, h], INK.soil, alpha);
  for (let j = 0; j < 5; j++) {
    const v = -h + 6.6 + j * 7.4;
    pen.taper(-h + 1, v + 3, h - 1, v + 3, 1, 1.4, INK.scene, alpha);
    for (let i = 0; i < 6; i++) {
      const u = -h + 4 + i * 6.3 + (j % 2) * 1.6;
      pen.line(u, v + 3, u, v - 1, 0.8, INK.scene, alpha);
      pen.disc(u, v - 1.4, 2.35, INK.colza, alpha);
      pen.disc(u + 0.8, v - 0.6, 0.75, INK.scene, alpha * 0.8);
    }
  }
  pen.path([-h, -h, h, -h, h, h, -h, h], 1.1, INK.scene, alpha, alpha, true);
  pen.home();
}

/** Chart railway: a line with cross ties, turning corners properly. */
export function track(pen: Pen, cells: ReadonlyMap<number, readonly (readonly [number, number])[]>, centre: (k: number) => Cell, bed: Ink, line: Ink, alpha = 1): void {
  for (const pass of [0, 1]) {
    for (const [key, dirs] of cells) {
      const c = centre(key);
      const x = (c.col + 0.5) * CELL;
      const y = (c.row + 0.5) * CELL;
      const h = CELL / 2;
      const [p, q] = dirs;
      const bend = dirs.length === 2 && p![0] * q![0] + p![1] * q![1] === 0;
      if (bend) {
        const cx = (p![0] + q![0]) * h;
        const cy = (p![1] + q![1]) * h;
        const from = Math.atan2(p![1] * h - cy, p![0] * h - cx);
        let to = Math.atan2(q![1] * h - cy, q![0] * h - cx);
        if (to - from > Math.PI) to -= TAU;
        if (from - to > Math.PI) to += TAU;
        if (pass === 0) pen.arc(x + cx, y + cy, h, 5.5, from, to, bed, alpha);
        else {
          pen.arc(x + cx, y + cy, h, 1.5, from, to, line, alpha);
          for (let i = 0; i < 3; i++) {
            const a = from + ((to - from) * (i + 0.5)) / 3;
            const ux = Math.cos(a);
            const uy = Math.sin(a);
            pen.line(x + cx + ux * (h - 2.6), y + cy + uy * (h - 2.6), x + cx + ux * (h + 2.6), y + cy + uy * (h + 2.6), 1.2, line, alpha);
          }
        }
        continue;
      }
      for (const [dx, dy] of dirs) {
        if (pass === 0) pen.path([x, y, x + dx * h, y + dy * h], 5.5, bed, alpha);
        else {
          pen.path([x, y, x + dx * h, y + dy * h], 1.5, line, alpha);
          for (const t of [5, 15]) {
            const tx = x + dx * t;
            const ty = y + dy * t;
            pen.line(tx - dy * 2.6, ty - dx * 2.6, tx + dy * 2.6, ty + dx * 2.6, 1.2, line, alpha);
          }
        }
      }
    }
  }
}

/** Direction from a point on land to the nearest open water, and how far it is. */
export function seaward(f: Field, x: number, y: number): { angle: number; reach: number } {
  let px = x;
  let py = y;
  for (let i = 0; i < 60 && sample(f.land, px, py) < 3; i++) {
    const g = gradient(f.land, px, py, 5);
    px += g.x * 4;
    py += g.y * 4;
  }
  return { angle: Math.atan2(py - y, px - x), reach: Math.hypot(px - x, py - y) };
}

export function jetty(pen: Pen, f: Field, x: number, y: number, alpha = 1): void {
  const { angle, reach } = seaward(f, x, y);
  const end = reach + 16;
  pen.at(x, y, angle);
  pen.path([8, 0, end, 0], 6.4, INK.main, alpha);
  pen.path([8, 0, end - 1, 0], 4, INK.wall, alpha);
  for (let t = 13; t < end; t += 5) pen.line(t, -1.8, t, 1.8, 0.9, INK.main, alpha);
  pen.path([end, -8, end, 8], 5.5, INK.main, alpha);
  pen.path([end, -6.7, end, 6.7], 3.1, INK.wall, alpha);
  pen.home();
}

/** Offset inland from the quay, along it, width and height. */
const ROOFS = [
  [10, -36, 17, 13], [9, -17, 18, 15], [11, 2, 17, 13], [9, 21, 18, 15], [10, 40, 16, 12],
  [27, -46, 17, 13], [27, -26, 19, 15], [29, -6, 17, 14], [27, 30, 18, 14], [28, 49, 16, 12],
  [45, -36, 17, 13], [46, -15, 18, 13], [45, 24, 17, 13], [46, 43, 16, 12], [61, -4, 17, 12], [62, 30, 16, 12],
] as const;

function church(pen: Pen, x: number, y: number): void {
  cottage(pen, x + 11, y, 24, 14, INK.wall, INK.roof, INK.main);
  pen.shape([x - 7, y + 1, x - 7, y - 24, x + 3, y - 24, x + 3, y + 1], INK.wall, INK.main, 1.1);
  pen.shape([x - 8, y - 24, x - 2, y - 47, x + 4, y - 24], INK.roofLit, INK.main, 1.1);
  pen.hatch([x - 2, y - 46, x + 4, y - 24, x - 2, y - 24], 1.35, 1.7, 0.7, INK.main, 0.8);
  pen.hatch([x - 2, y, x - 2, y - 24, x + 3, y - 24, x + 3, y], 0, 2, 0.6, INK.main, 0.6);
  pen.line(x - 2, y - 47, x - 2, y - 54, 1.1, INK.main);
  pen.line(x - 4.2, y - 51.5, x + 0.2, y - 51.5, 1.1, INK.main);
  pen.line(x - 4, y - 18, x - 4, y - 14, 1.8, INK.main);
}

export function harbour(pen: Pen, w: World, f: Field, time: number, night: boolean): void {
  const { x, y } = w.harbour;
  const { angle, reach } = seaward(f, x, y);
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  // Two moles reaching out to hold the water still, with a light on each head.
  pen.at(x, y, angle);
  for (const side of [-1, 1]) {
    const arm = [reach - 7, side * 37, reach + 19, side * 35, reach + 38, side * 16];
    pen.path(arm, 9.5, INK.main);
    pen.path(arm, 6.8, INK.wall);
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      pen.line(reach - 4 + 22 * t, side * (33.5 - 1.6 * t), reach - 4 + 22 * t, side * (39.5 - 1.6 * t), 0.7, INK.main, 0.7);
    }
  }
  pen.path([reach - 5, -38, reach - 5, 38], 2.6, INK.main);
  for (let v = -36; v <= 36; v += 4) pen.line(reach - 5, v, reach - 1.5, v, 0.8, INK.main, 0.8);
  // The town in elevation, back row first.
  const spots = ROOFS.map(([back, ry, rw, rh], i) => {
    const rx = reach - 8 - back;
    return { x: x + c * rx - n * ry, y: y + n * rx + c * ry, w: rw, h: rh, i };
  });
  const cross = { x: x + c * (reach - 72) - n * 8, y: y + n * (reach - 72) + c * 8 };
  pen.home();
  for (const p of spots) pen.glow(p.x, p.y - 5, 21, INK.paper, 0.75);
  let rung = false;
  for (const p of spots.sort((a, b) => a.y - b.y)) {
    if (!rung && cross.y < p.y) {
      church(pen, cross.x, cross.y);
      rung = true;
    }
    cottage(pen, p.x, p.y + 6, p.w, p.h, INK.wall, p.i % 3 === 0 ? INK.roofLit : INK.roof, INK.main);
    if (night && p.i % 3 !== 1) {
      pen.glow(p.x + 3, p.y + 2, 9, INK.gold, 0.3);
      pen.disc(p.x + 2.5, p.y + 2.4, 1.6 + 0.2 * Math.sin(time * 2 + p.i), INK.lantern);
    }
  }
  if (!rung) church(pen, cross.x, cross.y);
  for (const side of [-1, 1]) {
    const px = x + c * (reach + 38) - n * side * 16;
    const py = y + n * (reach + 38) + c * side * 16;
    if (night) pen.glow(px, py - 9, 24, INK.gold, 0.55);
    pen.shape([px - 4.4, py + 3, px - 3, py - 8, px + 3, py - 8, px + 4.4, py + 3], INK.wall, INK.main, 1.2);
    pen.shape([px - 4, py - 8, px, py - 15, px + 4, py - 8], INK.magenta, INK.main, 1);
    if (night) pen.disc(px, py - 9, 2.6, INK.lantern);
  }
}

/** A wreck for good: broken hull down by the head, masts askew, inside its dotted limit. */
export function wreck(pen: Pen, x: number, y: number, scale = 1, alpha = 1): void {
  pen.at(x, y, 0, scale);
  pen.glow(0, -4, 34, INK.paper, alpha * 0.85);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU;
    pen.disc(Math.cos(a) * 27, 2 + Math.sin(a) * 15, 1.35, INK.main, alpha);
  }
  pen.at(x, y, 0.32, scale);
  pen.shape([-19, 4, -17, -7, -11, -5, -3, -4, 2, -7, 5, -3, 9, 5], INK.hull, INK.main, 1.4, alpha);
  pen.line(-15, -2, 3, -1, 1, INK.stripe, alpha * 0.8);
  for (const [m, l, t] of [[-11, 23, -2], [0, 18, 3]] as const) {
    pen.line(m, -4, m + t, -l, 1.9, INK.main, alpha);
    pen.line(m + t * 0.7 - 6, -l * 0.72, m + t * 0.7 + 5, -l * 0.78, 1.3, INK.main, alpha);
  }
  pen.path([-9, -17, -4, -13, -8, -9], 0.9, INK.main, alpha);
  pen.at(x, y, 0, scale);
  for (const [a, b, v] of [[-22, 14, 5], [-15, 20, 8.5], [-10, 7, 12]] as const) pen.taper(a, v, b, v, 1.7, 0.5, INK.main, alpha);
  pen.home();
}

// ── Vessels, in elevation ────────────────────────────────────────────────────
export const HULL_LENGTH: Readonly<Record<ShipKind, number>> = { sloop: 54, packet: 65, freighter: 74 };
const VESSEL = 1.2;

/** How far a vessel reaches from its middle along its course: they are drawn side on, whichever way they sail. */
export const halfLength = (kind: ShipKind, heading: number): number =>
  HULL_LENGTH[kind] * 0.5 * Math.abs(Math.cos(heading)) + 9 * Math.abs(Math.sin(heading));

const SQUARE = (x: number, y: number, w: number, h: number): number[] =>
  [x - w * 0.86, y, x + w * 0.86, y, x + w + 1.8, y + h * 0.6, x + w, y + h, x + 1.2, y + h - 1.5, x - w, y + h, x - w + 1.2, y + h * 0.6];

/**
 * A ship under way. `body` 1 knows its course, 0 is lost: sails slack and dark.
 * `heel` leans it over on a rock. Returns nothing; the masthead light is drawn with it.
 */
export function vessel(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, heel: number, body: number, light: number, time: number): void {
  const side = Math.cos(heading) >= 0 ? 1 : -1;
  const wide = 0.7 + 0.3 * Math.abs(Math.cos(heading));
  const roll = side * (Math.sin(heading) * 0.24 + heel) + Math.sin(time * 1.3 + x * 0.02) * 0.025;
  pen.at(x, y);
  pen.glow(0, -13, 40, INK.paper, 0.92);
  pen.at(x, y + 6, roll, VESSEL * side * wide, VESSEL);
  const sail = (p: number[], shade: number[]): void => {
    pen.fill(p, INK.sailDim);
    pen.fill(p, INK.sail, body);
    pen.hatch(shade, 1.45, 1.8, 0.7, INK.etch, 0.65);
    pen.path(p, 1.15, INK.main, 1, 1, true);
  };
  const boat = (p: number[], strake: number[]): void => {
    pen.fill(p, INK.hull);
    pen.path(strake, 2, INK.stripe, 0.35 + 0.65 * body);
    pen.path(p, 1.35, INK.main, 1, 1, true);
  };
  const spar = (a: number, b: number, c: number, d: number, w = 1.6): void => pen.line(a, b, c, d, w, INK.main);
  let mast = [4, -42];
  if (kind === 'sloop') {
    spar(3, -4, 3.6, -41);
    spar(16, -6, 29, -11, 1.5);
    sail([2, -35, -9, -39, -22, -9, 2, -7], [-6, -38, 2, -35, 2, -8, -11, -9]);
    sail([5.4, -36, 28, -11, 5.4, -8.5], [5.4, -34, 14, -26, 9, -9, 5.4, -9]);
    pen.line(-15, -24, 2, -20, 0.6, INK.etch, 0.7);
    boat([-23, -8, -21, 3, -16, 6, 13, 6, 21, 1, 25, -7, 10, -4.5, -10, -4.8], [-21, -2.6, -8, -0.6, 10, -0.4, 21, -3.4]);
    pen.shape([4, -41, -7, -39.4, 4, -37], INK.magenta, INK.main, 0.6);
  } else if (kind === 'packet') {
    mast = [10, -47];
    for (const [m, top] of [[-10, -42], [10, -46]] as const) spar(m, -5, m, top);
    spar(20, -7, 36, -14, 1.5);
    sail([12, -39, 35, -13, 14, -11], [12, -36, 20, -29, 16, -11, 13, -11]);
    sail([-12, -32, -20, -35, -31, -11, -12, -9], [-16, -33, -12, -31, -12, -10, -20, -10]);
    for (const [m, k] of [[-10, 0.9], [10, 1]] as const) {
      const top = m < 0 ? -39 : -43;
      const parts = [SQUARE(m, top, 5.2 * k, 9), SQUARE(m, top + 10.5, 7.4 * k, 10), SQUARE(m, top + 22, 9 * k, 11)];
      for (const q of parts) sail(q, [q[2]! - 4, q[3]!, q[2]!, q[3]!, q[4]!, q[5]!, q[6]!, q[7]!, q[6]! - 5, q[7]! - 1]);
    }
    boat([-30, -10, -28, 3, -22, 7, 18, 7, 27, 1, 31, -9, 14, -5.5, -14, -5.8], [-28, -3.4, -12, -0.8, 14, -0.6, 27, -4]);
    for (let i = -20; i < 20; i += 6) pen.disc(i, -1.4, 0.9, INK.etch);
    pen.shape([10, -46.5, -1, -45, 10, -42.5], INK.magenta, INK.main, 0.6);
  } else {
    mast = [23, -36];
    spar(-24, -8, -24, -34);
    spar(23, -8, 23, -35);
    pen.path([-34, -9, -24, -33, 23, -34, 35, -9], 0.8, INK.main, 0.7);
    // Smoke, ruled in loose curls and blown astern.
    for (let k = 0; k < 6; k++) {
      const t = ((time * 0.22 + k / 6) % 1);
      const r = 3 + 8 * t;
      const a = body * (1 - t) * 0.85;
      pen.path(arcPoints(-3 - 38 * t, -36 - 12 * t + Math.sin(k * 2.4) * 2, r, -2.8 + k, 0.9 + k), 1.4, INK.main, a);
      pen.path(arcPoints(-3 - 38 * t, -35 - 12 * t + Math.sin(k * 2.4) * 2, r * 0.6, -2.4 + k, 0.6 + k), 1, INK.main, a * 0.8);
    }
    pen.shape([-6, -10, -5.2, -33, 2.2, -33, 3, -10], INK.towerDark, INK.main, 1.3);
    pen.fill([-5.3, -29, 2.3, -29, 2.5, -24, -5.5, -24], INK.stripe, 0.4 + 0.6 * body);
    pen.hatch([-0.5, -33, 2.2, -33, 3, -10, -0.5, -10], 0, 2, 0.7, INK.etch, 0.9);
    pen.shape([-21, -9, -21, -16, 14, -16, 14, -9], INK.wall, INK.main, 1.1);
    for (let i = -17; i < 13; i += 5) pen.disc(i, -12.4, 1.2, INK.lantern, 0.3 + 0.7 * body);
    boat([-35, -12, -32, 3, -27, 8, 25, 8, 32, 2, 35, -12, 24, -8.5, -24, -8.5], [-33, -4.5, -18, -2.4, 20, -2.4, 33, -5.5]);
    // The paddle box.
    pen.shape([...arcPoints(-1, 3, 12, Math.PI, TAU)], INK.wall, INK.main, 1.4);
    for (let i = 1; i < 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      pen.line(-1 + Math.cos(a) * 4, 3 + Math.sin(a) * 4, -1 + Math.cos(a) * 11, 3 + Math.sin(a) * 11, 0.9, INK.etch);
    }
    pen.arc(-1, 3, 4, 1.2, Math.PI, TAU, INK.etch);
  }
  // The masthead light: how bright it burns is how well the ship knows its course.
  const [mx, my] = mast as [number, number];
  pen.glow(mx, my, 12 + 16 * light, INK.lantern, 0.15 + 0.65 * light);
  pen.disc(mx, my, 1.7 + 1.5 * light, INK.lantern, 0.4 + 0.6 * light);
  // The sea closes round the hull.
  pen.at(x, y, 0, side, 1);
  const l = HULL_LENGTH[kind] * 0.5 * wide;
  for (const [a, b, v, wd] of [[-l * 1.05, l * 0.2, 13, 2], [-l * 0.3, l * 1.2, 14.5, 1.7], [-l * 0.8, l * 0.7, 17.5, 1.3]] as const) {
    pen.taper(a, v, b, v - 0.5, 0.5, wd, INK.main, 0.8);
  }
  pen.path([l * 0.9, 12, l * 1.12, 8.5, l * 1.32, 11.5], 1.3, INK.main, 0.8 * body);
  pen.home();
}
