// A tiny immediate-mode pen. Every stroke becomes an anti-aliased quad in one
// buffer, so the whole vector layer is a single draw call and both plates are
// handled by the fragment shader.
import { Buffer, BufferUsage, Geometry, Mesh, type Shader } from 'pixi.js';
import { discardMesh } from './discard';
import type { Ink } from './ink';

const WORDS = 9; // x, y, along, across, half length, radius, ring, day, night
const PAD = 1.8;
const ENDLESS = 1e6;

const fade = (c: number, a: number): number =>
  a >= 1 ? c : ((c & 0xffffff) | (Math.max(0, Math.round((c >>> 24) * a)) << 24)) >>> 0;

export class Pen {
  readonly mesh: Mesh<Geometry, Shader>;
  private f: Float32Array<ArrayBuffer>;
  private u: Uint32Array<ArrayBuffer>;
  private index: Uint32Array<ArrayBuffer>;
  private readonly vertices: Buffer;
  private readonly indices: Buffer;
  /** How much larger than usual towers, ships and crosses are drawn: see `stature` in fit.ts. */
  stature = 1;
  /** Line widths and radii are multiplied by this, inside a symbol placed by `stand`. */
  private thick = 1;
  private quads = 0;
  // Current transform: place symbols, then draw them in their own coordinates.
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private tx = 0;
  private ty = 0;
  private strength = 1;

