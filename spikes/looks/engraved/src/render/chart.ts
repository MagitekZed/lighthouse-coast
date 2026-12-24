// The parts of the chart that never move: neat line, graticule, hachures, rocks,
// compass rose, and all the lettering.
import { TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { hash, rng } from '../game/rng';
import type { MapLabel, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK } from './palette';
import { arcPoints, type Pen } from './Pen';
import { drawScenery } from './scenery';

export const FONT = '"Palatino Linotype", Palatino, "Book Antiqua", "Iowan Old Style", Georgia, serif';

const laneDistance = (w: World, x: number, y: number): number => {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
};

const labelBox = (l: MapLabel): { hw: number; hh: number } => {
  const size = labelSize(l);
  return { hw: l.text.length * size * (l.kind === 'land' ? 0.5 : 0.28) + 16, hh: size * 0.7 + 8 };
};
export const labelSize = (l: MapLabel): number => (l.size ?? (l.kind === 'water' ? 27 : 19)) * (l.kind === 'water' ? 1 : 0.96);

const clearOfLabels = (w: World, x: number, y: number, pad: number): boolean =>
  w.map.labels.every((l) => {
    const { hw, hh } = labelBox(l);
    return Math.abs(x - l.x) > hw + pad || Math.abs(y - l.y) > hh + pad;
  });

export function drawFurniture(pen: Pen, w: World, f: Field): void {
  pen.begin();
  const rose = roseSpot(w, f);
  // Rhumb lines, run out from the rose over sea and land alike.
  if (rose) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU - 0.06;
      pen.line(rose.x + Math.cos(a) * (ROSE + 8), rose.y + Math.sin(a) * (ROSE + 8), rose.x + Math.cos(a) * 2200, rose.y + Math.sin(a) * 2200, i % 4 === 0 ? 0.9 : 0.6, INK.faint, i % 4 === 0 ? 1.6 : 1);
    }
  }
  drawScenery(pen, w, f, (x, y, pad) => clearOfLabels(w, x, y, pad));
  hachures(pen, w, f);
  for (const r of w.reefs) reef(pen, r.x, r.y, r.r);
  if (rose) {
    compass(pen, rose);
    const monster = beastSpot(w, f, rose);
    if (monster) serpent(pen, monster);
  }
  frame(pen);
  pen.end();
}

/** The neat line: a heavy rule, the graduated scale, and a moulding of short strokes. */
function frame(pen: Pen): void {
  const rect = (i: number, width: number, tone = INK.main): void => {
    pen.path([i, i, WORLD_W - i, i, WORLD_W - i, WORLD_H - i, i, WORLD_H - i], width, tone, 1, 1, true);
  };
  const band = (i: number, width: number): void => {
    pen.path([i, i, WORLD_W - i, i, WORLD_W - i, WORLD_H - i, i, WORLD_H - i], width, INK.paper, 1, 1, true);
  };
  band(9, 19);
  rect(1.5, 2.6, INK.quiet);
  rect(6, 0.8, INK.quiet);
  rect(12, 0.8, INK.quiet);
  rect(17, 2.2, INK.quiet);
  for (let i = 0; i < 64; i++) {
    const a = 12 + (i * (WORLD_W - 24)) / 64;
    const b = 12 + ((i + 1) * (WORLD_W - 24)) / 64;
    for (const y of [9, WORLD_H - 9]) if (i % 2 === 0) pen.path([a, y, b, y], 5, INK.quiet);
    for (let k = 0; k < 5; k++) {
      const x = a + ((b - a) * k) / 5;
      for (const y of [14.4, WORLD_H - 14.4]) pen.line(x, y - 1.6, x, y + 1.6, 0.6, INK.quiet);
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = 12 + (i * (WORLD_H - 24)) / 40;
    const b = 12 + ((i + 1) * (WORLD_H - 24)) / 40;
    for (const x of [9, WORLD_W - 9]) if (i % 2 === 0) pen.path([x, a, x, b], 5, INK.quiet);
    for (let k = 0; k < 5; k++) {
      const y = a + ((b - a) * k) / 5;
      for (const x of [14.4, WORLD_W - 14.4]) pen.line(x - 1.6, y, x + 1.6, y, 0.6, INK.quiet);
    }
  }
}

/** Strokes running downhill, heavy on the side away from the light: ground you cannot see over. */
function hachures(pen: Pen, w: World, f: Field): void {
  const r = rng(7);
  for (const poly of w.ridges) {
    let carry = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j]!;
      const b = poly[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (; carry < len; carry += 3.1 + r() * 0.9) {
        let x = a.x + ((b.x - a.x) * carry) / len;
        let y = a.y + ((b.y - a.y) * carry) / len;
        // March uphill in tiers until the crest.
        for (let tier = 0; tier < 6; tier++) {
          const g = gradient(f.ridge, x, y, 5);
          const lee = g.x * 0.6 + g.y * 0.8;
          const gap = tier === 0 ? 0.8 : 2.4 + r() * 2;
          const l = (tier === 0 ? 14 : 10) + r() * 7;
          const x0 = x - g.x * gap;
          const y0 = y - g.y * gap;
          const x1 = x0 - g.x * l;
          const y1 = y0 - g.y * l;
          const d0 = sample(f.ridge, x0, y0);
          if (sample(f.ridge, x1, y1) > d0 - l * 0.7) break;
          if (tier === 0 || r() > 0.12 * tier) {
            const heavy = (1.35 + 1.75 * Math.max(0, lee) - 0.45 * Math.max(0, -lee)) * (1 - tier * 0.09);
            pen.taper(x1, y1, x0, y0, heavy, 0.35, INK.hachure);
          }
          x = x1;
          y = y1;
        }
      }
      carry -= len;
    }
  }
}

