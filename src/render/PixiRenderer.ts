// Owns the canvas, the clock of the picture, and everything about it that does not depend
// on the print: what is drawn, where, in what order and when. How each thing looks comes
// from the print in use, which can be changed between any two frames.
import {
  BufferImageSource, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader, UniformGroup, WebGLRenderer,
} from 'pixi.js';
import type { IRenderer, Panel, ScreenPoint, View } from '../app/view';
import { feeders, trackCells } from '../game/build';
import { seaOf, type Night } from '../game/night';
import { canFeed, type Phase, type Session } from '../game/session';
import { earshotOf } from '../game/signals';
import { CELL, DAWN_TIME, DUSK_TIME, PERIOD, SHELF, WORLD_H } from '../game/tuning';
import type { Building, Cell, SimEvent, Vec2 } from '../game/types';
import { spinOf } from '../game/light';
import { cellCentre, cellIndex, type World } from '../game/world';
import type { Theme } from '../themes/theme';
import { bakeField, bakeNoise, FIELD_H, FIELD_W, NOISE, packField, type Field } from './field';
import { stature } from './fit';
import { GHOST_FRAG, QUAD_VERT } from './glsl';
import { waysOut } from './landing';
import { callAt } from './lay';
import { Notes } from './Notes';
import type { Pen } from './Pen';
import { buildSpots, lanePlans, laneSlice, planInHand, ReachCache, rehearsal, type Plan } from './plan';
import type { Bench, Fit, Moment, Page, Print, Route, Tower } from './print';
import { density, Quality } from './quality';
import { afloat, courseLine, driftLine, Effects, handPose, Wakes } from './sailing';
import { ShareCache, type ShareNote } from './shares';
import { freshTrack, trackMap } from './track';

const CLEAR = [0, 0, 0, 0] as const;
/** Plain changes of plate (a retry, a new coast) ease over this long. */
const FLIP_TIME = 0.5;
/** Dusk and dawn for those who asked for less motion. */
const FADE_TIME = 0.9;
/** The shallows come forward over this long once a buoy is in hand. */
const MOOR_TIME = 0.2;
/** What stands in the first row or the last may reach over the frame. */
const inner = (y: number): boolean => y > CELL && y < WORLD_H - CELL;
/** What stands up from the chart is drawn over its edge where it is near one. */
const over = ({ marks, pen, top }: Print, ...ys: number[]): Pen => (marks.upright && !ys.every(inner) ? top : pen);

const target = (antialias = false): RenderTexture =>
  RenderTexture.create({ width: 8, height: 8, dynamic: true, antialias, scaleMode: 'linear' });

/** How a bell is by day, and until light strikes it. */
const ASLEEP = { awake: 0 } as const;

/** What goes on the chart in one print, and is thrown away with it. */
interface Setting { readonly print: Print; readonly notes: Notes; readonly effects: Effects }

export class PixiRenderer implements IRenderer {
  private readonly renderer = new WebGLRenderer<HTMLCanvasElement>();
  private mount!: HTMLElement;
  private setting: Setting | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  readonly quality = new Quality();
  private grade = 0;
  /** When the last frame was drawn, in ms. */
  private last = 0;
  private titled = false;
  private fit: Fit = { s: 1, x: 0, y: 0 };
  private panels: readonly Panel[] = [];
  /** The same, on the chart. */
  private covered: readonly Panel[] = [];

