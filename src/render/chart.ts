// The parts of the chart that never move: neat line, graticule, hachures, rocks,
// compass rose, and all the lettering.
import { TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { hash, rng } from '../game/rng';
import type { MapLabel, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK } from './palette';
import type { Pen } from './Pen';

export const FONT = '"Alegreya Sans", "Gill Sans", "Segoe UI", sans-serif';

const laneDistance = (w: World, x: number, y: number): number => {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
};

const labelBox = (l: MapLabel): { hw: number; hh: number } => {
  const size = labelSize(l);
  return { hw: l.text.length * size * (l.kind === 'land' ? 0.36 : 0.25) + 14, hh: size * 0.7 + 8 };
};
export const labelSize = (l: MapLabel): number => l.size ?? (l.kind === 'water' ? 27 : 19);

const clearOfLabels = (w: World, x: number, y: number, pad: number): boolean =>
  w.map.labels.every((l) => {
    const { hw, hh } = labelBox(l);
    return Math.abs(x - l.x) > hw + pad || Math.abs(y - l.y) > hh + pad;
  });

export function drawFurniture(pen: Pen, w: World, f: Field): void {
  pen.begin();

  for (let x = 200; x < WORLD_W; x += 200) pen.line(x, 0, x, WORLD_H, 0.9, INK.faint);
  for (let y = 200; y < WORLD_H; y += 200) pen.line(0, y, WORLD_W, y, 0.9, INK.faint);

  hachures(pen, w, f);
  for (const r of w.reefs) reef(pen, r.x, r.y, r.r);
  const rose = roseSpot(w, f);
  if (rose) compass(pen, rose);

  // Neat line, with the graduated scale real charts carry in their border.
  const rect = (i: number, width: number): void => {
    pen.path([i, i, WORLD_W - i, i, WORLD_W - i, WORLD_H - i, i, WORLD_H - i], width, INK.quiet, 1, 1, true);
  };
  rect(2, 1.1);
  rect(9.5, 1.1);
  rect(13.5, 2.6);
  for (let i = 0; i < 32; i += 2) {
    const a = 9.5 + (i * (WORLD_W - 19)) / 32;
    const b = 9.5 + ((i + 1) * (WORLD_W - 19)) / 32;
    pen.path([a, 5.75, b, 5.75], 4, INK.quiet);
    pen.path([a, WORLD_H - 5.75, b, WORLD_H - 5.75], 4, INK.quiet);
  }
  for (let i = 0; i < 20; i += 2) {
    const a = 9.5 + (i * (WORLD_H - 19)) / 20;
    const b = 9.5 + ((i + 1) * (WORLD_H - 19)) / 20;
    pen.path([5.75, a, 5.75, b], 4, INK.quiet);
    pen.path([WORLD_W - 5.75, a, WORLD_W - 5.75, b], 4, INK.quiet);
  }
  pen.end();
}

/** Short strokes running downhill: chart shorthand for ground you cannot see over. */
function hachures(pen: Pen, w: World, f: Field): void {
  const r = rng(7);
  for (const poly of w.ridges) {
    let carry = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j]!;
      const b = poly[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (; carry < len; carry += 4.6 + r() * 1.6) {
        let x = a.x + ((b.x - a.x) * carry) / len;
        let y = a.y + ((b.y - a.y) * carry) / len;
        // March uphill in tiers until the crest.
        for (let tier = 0; tier < 4; tier++) {
          const g = gradient(f.ridge, x, y, 5);
          const gap = tier === 0 ? 1.5 : 4 + r() * 3;
          const l = (tier === 0 ? 13 : 9) + r() * 6;
          const x0 = x - g.x * gap;
          const y0 = y - g.y * gap;
          const x1 = x0 - g.x * l;
          const y1 = y0 - g.y * l;
          const d0 = sample(f.ridge, x0, y0);
          if (sample(f.ridge, x1, y1) > d0 - l * 0.72) break;
          if (tier === 0 || r() > 0.25 * tier) pen.path([x1, y1, x0, y0], 1.5 - tier * 0.2, INK.hachure, 0.95, 0.35);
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
  const n = Math.max(10, Math.round((TAU * r) / 7.5));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pen.disc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.25, INK.main);
  }
  const rand = rng(hash(`${x},${y}`));
  const rocks = Math.max(2, Math.round(r / 9));
  for (let i = 0; i < rocks; i++) {
    const a = (i / rocks) * TAU + rand() * 1.2;
    const d = r * (i === 0 ? 0.08 : 0.38 + rand() * 0.24);
    const s = 3.4 + rand() * 1.8;
    pen.at(x + Math.cos(a) * d, y + Math.sin(a) * d, rand() * 0.5);
    if (i % 2 === 0) {
      pen.shape([-s * 1.2, s * 0.8, -s * 0.8, -s * 0.5, s * 0.1, -s, s, -s * 0.2, s * 1.3, s * 0.8], INK.stone, INK.main, 1.1);
      pen.line(s * 0.1, -s, s * 0.3, s * 0.6, 0.9, INK.main, 0.6);
    } else {
      pen.line(-s, 0, s, 0, 1.2, INK.main);
      pen.line(0, -s, 0, s, 1.2, INK.main);
    }
  }
  pen.home();
}

const ROSE = 62;
function roseSpot(w: World, f: Field): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      if (room < ROSE + 32 || !clearOfLabels(w, x, y, ROSE + 6)) continue;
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
  pen.alpha(0.4).at(at.x, at.y, -0.06);
  pen.ring(0, 0, ROSE, 1, INK.magenta);
  pen.ring(0, 0, ROSE - 9, 0.8, INK.magenta);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const l = i % 18 === 0 ? 9 : i % 9 === 0 ? 7 : i % 2 === 0 ? 5 : 3;
    pen.line(Math.cos(a) * ROSE, Math.sin(a) * ROSE, Math.cos(a) * (ROSE - l), Math.sin(a) * (ROSE - l), 0.8, INK.magenta);
  }
  for (let i = 0; i < 8; i++) {
    const main = i % 2 === 0;
    const l = main ? 44 : 25;
    const k = main ? 5 : 3.6;
    pen.at(at.x, at.y, (i / 8) * TAU - Math.PI / 2 - 0.06);
    pen.fill([0, 0, k, -k, l, 0], INK.magenta);
    pen.path([0, 0, l, 0, k, k], 0.8, INK.magenta, 1, 1, true);
  }
  pen.at(at.x, at.y, -0.06);
  pen.path([-3.4, -ROSE - 5, 0, -ROSE - 15, 3.4, -ROSE - 5], 1.2, INK.magenta, 1, 1, true);
  pen.alpha(1).home();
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
    ctx.lineWidth = 7;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = `rgba(255,0,0,${strength})`;
    ctx.fillText(text, x, y);
  };

  const rose = roseSpot(w, f);
  const r = rng(hash(w.map.id));
  for (let y = 62; y < WORLD_H - 30; y += 78) {
    for (let x = 60; x < WORLD_W - 30; x += 104) {
      const px = x + (r() - 0.5) * 62;
      const py = y + (r() - 0.5) * 44;
      const jitter = r();
      const land = sample(f.land, px, py);
      const reefD = sample(f.reef, px, py);
      if (land < 26 || reefD < 20 || laneDistance(w, px, py) < 24 || !clearOfLabels(w, px, py, 6)) continue;
      if (rose && Math.hypot(px - rose.x, py - rose.y) < ROSE + 20) continue;
      const depth = Math.min(land, reefD * 1.6 + 8) * 0.085 + jitter * 3.2;
      const whole = Math.max(1, Math.floor(depth));
      ctx.font = `italic 400 12.5px ${FONT}`;
      write(String(whole), px, py, 0.6);
      if (whole < 8) {
        const tenth = Math.floor((depth % 1) * 10);
        ctx.font = `italic 400 8.5px ${FONT}`;
        if (tenth > 0) write(String(tenth), px + 6.4, py + 4, 0.6);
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
    ctx.translate(l.x, l.y);
    if (l.angle) ctx.rotate(l.angle);
    ctx.font = water ? `italic 400 ${size}px ${FONT}` : `500 ${size}px ${FONT}`;
    ctx.letterSpacing = `${water ? size * 0.045 : size * 0.2}px`;
    write(water ? l.text : l.text.toUpperCase(), 0, 0, water ? 0.82 : 1);
    ctx.restore();
  }
}