function reef(pen: Pen, x: number, y: number, r: number): void {
  // The dotted danger line, exactly where hulls touch.
  const n = Math.max(10, Math.round((TAU * r) / 7));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pen.disc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.6, INK.main);
  }
  const rand = rng(hash(`${x},${y}`));
  const rocks = Math.max(3, Math.round(r / 6));
  const spots = Array.from({ length: rocks }, (_, i) => {
    const a = (i / Math.max(1, rocks - 1)) * TAU + rand() * 0.9;
    const d = i === 0 ? 0 : r * (0.42 + rand() * 0.2);
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.85 + 3, s: (i === 0 ? 8.4 : 4.4 + rand() * 2.4) * Math.min(1.2, r / 20) };
  }).sort((p, q) => p.y - q.y);
  // Crags in elevation, wet on the lee side, each with its collar of surf.
  for (const { x: px, y: py, s } of spots) {
    const k = rand() * 0.3;
    const crag = [px - s, py, px - s * 0.72, py - s * (0.75 + k), px - s * 0.36, py - s * 0.7, px - s * 0.02, py - s * (1.5 + k), px + s * 0.34, py - s * 0.92, px + s * 0.66, py - s * (0.98 - k), px + s, py];
    pen.fill([px, py, ...crag], INK.stone);
    pen.hatch([px, py, px - s * 0.02, py - s * (1.5 + k), px + s * 0.34, py - s * 0.92, px + s * 0.66, py - s * (0.98 - k), px + s, py], 1.1, 1.8, 0.85, INK.etch, 0.9);
    pen.path(crag, 1.3, INK.main);
    pen.taper(px - s * 1.6, py + 1.4, px + s * 1.5, py + 1.2, 1.7, 0.3, INK.main);
    pen.taper(px + s * 1.2, py + 3.9, px - s * 0.8, py + 3.7, 1.2, 0.2, INK.main);
  }
}

