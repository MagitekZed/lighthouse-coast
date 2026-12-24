import '../ui/fonts.css';
import {
  BufferImageSource, Buffer, BufferUsage, CanvasSource, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader,
  Text, UniformGroup, WebGLRenderer, type TextureSource,
} from 'pixi.js';
import type { IRenderer, ScreenPoint, View } from '../app/view';
import type { Night } from '../game/night';
import type { Phase, Session } from '../game/session';
import { DAWN_TIME, DUSK_TIME, GALE_CURRENT, WORLD_H, WORLD_W } from '../game/tuning';
import type { SimEvent, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { beamAngles, visibility } from './beams';
import { drawFurniture, drawLettering, drawScenery, FONT, TITLE_TOWER } from './chart';
import {
  drawBuildDots, drawBuildings, drawForecast, drawGhost, drawReaches, drawRehearsal, drawSelection, drawTracks, ReachCache, type ShareNote,
} from './day';
import { bakeField, bakeNoise, bakeWaves, FIELD_H, FIELD_W, NOISE, packField, WAVES, type Field } from './field';
import {
  AIR_FRAG, BEAM_FRAG, BEAM_VERT, BLOOM_FRAG, CHART_FRAG, GHOST_FRAG, HEIGHT_FRAG, PEN_FRAG, PEN_VERT, QUAD_VERT, SURFACE_A, SURFACE_B,
} from './glsl';
import { drawHand, drawLanes, drawShips, Effects, Wakes } from './night';
import { HEX } from './palette';
import { Pen } from './Pen';
import { harbour, lighthouse, wreck } from './symbols';

const CLEAR = [0, 0, 0, 0] as const;
/** Plain changes of plate (a retry, a new coast) ease over this long. */
const FLIP_TIME = 0.5;
/** Dusk and dawn for those who asked for less motion. */
const FADE_TIME = 0.9;
const BEAM_WORDS = 7;

const program = (name: string, vertex: string, fragment: string): GlProgram =>
  GlProgram.from({ name, vertex, fragment, preferredFragmentPrecision: 'highp' });

const target = (antialias = false): RenderTexture =>
  RenderTexture.create({ width: 8, height: 8, dynamic: true, antialias, scaleMode: 'linear' });

export class PixiRenderer implements IRenderer {
  private renderer = new WebGLRenderer<HTMLCanvasElement>();
  private mount!: HTMLElement;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private readonly fit = { s: 1, x: 0, y: 0 };
  private stale = true;

  private world: World | null = null;
  private field!: Field;
  private readonly fieldSource = new BufferImageSource({
    resource: new Uint16Array(FIELD_W * FIELD_H * 4), width: FIELD_W, height: FIELD_H, format: 'rgba16float',
    scaleMode: 'linear', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
  });
  private readonly lettering = document.createElement('canvas');
  private letteringSource = new CanvasSource({ resource: this.lettering });

  private readonly frame = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uView: { value: new Float32Array(4), type: 'vec4<f32>' },
    uSun: { value: new Float32Array(3), type: 'vec3<f32>' },
    uLight: { value: 1, type: 'f32' },
    uTide: { value: new Float32Array([1, 0, 0, 0]), type: 'vec4<f32>' },
    uAir: { value: new Float32Array(2), type: 'vec2<f32>' },
    uKeep: { value: 0, type: 'f32' },
  });

  private readonly mask = target(true);
  private ghosts: [RenderTexture, RenderTexture] = [target(), target()];
  private readonly bloom = target();
  // The model itself, baked once per coast and window: height, then colour and light.
  private readonly height_ = target();
  private readonly paint = target();
  private readonly form = target();
  private readonly heightScene = new Container();
  private readonly paintScene = new Container();
  private readonly formScene = new Container();
  private readonly bloomScene = new Container();
  private heightShader!: Shader;
  private built = '';
  private titled = false;
  private readonly beamScene = new Container();
  private readonly ghostScene = new Container();
  private readonly chartScene = new Container();
  private beamMesh!: Mesh<Geometry, Shader>;
  private beamData = new Float32Array(4096 * BEAM_WORDS);
  private beamBuffer!: Buffer;
  private chartShader!: Shader;
  private penShader!: Shader;
  private ghostShader!: Shader;
  private scenery!: Pen;
  private air!: Mesh<Geometry, Shader>;
  private furniture!: Pen;
  private wash!: Pen;
  private pen!: Pen;
  private readonly notes = new Container();
  private readonly notePool: Text[] = [];

  private readonly wakes = new Wakes();
  private readonly effects = new Effects();
  private readonly reach = new ReachCache();
  private readonly share: ShareNote[] = [];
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
      preferWebGLVersion: 2, width: 8, height: 8, antialias: false, autoDensity: true,
      backgroundColor: HEX.nDeep, powerPreference: 'high-performance',
    });
    const canvas = this.renderer.canvas;
    canvas.style.cssText = 'position:absolute;inset:0;display:block;touch-action:none';
    mount.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', () => window.dispatchEvent(new CustomEvent('chart-lost')));
    // Pixi sends geometry and textures again by itself, but not what was drawn from a 2D canvas.
    const reprint = (): void => {
      this.stale = true;
      for (const t of this.notePool.splice(0)) t.destroy();
    };
    canvas.addEventListener('webglcontextrestored', reprint);
    this.lettering.addEventListener('contextrestored', reprint);

    const noise = new BufferImageSource({
      resource: bakeNoise(), width: NOISE, height: NOISE, format: 'rgba8unorm', scaleMode: 'linear',
      addressMode: 'repeat', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
    });
    const waves = new BufferImageSource({
      resource: bakeWaves(), width: WAVES, height: WAVES, format: 'rgba8unorm', scaleMode: 'linear',
      addressMode: 'repeat', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
    });
    const plate = { frame: this.frame, uMask: this.mask.source, uGhost: this.ghosts[0].source };
    this.chartShader = new Shader({
      glProgram: program('chart', QUAD_VERT, CHART_FRAG),
      resources: {
        ...plate, uField: this.fieldSource, uNoise: noise, uType: this.letteringSource, uWaves: waves,
        uPaint: this.paint.source, uForm: this.form.source,
      },
    });
    this.penShader = new Shader({ glProgram: program('pen', PEN_VERT, PEN_FRAG), resources: plate });
    this.ghostShader = new Shader({ glProgram: program('ghost', QUAD_VERT, GHOST_FRAG), resources: { ...plate } });
    const quad = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });

    this.heightShader = new Shader({
      glProgram: program('height', QUAD_VERT, HEIGHT_FRAG),
      resources: { frame: this.frame, uField: this.fieldSource, uNoise: noise, uType: this.letteringSource },
    });
    this.heightScene.addChild(new Mesh({ geometry: quad, shader: this.heightShader }));
    for (const [scene, name, frag] of [[this.paintScene, 'paint', SURFACE_A], [this.formScene, 'form', SURFACE_B]] as const) {
      const mesh = new Mesh({
        geometry: quad,
        shader: new Shader({ glProgram: program(name, QUAD_VERT, frag), resources: { frame: this.frame, uHeight: this.height_.source, uNoise: noise } }),
      });
      mesh.blendMode = 'none';
      scene.addChild(mesh);
    }
    this.bloomScene.addChild(new Mesh({
      geometry: quad, shader: new Shader({ glProgram: program('bloom', QUAD_VERT, BLOOM_FRAG), resources: { frame: this.frame, uMask: this.mask.source } }),
    }));
    this.air = new Mesh({
      geometry: quad, shader: new Shader({ glProgram: program('air', QUAD_VERT, AIR_FRAG), resources: { ...plate, uBloom: this.bloom.source } }),
    });

    this.beamBuffer = new Buffer({
      data: this.beamData, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false,
    });
    const at = (format: 'float32x2' | 'float32x3', word: number) =>
      ({ buffer: this.beamBuffer, format, stride: BEAM_WORDS * 4, offset: word * 4 });
    this.beamMesh = new Mesh({
      geometry: new Geometry({ attributes: { aPosition: at('float32x2', 0), aRel: at('float32x2', 2), aBeam: at('float32x3', 4) } }),
      shader: new Shader({ glProgram: program('beam', BEAM_VERT, BEAM_FRAG), resources: { frame: this.frame } }),
    });
    // Two lamps on one patch of water light it once: the brighter wins.
    this.beamMesh.blendMode = 'max';
    this.beamScene.addChild(this.beamMesh);
    this.ghostScene.addChild(new Mesh({ geometry: quad, shader: this.ghostShader }));

    this.furniture = new Pen(this.penShader, 8192);
    this.scenery = new Pen(this.penShader, 8192);
    this.wash = new Pen(this.penShader, 512);
    this.wash.mesh.blendMode = 'add';
    this.pen = new Pen(this.penShader, 8192);
    this.chartScene.addChild(
      new Mesh({ geometry: quad, shader: this.chartShader }), this.furniture.mesh, this.wash.mesh, this.scenery.mesh, this.pen.mesh, this.air, this.notes,
    );

    await Promise.all(['400 20px', 'italic 400 20px', '500 20px', '800 20px'].map((f) => document.fonts.load(`${f} ${FONT}`, 'Aa1').catch(() => [])));
    this.resize();
  }

  toWorld(cssX: number, cssY: number): Vec2 {
    return { x: (cssX - this.fit.x) / this.fit.s, y: (cssY - this.fit.y) / this.fit.s };
  }
  toScreen(p: Vec2): ScreenPoint {
    return { x: p.x * this.fit.s + this.fit.x, y: p.y * this.fit.s + this.fit.y, scale: this.fit.s };
  }

  events(events: readonly SimEvent[]): void {
    this.effects.add(events);
  }

  draw(s: Readonly<Session>, view: Readonly<View>, alpha: number, dt: number): void {
    this.resize();
    if (this.width === 0 || this.height === 0) return;
    if (s.world !== this.world) this.load(s.world);
    if (this.titled !== (view.screen === 'title')) {
      this.titled = !this.titled;
      this.stale = true;
    }
    if (this.stale) this.letter();
    const built = this.titled ? 'title' : s.buildings.map((b) => `${b.id}:${b.cell.col},${b.cell.row}`).join(' ');
    if (built !== this.built) {
      this.built = built;
      drawScenery(this.scenery, s.world, this.field, s.buildings, this.titled);
    }

    const still = view.settings.reducedMotion;
    const run = view.paused ? 0 : Math.min(dt, 0.1);
    this.time += still ? 0 : run;
    this.sun(s, still, dt);
    this.sea(s, run, still);

    const lit = s.night !== null && s.phase !== 'day';
    this.castBeams(lit ? s.night! : null, s.world, alpha);
    this.renderer.render({ container: this.beamScene, target: this.mask, clear: true, clearColor: [...CLEAR] });
    this.renderer.render({ container: this.bloomScene, target: this.bloom, clear: true, clearColor: [...CLEAR] });
    const keep = still || s.night !== this.night ? 0 : Math.exp(-run * view.speed * 3.2);
    if (s.night !== this.night) {
      this.night = s.night;
      this.effects.live = [];
      this.stamps.clear();
    }
    this.frame.uniforms.uKeep = keep;
    this.air.visible = (this.frame.uniforms.uSun as Float32Array)[1]! < 1 || (this.frame.uniforms.uSun as Float32Array)[2]! < 0.5;
    this.frame.uniforms.uLight = view.settings.dimLight ? 0.8 : 1;
    const [from, to] = this.ghosts;
    this.ghostShader.resources.uGhost = from.source;
    this.renderer.render({ container: this.ghostScene, target: to, clear: true, clearColor: [...CLEAR] });
    this.ghosts = [to, from];
    this.chartShader.resources.uGhost = to.source;
    this.penShader.resources.uGhost = to.source;

    this.drawMarks(s, view, alpha, run);
    this.renderer.render({ container: this.chartScene });
  }

  // ── Setup ──────────────────────────────────────────────────────────────────
  private resize(): void {
    const w = this.mount.clientWidth;
    const h = this.mount.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === 0 || h === 0 || (w === this.width && h === this.height && dpr === this.dpr)) return;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.renderer.resize(w, h, dpr);
    this.mask.resize(w, h, Math.min(1.5, dpr));
    for (const g of this.ghosts) g.resize(w, h, 0.5);
    this.bloom.resize(w, h, 0.125);
    // Baked at twice the size where there is room, so every cut edge comes out smooth.
    const fine = dpr * Math.max(1, Math.min(2, 4096 / (w * dpr)));
    for (const t of [this.height_, this.paint, this.form]) t.resize(w, h, fine);
    const s = Math.min(w / WORLD_W, h / WORLD_H);
    Object.assign(this.fit, { s, x: (w - WORLD_W * s) / 2, y: (h - WORLD_H * s) / 2 });
    const u = this.frame.uniforms;
    u.uSize = new Float32Array([w, h]);
    u.uView = new Float32Array([s, this.fit.x, this.fit.y, s * dpr]);
    this.stale = true;
  }

  private load(w: World): void {
    this.world = w;
    this.field = bakeField(w);
    this.fieldSource.resource = packField(this.field);
    this.fieldSource.update();
    this.built = '';
    this.stale = true;
  }

  private letter(): void {
    this.stale = false;
    drawFurniture(this.furniture, this.world!, this.field, this.titled);
    this.lettering.width = Math.round(this.width * this.dpr);
    this.lettering.height = Math.round(this.height * this.dpr);
    drawLettering(this.lettering, this.world!, this.fit, this.dpr, this.titled);
    const old = this.letteringSource;
    this.letteringSource = new CanvasSource({ resource: this.lettering, scaleMode: 'linear', autoGarbageCollect: false });
    this.chartShader.resources.uType = this.letteringSource as TextureSource;
    this.heightShader.resources.uType = this.letteringSource as TextureSource;
    this.renderer.render({ container: this.heightScene, target: this.height_, clear: true, clearColor: [...CLEAR] });
    this.renderer.render({ container: this.paintScene, target: this.paint, clear: true, clearColor: [...CLEAR] });
    this.renderer.render({ container: this.formScene, target: this.form, clear: true, clearColor: [...CLEAR] });
    old.destroy();
  }

  // ── Per frame ──────────────────────────────────────────────────────────────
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
    const speed = s.def.currentSpeed * (s.def.weather === 'gale' ? GALE_CURRENT : 1);
    if (!still) this.drift += speed * run;
    const u = this.frame.uniforms;
    (u.uTide as Float32Array).set([Math.cos(s.def.currentDir), Math.sin(s.def.currentDir), speed, this.drift]);
    const want = s.def.weather !== 'fog' ? 0 : s.phase === 'day' ? 0.55 : 1;
    this.fog += (want - this.fog) * Math.min(1, run * 1.2);
    (u.uAir as Float32Array).set([this.time, this.fog]);
  }

  private castBeams(n: Night | null, w: World, alpha: number): void {
    let v = 0;
    const put = (x: number, y: number, rx: number, ry: number, half: number, range: number, glow: number): void => {
      if ((v + 1) * BEAM_WORDS > this.beamData.length) {
        const more = new Float32Array(this.beamData.length * 2);
        more.set(this.beamData);
        this.beamData = more;
      }
      this.beamData.set([x, y, rx, ry, half, range, glow], v++ * BEAM_WORDS);
    };
    for (const e of n?.emitters ?? []) {
      if (e.glow < 0.01) continue;
      const bearing = e.prevBearing + (e.bearing - e.prevBearing) * alpha;
      for (const a of beamAngles(bearing, e.beams)) {
        const p = visibility(e.x, e.y, a, e.halfArc, e.range, w.occluders);
        const c = Math.cos(a);
        const s = Math.sin(a);
        const corner = (i: number): void => {
          const dx = p[i]! - e.x;
          const dy = p[i + 1]! - e.y;
          put(p[i]!, p[i + 1]!, dx * c + dy * s, dy * c - dx * s, e.halfArc, e.range, e.glow);
        };
        for (let i = 0; i + 3 < p.length; i += 2) {
          put(e.x, e.y, 0, 0, e.halfArc, e.range, e.glow);
          corner(i);
          corner(i + 2);
        }
      }
    }
    this.beamMesh.visible = v > 0;
    // No index buffer: the vertex count is read from the length of the data itself.
    if (v > 0) this.beamBuffer.data = this.beamData.subarray(0, v * BEAM_WORDS);
  }

  private drawMarks(s: Readonly<Session>, view: Readonly<View>, alpha: number, run: number): void {
    const { pen, world, field } = this;
    const w = world!;
    const n = s.night;
    const day = s.phase === 'day';
    const playing = view.screen === 'play';
    const moving = !view.settings.reducedMotion;
    this.share.length = 0;
    pen.begin();

    this.wash.begin();
    if (day && playing) drawReaches(this.wash, pen, w, s, view, this.reach);
    this.wash.end();
    if (day && view.tool && playing) drawBuildDots(pen, w, s, view.tool);
    

    // The promise made by day stays on the chart until night has closed over it.
    const promise = day ? 1 : s.phase === 'dusk' ? Math.max(0, 1 - s.phaseT / DUSK_TIME) ** 0.5 : 0;
    drawLanes(pen, s, Math.max(0.4, 1 - promise));
    if (promise > 0) drawForecast(pen, w, (day && view.ghost?.forecast) || s.forecast, this.time, promise, this.share);

    for (const p of s.wrecks) wreck(pen, p.x, p.y, 1, 0.9);
    if (n && (s.phase === 'night' || s.phase === 'dusk')) {
      for (const p of n.wrecks) {
        const age = (this.stamps.get(p) ?? 0) + run;
        this.stamps.set(p, age);
        const t = Math.min(1, age / 0.35);
        wreck(pen, p.x, p.y, 1 + 0.9 * (1 - t) ** 2, t * 0.95);
      }
    }

    if (day) drawRehearsal(pen, s);
    drawTracks(pen, s);
    harbour(pen, w, field, this.time, !day);
    drawBuildings(pen, field, s, view, (id) => {
      const e = n?.emitters.find((x) => x.id === id);
      return e ? { bearing: e.prevBearing + (e.bearing - e.prevBearing) * alpha, glow: e.glow } : null;
    });
    if (playing) {
      drawSelection(pen, s, view, this.fit.s);
      if (day) drawGhost(pen, w, field, s, view, this.fit.s);
    }

    this.wakes.update(n && !day ? n : null);
    if (n && !day) drawShips(pen, w, n, this.wakes, alpha, moving);
    if (this.titled) lighthouse(pen, TITLE_TOWER.x, TITLE_TOWER.y + 114 - 33 * 2.95, 0, 'standard', true, 1, 2.95, this.time, false);
    this.effects.draw(pen, run);
    if (n && s.phase === 'night' && playing && !view.paused) drawHand(pen, w, n, view, this.time);
    pen.end();
    this.writeNotes(promise);
  }

  /** The few words that change: forecast shares and pay. */
  private writeNotes(promise: number): void {
    let i = 0;
    const size = Math.max(12.5, 17 * this.fit.s);
    const note = (text: string, fill: number, halo: number, alpha: number, scale = 1): Text => {
      let t = this.notePool[i];
      if (!t) {
        t = new Text({ text, style: { fontFamily: 'Alegreya Sans', fontWeight: '800', fontSize: 17 } });
        t.anchor.set(0.5);
        this.notePool.push(t);
        this.notes.addChild(t);
      }
      i++;
      t.scale.set(scale);
      if (t.text !== text) t.text = text;
      if (t.style.fontSize !== size) t.style.fontSize = size;
      if (t.style.fill !== fill) {
        t.style.fill = fill;
        t.style.stroke = { color: halo, width: 5, join: 'round' };
      }
      if (t.resolution !== this.dpr) t.resolution = this.dpr;
      t.alpha = alpha;
      t.visible = true;
      return t;
    };
    // Everything from here is in screen pixels: words stop shrinking with the chart, so the room they need does too.
    const clear = size / 2 + 9;
    const crosses = this.share.map((m) => ({ ...this.toScreen(m), share: m.share, top: m.y < 60 }));
    const placed: { x: number; y: number; w: number; from: ScreenPoint }[] = [];
    for (const m of [...crosses].sort((a, b) => b.share - a.share)) {
      // Crosses too close to tell their labels apart share one, at the largest share.
      if (placed.some((p) => Math.hypot(p.from.x - m.x, p.from.y - m.y) < p.w)) continue;
      // Words cannot change plate halfway through, so each turns as the front passes it.
      const day = this.flat === 1 || m.x / this.width > 1.32 - 1.64 * this.flat;
      const t = note(`${m.share}%`, day ? 0xb81f0c : HEX.nDanger, day ? HEX.paper : HEX.nDeep, promise);
      const w = t.width;
      const covered = (y: number): number =>
        10 * placed.filter((p) => Math.abs(p.x - m.x) < (p.w + w) / 2 && Math.abs(p.y - y) < size).length +
        crosses.filter((c) => Math.abs(c.x - m.x) < w / 2 && Math.abs(c.y - y) < size / 2).length;
      const above = m.y - Math.max(25 * m.scale, clear);
      const below = m.y + Math.max(26 * m.scale, clear);
      const y = m.top || covered(below) < covered(above) ? below : above;
      if (covered(y) >= 10) {
        t.visible = false;
        continue;
      }
      placed.push({ x: m.x, y, w, from: m });
      t.position.set(Math.round(m.x), Math.round(y));
    }
    for (const e of this.effects.live) {
      if (!e.text) continue;
      const age = e.age / 2.2;
      const p = this.toScreen(e);
      note(e.text, HEX.gold, 0x2a1606, Math.min(1, 3 * (1 - age)), 1.55)
        .position.set(Math.round(p.x), Math.round(p.y - Math.max(34 * p.scale, clear) - 16 * p.scale * age));
    }
    for (; i < this.notePool.length; i++) this.notePool[i]!.visible = false;
  }
}