  private world: World | null = null;
  private field!: Field;
  private readonly fieldSource = new BufferImageSource({
    resource: new Uint16Array(FIELD_W * FIELD_H * 4), width: FIELD_W, height: FIELD_H, format: 'rgba16float',
    scaleMode: 'linear', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
  });
  private readonly frame = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uView: { value: new Float32Array(4), type: 'vec4<f32>' },
    uSun: { value: new Float32Array(3), type: 'vec3<f32>' },
    uLight: { value: 1, type: 'f32' },
    uTide: { value: new Float32Array([1, 0, 0, 0]), type: 'vec4<f32>' },
    uAir: { value: new Float32Array(2), type: 'vec2<f32>' },
    uKeep: { value: 0, type: 'f32' },
    uFine: { value: 1, type: 'f32' },
    uMoor: { value: 0, type: 'f32' },
    uShelf: { value: SHELF, type: 'f32' },
  });
  private readonly mask = target(true);
  private ghosts: [RenderTexture, RenderTexture] = [target(), target()];
  private readonly ghostScene = new Container();
  // Pixi keeps buffers for ever for whatever is rendered as a root, so the roots outlive the prints.
  private readonly blank = new Container();
  private readonly lightRoot = new Container();
  private readonly pageRoot = new Container();
  private ghostShader!: Shader;
  private bench!: Bench;

  private readonly wakes = new Wakes();
  private readonly reach = new ReachCache();
  private readonly shares = new ShareCache();
  private readonly stamps = new Map<Vec2, number>();
  private time = 0;
  private drift = 0;
  private fog = 0;
  private flat = 1;
  private phase: Phase | null = null;
  /** This dusk fell on a chart that was already dark, so there is no day plate to sweep away. */
  private dark = false;
  private night: Night | null = null;

  async init(mount: HTMLElement): Promise<void> {
    this.mount = mount;
    await this.renderer.init({
      preferWebGLVersion: 2, width: 8, height: 8, antialias: true, autoDensity: true, powerPreference: 'high-performance',
    });
    const canvas = this.renderer.canvas;
    canvas.style.cssText = 'position:absolute;inset:0;display:block;touch-action:none';
    mount.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', () => window.dispatchEvent(new CustomEvent('chart-lost')));
    // Pixi sends geometry and textures again by itself, but not what was drawn from a 2D canvas.
    canvas.addEventListener('webglcontextrestored', () => {
      this.setting?.print.reprint();
      this.setting?.notes.clear();
    });

    const noise = new BufferImageSource({
      resource: bakeNoise(), width: NOISE, height: NOISE, format: 'rgba8unorm', scaleMode: 'linear',
      addressMode: 'repeat', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
    });
    const quad = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.bench = { frame: this.frame, mask: this.mask.source, ghost: this.ghosts[0].source, field: this.fieldSource, noise, quad };
    this.ghostShader = new Shader({
      glProgram: GlProgram.from({ name: 'ghost', vertex: QUAD_VERT, fragment: GHOST_FRAG, preferredFragmentPrecision: 'highp' }),
      resources: { frame: this.frame, uMask: this.mask.source, uGhost: this.ghosts[0].source },
    });
    this.ghostScene.addChild(new Mesh({ geometry: quad, shader: this.ghostShader }));
  }

  async ready(): Promise<void> {
    while (this.renderer.context.isLost) {
      await new Promise((back) => this.renderer.canvas.addEventListener('webglcontextrestored', back, { once: true }));
    }
  }

  wear(theme: Theme): void {
    const old = this.setting;
    const print = theme.print(this.bench);
    const notes = new Notes(print.notes);
    this.lightRoot.addChild(print.light);
    this.pageRoot.addChild(print.scene, notes.view);
    this.setting = { print, notes, effects: new Effects(print.marks.effectLife, print.marks.effectWords) };
    this.renderer.background.color = print.ground;
    if (this.world) print.load(this.world, this.field);
    this.width = 0; // lay the page again: this print may place the chart elsewhere on it
    this.resize(this.titled);
    if (!old) return;
    old.notes.destroy();
    old.print.destroy();
  }

  clearOf(panels: readonly Panel[]): boolean {
    if (panels === this.panels) return false;
    const same = JSON.stringify(panels) === JSON.stringify(this.panels);
    this.panels = panels;
    if (same || !this.setting || this.width === 0) return false;
    this.setting.print.lay(this.page());
    return true;
  }

  toWorld(cssX: number, cssY: number): Vec2 {
    return { x: (cssX - this.fit.x) / this.fit.s, y: (cssY - this.fit.y) / this.fit.s };
  }
  toScreen(p: Vec2): ScreenPoint {
    return { x: p.x * this.fit.s + this.fit.x, y: p.y * this.fit.s + this.fit.y, scale: this.fit.s };
  }

  events(events: readonly SimEvent[], s: Readonly<Session>): void {
    this.setting?.effects.add(events, s.night);
  }

  draw(s: Readonly<Session>, view: Readonly<View>, alpha: number, dt: number): void {
    if (!this.setting || this.renderer.context.isLost) return;
    const { print, effects, notes } = this.setting;
    const now = performance.now();
    if (this.width > 0) this.quality.frame((now - this.last) / 1000, { width: this.width, height: this.height, screen: window.devicePixelRatio || 1 });
    this.last = now;
    this.resize(view.screen === 'title');
    if (this.width === 0 || this.height === 0) return;
    if (s.world !== this.world) this.load(s.world);
    print.prepare(s, view);

    const still = view.settings.reducedMotion;
    const run = view.paused ? 0 : Math.min(dt, 0.1);
    const moment: Moment = { run, still, alpha };
    this.time += still ? 0 : run;
    this.sun(s, still, dt);
    this.sea(s, run, still);

    const day = s.phase === 'day';
    const mooring = day && view.screen === 'play' && (view.tool === 'buoy' || view.ghost?.kind === 'buoy');
    const u = this.frame.uniforms;
    u.uMoor = Math.max(0, Math.min(1, (u.uMoor as number) + (mooring ? dt : -dt) / MOOR_TIME));
    const plan = day && view.screen === 'play' ? planInHand(s, view, this.reach) : null;
    print.cast(s.world, day ? null : s.night, plan?.kind === 'light' ? plan.light : null, moment);
    this.renderer.render({ container: this.lightRoot, target: this.mask, clear: true, clearColor: [...CLEAR] });
    print.extra?.(this.renderer);
    u.uKeep = still || s.night !== this.night ? 0 : Math.exp(-run * view.speed * print.fade);
    if (s.night !== this.night) {
      this.night = s.night;
      effects.live = [];
      this.stamps.clear();
    }
    u.uLight = view.settings.dimLight ? 0.8 : 1;
    if (this.quality.grade.trail) this.remember(print);

    const shares = this.drawMarks(this.setting, s, view, plan, moment);
    notes.write(shares.notes, shares.strength, (across) => this.flat === 1 || across > 1.32 - 1.64 * this.flat, effects, (p) => this.toScreen(p), this.width, this.dpr);
    print.finish?.(s, effects, moment);
    this.renderer.render({ container: this.pageRoot });
  }

  // ── Setup ──────────────────────────────────────────────────────────────────
  private resize(titled: boolean): void {
    const w = this.mount.clientWidth;
    const h = this.mount.clientHeight;
    const { level, grade } = this.quality;
    const dpr = w === 0 || h === 0 ? 1 : density(grade, w, h, window.devicePixelRatio || 1);
    if (w === 0 || h === 0 || (w === this.width && h === this.height && dpr === this.dpr && level === this.grade && titled === this.titled)) return;
    const { print } = this.setting!;
    this.titled = titled;
    this.grade = level;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.renderer.resize(w, h, dpr);
    this.mask.resize(w, h, Math.min(1.5, dpr));
    for (const g of this.ghosts) {
      g.resize(w, h, Math.min(0.5, dpr / 2));
      this.renderer.render({ container: this.blank, target: g, clear: true, clearColor: [...CLEAR] });
    }
    this.fit = print.fit(w, h, titled);
    const { s, x, y } = this.fit;
    const u = this.frame.uniforms;
    u.uFine = grade.fine ? 1 : 0;
    u.uSize = new Float32Array([w, h]);
    u.uView = new Float32Array([s, x, y, s * dpr]);
    for (const p of [print.wash, print.pen, print.top]) p.stature = stature(s, print.marks.tallest);
    print.lay(this.page());
  }

  private page(): Page {
    const { width, height, dpr, fit } = this;
    const panels = this.covered = this.panels.map((b) => ({ ...b, ...this.toWorld(b.x, b.y), w: b.w / fit.s, h: b.h / fit.s }));
    return { width, height, dpr, fit, panels };
  }

  private load(w: World): void {
    this.world = w;
    this.field = bakeField(w);
    this.fieldSource.resource = packField(this.field);
    this.fieldSource.update();
    this.frame.uniforms.uShelf = w.map.shelf ?? SHELF;
    this.setting!.print.load(w, this.field);
  }

  // ── Per frame ──────────────────────────────────────────────────────────────
  /** Adds this frame's light to the fading memory of it. */
  private remember(print: Print): void {
    const [from, to] = this.ghosts;
    this.ghostShader.resources.uGhost = from.source;
    this.renderer.render({ container: this.ghostScene, target: to, clear: true, clearColor: [...CLEAR] });
    this.ghosts = [to, from];
    for (const shader of print.remembering) shader.resources.uGhost = to.source;
  }

  /** Which plate is showing, and how the other is arriving. */
  private sun(s: Readonly<Session>, still: boolean, dt: number): void {
    const sun = this.frame.uniforms.uSun as Float32Array;
    const wipe = (length: number, dir: number): void => {
      const f = Math.min(1, s.phaseT / (still ? FADE_TIME : length));
      const eased = f * f * (3 - 2 * f);
      this.flat = dir > 0 ? 1 - eased : eased;
      // Day stands east of the front: dusk drives it out, and the sun returns from the east.
      sun.set([1 - this.flat, this.flat, still || f >= 1 ? 1 : 0]);
    };
    if (s.phase === 'dusk' && s.night !== this.night) this.dark = this.phase !== null && this.flat < 0.5;
    if (s.phase === 'dusk' && !this.dark) wipe(DUSK_TIME, 1);
    else if ((s.phase === 'dawn' || s.phase === 'won') && this.phase !== null) wipe(DAWN_TIME, -1);
    else {
      const goal = s.phase === 'dusk' || s.phase === 'night' || s.phase === 'lost' ? 0 : 1;
      const stepBy = this.phase === null ? 1 : dt / FLIP_TIME;
      this.flat += Math.max(-stepBy, Math.min(stepBy, goal - this.flat));
      sun.set([0, this.flat, 1]);
    }
    this.phase = s.phase;
  }

  private sea(s: Readonly<Session>, run: number, still: boolean): void {
    const { currentX, currentY } = seaOf(s.def, s.rules);
    const speed = Math.hypot(currentX, currentY);
    if (!still) this.drift += speed * run;
    const u = this.frame.uniforms;
    (u.uTide as Float32Array).set([Math.cos(s.def.currentDir), Math.sin(s.def.currentDir), speed, this.drift]);
    const want = s.def.weather !== 'fog' ? 0 : s.phase === 'day' ? 0.55 : 1;
    this.fog += (want - this.fog) * Math.min(1, run * 1.2);
    (u.uAir as Float32Array).set([this.time, this.fog]);
  }

  /** Everything on the chart, from the bottom up. Returns the forecast's shares, still to be lettered. */
  private drawMarks({ print, effects }: Setting, s: Readonly<Session>, view: Readonly<View>, plan: Plan | null, { run, still, alpha }: Moment): { notes: readonly ShareNote[]; strength: number } {
    const { marks, wash, pen, top } = print;
    const w = this.world!;
    const n = s.night;
    const day = s.phase === 'day';
    const playing = view.screen === 'play';
    pen.begin();
    if (top !== pen) top.begin();

    wash.begin();
    if (plan?.kind === 'light') marks.reach(wash, pen, plan.light, w);
    else if (plan) marks.earshot(wash, pen, plan.x, plan.y, plan.woken);
    wash.end();
    if (day && view.tool && playing) for (const p of buildSpots(w, s, view.tool)) marks.spot(pen, p.x, p.y, p.water);
    if (s.rules.horn > 0 && (day || s.phase === 'dusk' || s.phase === 'night')) {
      // It is quiet until the first full turn of the night.
      const since = day ? s.clock % PERIOD : n && n.t > PERIOD - 0.01 ? (n.t + 0.01) % PERIOD : Infinity;
      marks.horn(pen, w.harbour, s.rules.horn, callAt(since, !still));
    }
    marks.harbour(pen, w, this.field, this.time, !day);
    if (day) for (const p of s.shoals) if (p.from === s.nightIndex) marks.risen(pen, p.x, p.y, p.r);

    // The promise made by day stays on the chart until night has closed over it.
    const promise = day ? 1 : s.phase === 'dusk' ? Math.max(0, 1 - s.phaseT / DUSK_TIME) ** 0.5 : 0;
    const routes = w.lanes.flatMap((lane, i): Route[] => (lane.opens > s.nightIndex ? [] : [{
      lane, path: laneSlice(lane, 0, lane.length), used: s.def.ships.some((c) => c.lane === i && c.count > 0),
    }]));
    marks.lanes(pen, routes, 1 - promise);
    const lanes = promise > 0 ? lanePlans(w, this.field, (day && view.ghost?.forecast) || s.forecast) : [];
    if (promise > 0) marks.unseen(pen, s.forecast.uncharted.map((i) => ({ lane: w.lanes[i]!, path: laneSlice(w.lanes[i]!, 0, w.lanes[i]!.length), used: true })), promise);
    // Tonight's danger matters more than last night's loss, and they often share a rock.
    for (const p of s.wrecks) marks.wreck(pen, p.x, p.y, 1, 0.9);
    if (lanes.length > 0) marks.forecast(pen, lanes, this.time, promise);

    if (n && (s.phase === 'night' || s.phase === 'dusk')) {
      for (const p of n.wrecks) {
        const age = (this.stamps.get(p) ?? 0) + run;
        this.stamps.set(p, age);
        const t = Math.min(1, age / 0.35);
        marks.wreck(pen, p.x, p.y, 1 + 0.9 * (1 - t) ** 2, t * 0.95);
      }
    }

    if (day) for (const r of rehearsal(s, view)) marks.rehearse(pen, r);
    if (plan?.kind === 'light') for (const p of plan.light.partners) marks.pair(pen, plan.light, p);
    this.drawBuildings(print, s, !still, alpha);
    if (day && s.rules.counterTurn) for (const b of s.buildings) if (b.kind === 'lamp') marks.turning(over(print, b.y, cellCentre(b.cell).y), b.x, b.y, spinOf(b));
    if (playing) {
      this.drawSelection(print, s, view);
      if (day) this.drawGhost(print, w, s, view);
    }

    this.wakes.update(n && !day ? n : null);
    if (n && !day) this.drawShips(print, w, n, !still, alpha, s.phase === 'night');
    effects.run(run);
    for (const e of effects.live) {
      const t = effects.progress(e);
      marks.effect(pen, e, t, 1 - (1 - t) ** 3);
    }
    if (n && s.phase === 'night' && playing && !view.paused) {
      const pose = handPose(w, n, view);
      if (pose) marks.hand(top, pose, this.time);
    }
    pen.end();
    if (top !== pen) top.end();
    const { size, wide, cross } = print.notes;
    const room = { high: size(this.fit.s) / this.fit.s, wide, cross: cross * pen.stature, rim: print.rim, panels: this.covered };
    return { notes: this.shares.get(lanes.flatMap((l) => l.crosses), room, w, this.field, print.names), strength: promise };
  }

  private drawBuildings(print: Print, s: Readonly<Session>, moving: boolean, alpha: number): void {
    const { marks, pen } = print;
    const n = s.phase === 'day' ? null : s.night;
    // The night stands still once it is over, but its ropes come off and its bells fall quiet.
    const watch = s.phase === 'night' ? s.night : null;
    const ways = waysOut(this.world!, this.field, s.buildings);
    marks.track(pen, trackMap([...s.buildings, ...ways]), false);
    for (const { shore } of ways) if (shore) marks.jetty(over(print, shore.y), this.field, shore.x, shore.y, 1);
    for (const b of s.buildings) if (b.kind === 'field') marks.field(pen, b.x, b.y, 1);
    const lights = new Map(s.buildings.flatMap((b): [Building, Tower][] => {
      if (b.kind !== 'lamp') return [];
      const e = n?.emitters.find((x) => x.id === b.id);
      return [[b, {
        x: b.x, y: b.y, drop: cellCentre(b.cell).y - b.y, lens: b.lens, live: b.fuelled, alpha: 1, lit: e && b.fuelled ? e.glow : 0,
        bearing: e ? e.prevBearing + (e.bearing - e.prevBearing) * alpha : b.facing,
        time: moving ? s.clock + (s.night?.t ?? 0) : 0,
      }]];
    }));
    for (const t of lights.values()) marks.glow(over(print, t.y, t.y + t.drop), t);
    for (const [b, t] of lights) for (const f of feeders(s.buildings, b, s.rules)) marks.feed(over(print, t.y, t.y + t.drop), f, cellCentre(b.cell), 1);
    for (const b of marks.upright ? [...s.buildings].sort((p, q) => p.cell.row - q.cell.row) : s.buildings) {
      const foot = cellCentre(b.cell).y;
      const on = over(print, b.y, foot);
      const tower = lights.get(b);
      if (tower) {
        marks.lighthouse(on, tower);
        if (watch?.lashed?.emitter === b.id) marks.lashing(on, tower);
      } else if (b.kind === 'mirror') marks.mirror(on, b.x, b.y, b.facing, flareOf(s, b, s.phase === 'day' ? 0.3 : n?.emitters.find((x) => x.id === b.id)?.glow ?? 0), 1);
      else if (b.kind === 'buoy') {
        const bell = watch?.bells.find((q) => q.x === b.x && q.y === b.y) ?? ASLEEP;
        marks.buoy(on, b.x, b.y, s.clock, moving, 1, earshotOf(bell), bell.awake > 0);
      }
    }
  }

  private drawSelection({ marks, top }: Print, s: Readonly<Session>, view: Readonly<View>): void {
    const hover = s.buildings.find((b) => b.id === view.hover && b.id !== view.selected);
    const mark = (it: { readonly cell: Cell }, why: 'hover' | 'selected'): void => {
      const { x, y } = cellCentre(it.cell);
      marks.brackets(top, x, y, why);
    };
    if (hover) mark(hover, 'hover');
    const b = s.buildings.find((x) => x.id === view.selected);
    if (!b) return;
    if (s.phase === 'day' && (b.kind === 'lamp' || b.kind === 'mirror')) marks.handle(top, b.x, b.y, b.facing, view.aiming, this.fit.s);
    mark(b, 'selected');
  }

  private drawGhost({ marks, top }: Print, w: World, s: Readonly<Session>, view: Readonly<View>): void {
    const g = view.ghost;
    // Off the chart there is nothing to refuse: the pointer is just over the picture.
    if (!g || g.quote.refusal === 'chart') return;
    const { x, y, facing } = g;
    const foot = cellCentre(g.cell);
    if (g.quote.refusal) return marks.refused(top, foot.x, foot.y);
    const way = g.quote.jetty ? waysOut(w, this.field, [...s.buildings, { kind: g.kind, cell: g.cell, jetty: true }]).at(-1) : null;
    const laid = trackCells(w, s.buildings);
    for (const o of waysOut(w, this.field, s.buildings)) for (const c of o.path) laid.add(cellIndex(c));
    marks.track(top, freshTrack(way?.path ?? g.quote.path, laid), true);
    if (way?.shore) marks.jetty(top, this.field, way.shore.x, way.shore.y, 0.85);
    for (const f of feeders(s.buildings, g, s.rules)) marks.feed(top, f, foot, 0.85);
    for (const b of s.buildings) if (feeders([g], b, s.rules).length > 0) marks.feed(top, foot, cellCentre(b.cell), 0.85);
    if (g.aiming && (g.kind === 'lamp' || g.kind === 'mirror')) marks.handle(top, x, y, facing, true, this.fit.s);
    if (g.kind === 'lamp') {
      marks.lighthouse(top, { x, y, drop: foot.y - y, bearing: facing, lens: 'standard', live: true, lit: 0, time: 0, alpha: 0.9 });
      if (s.rules.counterTurn) marks.turning(top, x, y, 1);
    } else if (g.kind === 'mirror') marks.mirror(top, x, y, facing, flareOf(s, g, 0.4), 0.9);
    else if (g.kind === 'buoy') marks.buoy(top, x, y, s.clock, false, 0.9, earshotOf(ASLEEP), false);
    else marks.field(top, x, y, 0.85);
    marks.brackets(top, foot.x, foot.y, 'placing');
  }

  private drawShips({ marks, pen }: Print, w: World, n: Night, moving: boolean, alpha: number, watching: boolean): void {
    const ships = afloat(n, alpha);
    for (const at of ships) {
      const { ship } = at;
      const length = marks.hulls[ship.kind] * pen.stature;
      const wake = this.wakes.behind(at, length, n.t);
      if (wake) marks.wake(pen, wake, length, Math.max(0, 1 - ship.goneFor / 1.4));
      if (ship.state !== 'sailing') continue;
      if (ship.fix > 0) marks.course(pen, courseLine(w, at), length, ship.fix < 1.4);
      else marks.drift(pen, driftLine(w, n, at), length);
    }
    for (const at of ships) if (at.ship.state !== 'foundered') marks.ship(pen, at, n, moving);
    const lamp = watching && n.minding && n.emitters.find((e) => e.id === n.minding!.emitter);
    const on = lamp && ships.find((at) => at.ship.id === n.minding!.ship);
    if (on) marks.minding(pen, lamp, on, marks.hulls[on.ship.kind] * pen.stature, n.minding!.left / n.rules.linger);
  }
}

/** A mirror no light can strike is furniture: no flare, and no wedge of light it will never throw. */
const flareOf = (s: Readonly<Session>, at: Vec2, glow: number): number | null => (canFeed(s, at.x, at.y) ? glow : null);