/** Open water big enough for a decoration, well away from anything that matters. */
function beastSpot(w: World, f: Field, rose: Vec2): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 120; y <= WORLD_H - 120; y += 20) {
    for (let x = 130; x <= WORLD_W - 130; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      if (room < 58 || !clearOfLabels(w, x, y, 46) || Math.hypot(x - rose.x, y - rose.y) < 300) continue;
      if (room > score) {
        score = room;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Here be. Printed in the same quiet ink as the rose: company, not information. */
function serpent(pen: Pen, at: Vec2): void {
  pen.at(at.x, at.y, 0, at.x > WORLD_W / 2 ? -1 : 1, 1);
  const tone = INK.rose;
  for (const [cx, r, wd] of [[-34, 11, 5], [-6, 14, 7], [24, 13, 8]] as const) {
    pen.path(arcPoints(cx, 8, r, Math.PI, TAU), 1.3, tone);
    pen.path(arcPoints(cx, 8, r - wd, Math.PI, TAU), 1.1, tone);
    for (let i = 1; i < 11; i++) {
      const a = Math.PI + (i / 11) * Math.PI;
      pen.taper(cx + Math.cos(a) * r, 8 + Math.sin(a) * r, cx + Math.cos(a + 0.12) * (r - wd * 0.62), 8 + Math.sin(a + 0.12) * (r - wd * 0.62), 1.3, 0.3, tone);
      if (i % 2 === 0) pen.taper(cx + Math.cos(a) * r, 8 + Math.sin(a) * r, cx + Math.cos(a - 0.1) * (r + 4.5), 8 + Math.sin(a - 0.1) * (r + 4.5), 1.6, 0.3, tone);
    }
  }
  // Neck, head and a very fine tongue; tail fluke at the other end.
  pen.path([44, 8, 43, -8, 47, -22, 57, -27, 68, -24, 74, -19, 66, -18, 58, -16, 55, -8, 56, 8], 1.3, tone);
  pen.path([74, -19, 82, -21, 80, -18, 84, -16], 1, tone);
  pen.disc(60, -22.4, 1.4, tone);
  for (let v = -14; v < 8; v += 3) pen.taper(44, v, 51, v + 1.6, 1.3, 0.3, tone);
  for (const [a, b] of [[50, -26], [46, -19], [43.4, -11]] as const) pen.taper(a, b, a - 7, b - 4, 1.8, 0.3, tone);
  pen.path([-50, 8, -54, -4, -64, -13, -58, -4, -66, -1, -57, 8], 1.3, tone);
  for (const [a, b, v] of [[-72, -44, 11], [-24, 8, 12], [10, 44, 11.4], [50, 78, 11], [-50, 0, 16], [16, 62, 16.5], [-20, 24, 20.5]] as const) pen.taper(a, v, b, v, 1.4, 0.3, tone);
  pen.home();
}

const ROSE = 68;
function roseSpot(w: World, f: Field): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      if (room < ROSE + 22 || !clearOfLabels(w, x, y, ROSE + 6)) continue;
      const s = Math.min(room, 150) - Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) * 0.02;
      if (s > score) {
        score = s;
        best = { x, y };
      }
    }
  }
  return best;
}

function compass(pen: Pen, at: Vec2): void {
  const turn = -0.06;
  const tone = INK.rose;
  pen.at(at.x, at.y, turn);
  pen.disc(0, 0, ROSE + 5, INK.casing, 0.75);
  pen.ring(0, 0, ROSE, 1.8, tone);
  pen.ring(0, 0, ROSE - 3, 0.7, tone);
  pen.ring(0, 0, ROSE - 11, 0.9, tone);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const l = i % 2 === 0 ? 8 : 5;
    pen.line(Math.cos(a) * (ROSE - 3), Math.sin(a) * (ROSE - 3), Math.cos(a) * (ROSE - 3 - l), Math.sin(a) * (ROSE - 3 - l), 0.75, tone);
  }
  pen.ring(0, 0, 25, 0.8, tone);
  // Sixteen points, each split into a lit half and a ruled one.
  for (const [n, from, l, k] of [[8, 0.5, 38, 4.4], [4, 0.5, 50, 6.6], [4, 0, 63, 8.4]] as const) {
    for (let i = 0; i < n; i++) {
      pen.at(at.x, at.y, ((i + from) / n) * TAU + turn);
      pen.fill([0, 0, k * 1.1, -k, l, 0, k * 1.1, k], INK.casing);
      pen.fill([0, 0, k * 1.1, -k, l, 0], n === 4 && from === 0 ? INK.roseFill : tone, n === 8 ? 0.55 : 1);
      if (n !== 8) for (let t = 0.16; t < 0.95; t += 0.09) pen.line(l * t, 0.3, l * t * 0.94, Math.max(0.5, k * (1 - (t - 0.1)) * 0.86), 0.6, tone, 0.9);
      pen.path([0, 0, k * 1.1, -k, l, 0, k * 1.1, k], 0.95, tone, 1, 1, true);
    }
  }
  pen.at(at.x, at.y, turn);
  pen.disc(0, 0, 4.4, INK.casing);
  pen.ring(0, 0, 4.4, 1.2, tone);
  // North wears a fleur-de-lis.
  const y = -ROSE - 3;
  pen.fill([0, y - 20, 3.6, y - 9, 0, y - 1, -3.6, y - 9], INK.roseFill);
  for (const s of [-1, 1]) {
    pen.path([s * 1.4, y - 3, s * 4.6, y - 9, s * 8.6, y - 11, s * 9.8, y - 7.6, s * 7.4, y - 6.4], 1.7, INK.roseFill);
  }
  pen.line(-5.4, y - 3.6, 5.4, y - 3.6, 1.6, INK.roseFill);
  pen.home();
}