  constructor(shader: Shader, private capacity = 2048) {
    this.f = new Float32Array(capacity * 4 * WORDS);
    this.u = new Uint32Array(this.f.buffer);
    this.index = indexFor(capacity);
    this.vertices = new Buffer({ data: this.f, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.indices = new Buffer({ data: this.index, usage: BufferUsage.INDEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const stride = WORDS * 4;
    const at = (format: 'float32x2' | 'float32x3' | 'unorm8x4', word: number) =>
      ({ buffer: this.vertices, format, stride, offset: word * 4 });
    const geometry = new Geometry({
      attributes: {
        aPosition: at('float32x2', 0), aLocal: at('float32x2', 2), aShape: at('float32x3', 4),
        aDay: at('unorm8x4', 7), aNight: at('unorm8x4', 8),
      },
      indexBuffer: this.indices,
    });
    this.mesh = new Mesh({ geometry, shader });
  }

  begin(): void {
    this.quads = 0;
    this.home();
    this.strength = 1;
  }

  end(): void {
    this.mesh.visible = this.quads > 0;
    if (this.quads === 0) return;
    this.vertices.setDataWithSize(this.f, this.quads * 4 * WORDS, true);
    const n = this.quads * 6;
    if (this.indices.data.length !== n) this.indices.data = this.index.subarray(0, n);
  }

  /** Move to a symbol's own space. */
  at(x: number, y: number, turn = 0, sx = 1, sy = sx): this {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    this.a = cos * sx;
    this.b = sin * sx;
    this.c = -sin * sy;
    this.d = cos * sy;
    this.tx = x;
    this.ty = y;
    this.thick = 1;
    return this;
  }
  /** Like `at`, for things that must stay large enough to see on a small chart. */
  stand(x: number, y: number, turn = 0, sx = 1, sy = sx): this {
    this.at(x, y, turn, sx * this.stature, sy * this.stature);
    this.thick = this.stature;
    return this;
  }
  home(): this {
    return this.at(0, 0);
  }
  /** Overall strength of everything drawn until changed. */
  alpha(v: number): this {
    this.strength = v;
    return this;
  }

  /** The shader is shared between pens, so it is not this one's to destroy. */
  destroy(): void {
    discardMesh(this.mesh);
  }

  private vertex(o: number, x: number, y: number, lx: number, ly: number, hl: number, r: number, ring: number, day: number, night: number): void {
    const f = this.f;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = lx;
    f[o + 3] = ly;
    f[o + 4] = hl;
    f[o + 5] = r;
    f[o + 6] = ring;
    this.u[o + 7] = day;
    this.u[o + 8] = night;
  }

  private quad(): number {
    if (this.quads === this.capacity) {
      this.capacity *= 2;
      const f = new Float32Array(this.capacity * 4 * WORDS);
      f.set(this.f);
      this.f = f;
      this.u = new Uint32Array(f.buffer);
      this.index = indexFor(this.capacity);
    }
    return this.quads++ * 4 * WORDS;
  }

  private capsule(ax: number, ay: number, bx: number, by: number, r: number, ring: number, ink: Ink, alpha: number): void {
    const x0 = this.a * ax + this.c * ay + this.tx;
    const y0 = this.b * ax + this.d * ay + this.ty;
    const x1 = this.a * bx + this.c * by + this.tx;
    const y1 = this.b * bx + this.d * by + this.ty;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ux = len > 1e-6 ? (x1 - x0) / len : 1;
    const uy = len > 1e-6 ? (y1 - y0) / len : 0;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const hl = len / 2;
    r *= this.thick;
    ring *= this.thick;
    const e = r + Math.max(0, ring) + PAD;
    const l = hl + e;
    const s = alpha * this.strength;
    const day = fade(ink.day, s);
    const night = fade(ink.night, s);
    let o = this.quad();
    for (const [i, j] of CORNERS) {
      const lx = i * l;
      const ly = j * e;
      this.vertex(o, mx + ux * lx - uy * ly, my + uy * lx + ux * ly, lx, ly, hl, r, ring, day, night);
      o += WORDS;
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, ink: Ink, alpha = 1): void {
    this.capsule(x0, y0, x1, y1, width / 2, 0, ink, alpha);
  }
  disc(x: number, y: number, r: number, ink: Ink, alpha = 1): void {
    this.capsule(x, y, x, y, r, 0, ink, alpha);
  }
  ring(x: number, y: number, r: number, width: number, ink: Ink, alpha = 1): void {
    if (width < 0.1) return;
    this.capsule(x, y, x, y, r, width / 2, ink, alpha);
  }
  /** Soft falloff to nothing at r. */
  glow(x: number, y: number, r: number, ink: Ink, alpha = 1): void {
    this.capsule(x, y, x, y, r, -1, ink, alpha);
  }

  /** Mitred stroke through flat x,y pairs, optionally fading from start to end. */
  path(p: readonly number[], width: number, ink: Ink, alpha = 1, alphaEnd = alpha, closed = false): void {
    const n = p.length / 2;
    if (n < 2) return;
    const hw = (width * this.thick) / 2;
    const e = hw + PAD;
    const X = (i: number): number => this.a * p[i * 2]! + this.c * p[i * 2 + 1]! + this.tx;
    const Y = (i: number): number => this.b * p[i * 2]! + this.d * p[i * 2 + 1]! + this.ty;
    const count = closed ? n + 1 : n;
    let plx = 0;
    let ply = 0;
    let prx = 0;
    let pry = 0;
    let pDay = 0;
    let pNight = 0;
    for (let k = 0; k < count; k++) {
      const i = k % n;
      const x = X(i);
      const y = Y(i);
      const hasPrev = closed || k > 0;
      const hasNext = closed || k < n - 1;
      let ax = 0;
      let ay = 0;
      let bx = 0;
      let by = 0;
      if (hasPrev) {
        const q = (i + n - 1) % n;
        ax = x - X(q);
        ay = y - Y(q);
        const l = Math.hypot(ax, ay) || 1;
        ax /= l;
        ay /= l;
      }
      if (hasNext) {
        const q = (i + 1) % n;
        bx = X(q) - x;
        by = Y(q) - y;
        const l = Math.hypot(bx, by) || 1;
        bx /= l;
        by /= l;
      }
      let tx = ax + bx;
      let ty = ay + by;
      const l = Math.hypot(tx, ty);
      if (l < 1e-6) {
        tx = hasNext ? bx : ax;
        ty = hasNext ? by : ay;
      } else {
        tx /= l;
        ty /= l;
      }
      const mitre = hasPrev && hasNext ? Math.min(2.5, 1 / Math.max(0.2, tx * bx + ty * by)) : 1;
      const nx = -ty * e * mitre;
      const ny = tx * e * mitre;
      const s = this.strength * (alpha + (alphaEnd - alpha) * (count > 1 ? k / (count - 1) : 0));
      const day = fade(ink.day, s);
      const night = fade(ink.night, s);
      if (k > 0) {
        const o = this.quad();
        this.vertex(o, plx, ply, 0, e, ENDLESS, hw, 0, pDay, pNight);
        this.vertex(o + WORDS, x + nx, y + ny, 0, e, ENDLESS, hw, 0, day, night);
        this.vertex(o + 2 * WORDS, x - nx, y - ny, 0, -e, ENDLESS, hw, 0, day, night);
        this.vertex(o + 3 * WORDS, prx, pry, 0, -e, ENDLESS, hw, 0, pDay, pNight);
      }
      plx = x + nx;
      ply = y + ny;
      prx = x - nx;
      pry = y - ny;
      pDay = day;
      pNight = night;
    }
  }

  /** Dashes laid along a path by distance. */
  dash(p: readonly number[], width: number, ink: Ink, on: number, gap: number, alpha = 1, shift = 0): void {
    const period = on + gap;
    let s = ((shift % period) + period) % period;
    let run: number[] = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i]!;
      const ay = p[i + 1]!;
      const dx = p[i + 2]! - ax;
      const dy = p[i + 3]! - ay;
      const len = Math.hypot(dx, dy);
      let at = 0;
      while (at < len) {
        const inDash = s < on;
        const step = Math.min(len - at, (inDash ? on : period) - s);
        if (inDash) {
          if (run.length === 0) run.push(ax + (dx * at) / len, ay + (dy * at) / len);
          run.push(ax + (dx * (at + step)) / len, ay + (dy * (at + step)) / len);
        }
        at += step;
        s += step;
        if (inDash && s >= on - 1e-6) {
          s = on; // Snap: a remainder too small to advance by would loop for ever.
          this.path(run, width, ink, alpha);
          run = [];
        }
        if (s >= period - 1e-6) s = 0;
      }
    }
    if (run.length >= 4) this.path(run, width, ink, alpha);
  }

  arc(x: number, y: number, r: number, width: number, from: number, to: number, ink: Ink, alpha = 1): void {
    this.path(arcPoints(x, y, r, from, to), width, ink, alpha);
  }

  /** Solid shape seen whole from its first point. */
  fill(p: readonly number[], ink: Ink, alpha = 1): void {
    const s = alpha * this.strength;
    const day = fade(ink.day, s);
    const night = fade(ink.night, s);
    const n = p.length / 2;
    const put = (o: number, i: number): void => {
      const px = p[i * 2]!;
      const py = p[i * 2 + 1]!;
      this.vertex(o, this.a * px + this.c * py + this.tx, this.b * px + this.d * py + this.ty, 0, 0, ENDLESS, ENDLESS, 0, day, night);
    };
    for (let i = 1; i < n - 1; i += 2) {
      const o = this.quad();
      put(o, 0);
      put(o + WORDS, i);
      put(o + 2 * WORDS, i + 1);
      put(o + 3 * WORDS, i + 2 < n ? i + 2 : i + 1);
    }
  }

  /** One stroke of the knife: pointed where it goes in, fullest a third of the way along. */
  gouge(x0: number, y0: number, x1: number, y1: number, width: number, ink: Ink, alpha = 1): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * width * 0.5;
    const ny = (dx / l) * width * 0.5;
    const at = (t: number, w: number): [number, number] => [x0 + dx * t + nx * w, y0 + dy * t + ny * w];
    this.fill([x0, y0, ...at(0.3, 1), ...at(0.68, 0.72), x1, y1, ...at(0.68, -0.72), ...at(0.3, -1)], ink, alpha);
  }

  /** A stroke whose width changes along the way. */
  brush(p: readonly number[], from: number, to: number, ink: Ink, alpha = 1): void {
    const n = p.length / 2;
    let lx = 0;
    let ly = 0;
    let rx = 0;
    let ry = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(n - 1, i + 1) * 2;
      const dx = p[b]! - p[a]!;
      const dy = p[b + 1]! - p[a + 1]!;
      const k = (from + ((to - from) * i) / Math.max(1, n - 1)) / 2 / (Math.hypot(dx, dy) || 1);
      const x = p[i * 2]!;
      const y = p[i * 2 + 1]!;
      if (i > 0) this.fill([lx, ly, x - dy * k, y + dx * k, x + dy * k, y - dx * k, rx, ry], ink, alpha);
      lx = x - dy * k;
      ly = y + dx * k;
      rx = x + dy * k;
      ry = y - dx * k;
    }
  }

  /** Rays cut outward round a point; `cut` says how long each one is, 0..1. */
  burst(x: number, y: number, from: number, to: number, count: number, width: number, ink: Ink, cut: (i: number) => number, alpha = 1, turn = 0): void {
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const r = from + (to - from) * cut(i);
      this.gouge(x + c * r, y + s * r, x + c * from, y + s * from, width, ink, alpha);
    }
  }

  /** Filled and outlined. */
  shape(p: readonly number[], body: Ink, edge: Ink, width: number, alpha = 1): void {
    this.fill(p, body, alpha);
    this.path(p, width, edge, alpha, alpha, true);
  }
}

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

function indexFor(quads: number): Uint32Array<ArrayBuffer> {
  const out = new Uint32Array(quads * 6);
  for (let q = 0, i = 0, v = 0; q < quads; q++, v += 4) {
    out[i++] = v;
    out[i++] = v + 1;
    out[i++] = v + 2;
    out[i++] = v;
    out[i++] = v + 2;
    out[i++] = v + 3;
  }
  return out;
}

export function arcPoints(x: number, y: number, r: number, from: number, to: number): number[] {
  const n = Math.max(2, Math.ceil((Math.abs(to - from) * Math.sqrt(r)) / 0.9));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    out.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return out;
}