/** Lettering coverage: red is ink, green is the clearing cut in the contours around it. */
export function drawLettering(canvas: HTMLCanvasElement, w: World, f: Field, view: { s: number; x: number; y: number }, dpr: number): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = view.s * dpr;
  ctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const write = (text: string, x: number, y: number, strength: number): void => {
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = 9;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = `rgba(255,0,0,${strength})`;
    ctx.fillText(text, x, y);
  };

  const rose = roseSpot(w, f);
  const r = rng(hash(w.map.id));
  for (let y = 62; y < WORLD_H - 30; y += 128) {
    for (let x = 60; x < WORLD_W - 30; x += 172) {
      const px = x + (r() - 0.5) * 62;
      const py = y + (r() - 0.5) * 44;
      const jitter = r();
      const land = sample(f.land, px, py);
      const reefD = sample(f.reef, px, py);
      if (land < 26 || reefD < 20 || laneDistance(w, px, py) < 34 || !clearOfLabels(w, px, py, 6)) continue;
      if (rose && Math.hypot(px - rose.x, py - rose.y) < ROSE + 34) continue;
      const depth = Math.min(land, reefD * 1.6 + 8) * 0.085 + jitter * 3.2;
      const whole = Math.max(1, Math.floor(depth));
      ctx.font = `italic 400 13.5px ${FONT}`;
      write(String(whole), px, py, 0.5);
      if (whole < 8) {
        const tenth = Math.floor((depth % 1) * 10);
        ctx.font = `italic 400 9px ${FONT}`;
        if (tenth > 0) write(String(tenth), px + 6.4, py + 4, 0.5);
      }
    }
  }

  for (const poly of w.ridges) {
    // Spot height on the crest.
    let top = { x: 0, y: 0, d: 0 };
    for (const p of poly) {
      let { x, y } = p;
      for (let i = 0; i < 24; i++) {
        const g = gradient(f.ridge, x, y, 6);
        x -= g.x * 5;
        y -= g.y * 5;
        const d = sample(f.ridge, x, y);
        if (d < top.d && x > 40 && y > 40 && x < WORLD_W - 40 && y < WORLD_H - 40) top = { x, y, d };
      }
    }
    if (top.d > -16 || !clearOfLabels(w, top.x + 10, top.y, 6)) continue;
    ctx.fillStyle = 'rgba(255,0,0,0.85)';
    ctx.beginPath();
    ctx.arc(top.x, top.y, 1.8, 0, TAU);
    ctx.fill();
    ctx.font = `400 11.5px ${FONT}`;
    write(String(Math.round(90 - top.d * 2.6)), top.x + 13, top.y + 1, 0.85);
  }

  for (const l of w.map.labels) {
    const size = labelSize(l);
    const water = l.kind === 'water';
    ctx.save();
    ctx.font = water ? `italic 400 ${size}px ${FONT}` : `700 ${size}px ${FONT}`;
    ctx.letterSpacing = `${water ? size * 0.06 : size * 0.3}px`;
    const text = water ? l.text : l.text.toUpperCase();
    // Never lettered through the neat line.
    const half = ctx.measureText(text).width / 2 + 30;
    ctx.translate(Math.max(half, Math.min(WORLD_W - half, l.x)), l.y);
    if (l.angle) ctx.rotate(l.angle);
    write(text, 0, 0, water ? 0.9 : 1);
    ctx.restore();
  }
}
