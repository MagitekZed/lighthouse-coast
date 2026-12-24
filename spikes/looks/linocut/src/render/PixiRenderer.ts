import {
  BufferImageSource, Buffer, BufferUsage, CanvasSource, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader,
  Text, UniformGroup, WebGLRenderer, type TextureSource,
} from 'pixi.js';
import type { IRenderer, ScreenPoint, View } from '../app/view';
import type { Night } from '../game/night';
import type { Phase, Session } from '../game/session';
import { DAWN_TIME, DUSK_TIME, GALE_CURRENT } from '../game/tuning';
import type { Building, SimEvent, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { beamAngles, visibility } from './beams';
import { GOUGE, loadGouge } from '../ui/gouge';
import { drawFurniture, drawLettering, drawPeaks } from './chart';
import {
  drawBuildDots, drawBuildings, drawForecast, drawGhost, drawReaches, drawRehearsal, drawSelection, preview, ReachCache, type Preview, type ShareNote,
} from './day';
import { bakeField, bakeNoise, FIELD_H, FIELD_W, NOISE, packField, type Field } from './field';
import {
  BEAM_FRAG, BEAM_VERT, CHART_FRAG, FLARE_FRAG, FLARE_VERT, GHOST_FRAG, HALO, OVERSHOOT, PEN_FRAG, PEN_VERT, QUAD_VERT, SURROUND_FRAG,
} from './glsl';
import { drawHand, drawLanes, drawShips, Effects, LIFE, Wakes } from './night';
import { HEX } from './palette';
import { Pen } from './Pen';
import { drawSurround, drawSwell, layChart } from './surround';
import { harbour, wreck } from './symbols';

const CLEAR = [0, 0, 0, 0] as const;
/** Plain changes of plate (a retry, a new coast) ease over this long. */
const FLIP_TIME = 0.5;
/** Dusk and dawn for those who asked for less motion. */
const FADE_TIME = 0.9;
const BEAM_WORDS = 7;
const FLARE_WORDS = 10;
/** How far light climbs the near side of a range, in world units. */
const CLIMB = 190;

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
  private cover = false;
  private stale = true;
  private built = '';
  /** Behind the title the coast goes unnamed. */
  private bare = false;

  private world: World | null = null;
  private field!: Field;
  private readonly fieldSource = new BufferImageSource({
    resource: new Uint16Array(FIELD_W * FIELD_H * 4), width: FIELD_W, height: FIELD_H, format: 'rgba16float',
    scaleMode: 'linear', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
  });
  private readonly lettering = document.createElement('canvas');
  private letteringSource = new CanvasSource({ resource: this.lettering });
  private readonly peaks = document.createElement('canvas');
  private peaksSource = new CanvasSource({ resource: this.peaks });
  private peaksStale = true;

  private readonly frame = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uView: { value: new Float32Array(4), type: 'vec4<f32>' },
    uSun: { value: new Float32Array(3), type: 'vec3<f32>' },
    uLight: { value: 1, type: 'f32' },
    uTide: { value: new Float32Array([1, 0, 0, 0]), type: 'vec4<f32>' },
    uAir: { value: new Float32Array(2), type: 'vec2<f32>' },
    uKeep: { value: 0, type: 'f32' },
    uPlan: { value: 0, type: 'f32' },
    uPulseA: { value: new Float32Array(4), type: 'vec4<f32>' },
    uPulseB: { value: new Float32Array(4), type: 'vec4<f32>' },
    uPulseInk: { value: new Float32Array(2), type: 'vec2<f32>' },
  });

  private readonly mask = target(true);
  private readonly flare = target();
  private ghosts: [RenderTexture, RenderTexture] = [target(), target()];
  private readonly beamScene = new Container();
  private readonly ghostScene = new Container();
  private readonly chartScene = new Container();
  private beamMesh!: Mesh<Geometry, Shader>;
  private beamData = new Float32Array(4096 * BEAM_WORDS);
  private beamBuffer!: Buffer;
  private readonly flareScene = new Container();
  private flareMesh!: Mesh<Geometry, Shader>;
  private flareData = new Float32Array(1024 * FLARE_WORDS);
  private flareBuffer!: Buffer;
  private chartShader!: Shader;
  private penShader!: Shader;
  private ghostShader!: Shader;
  private surroundShader!: Shader;
  private furniture!: Pen;
  private wash!: Pen;
  private pen!: Pen;
  /** The sheet round the chart, and the little that may lie across both. */
  private surround!: Pen;
  private swell!: Pen;
  private top!: Pen;
  private sheet = '';
  private readonly notes = new Container();
  private readonly notePool: Text[] = [];

  private readonly wakes = new Wakes();
  private readonly effects = new Effects();
  private readonly reach = new ReachCache();
  private readonly share: ShareNote[] = [];
  private readonly stamps = new Map<Vec2, number>();
  private time = 0;
  private drift = 0;
  private roll = 0;
  private fog = 0;
  private flat = 1;
  private phase: Phase | null = null;
  /** This dusk fell on a chart that was already dark, so there is no day plate to sweep away. */
  private dark = false;
  private night: Night | null = null;

  async init(mount: HTMLElement): Promise<void> {
    this.mount = mount;
    await this.renderer.init({
      preferWebGLVersion: 2, width: 8, height: 8, antialias: true, autoDensity: true,
      backgroundColor: HEX.nBlack, powerPreference: 'high-performance',
    });
    const canvas = this.renderer.canvas;
    canvas.style.cssText = 'position:absolute;inset:0;display:block;touch-action:none';
    mount.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', () => window.dispatchEvent(new CustomEvent('chart-lost')));
    // Pixi sends geometry and textures again by itself, but not what was drawn from a 2D canvas.
    const reprint = (): void => {
      this.stale = this.peaksStale = true;
      for (const t of this.notePool.splice(0)) t.destroy();
    };
    canvas.addEventListener('webglcontextrestored', reprint);
    this.lettering.addEventListener('contextrestored', reprint);
    this.peaks.addEventListener('contextrestored', reprint);

    const noise = new BufferImageSource({
      resource: bakeNoise(), width: NOISE, height: NOISE, format: 'rgba8unorm', scaleMode: 'linear',
      addressMode: 'repeat', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false,
    });
    const plate = { frame: this.frame, uMask: this.mask.source, uGhost: this.ghosts[0].source };
    this.chartShader = new Shader({
      glProgram: program('chart', QUAD_VERT, CHART_FRAG),
      resources: { ...plate, uField: this.fieldSource, uNoise: noise, uType: this.letteringSource, uPeaks: this.peaksSource, uFlare: this.flare.source },
    });
    this.penShader = new Shader({ glProgram: program('pen', PEN_VERT, PEN_FRAG), resources: plate });
    this.ghostShader = new Shader({ glProgram: program('ghost', QUAD_VERT, GHOST_FRAG), resources: { ...plate } });
    const quad = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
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
    this.flareBuffer = new Buffer({ data: this.flareData, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const on = (format: 'float32x2' | 'float32x3', word: number) =>
      ({ buffer: this.flareBuffer, format, stride: FLARE_WORDS * 4, offset: word * 4 });
    this.flareMesh = new Mesh({
      geometry: new Geometry({ attributes: { aPosition: on('float32x2', 0), aRel: on('float32x2', 2), aFrom: on('float32x3', 4), aBeam: on('float32x3', 7) } }),
      shader: new Shader({ glProgram: program('flare', FLARE_VERT, FLARE_FRAG), resources: { frame: this.frame } }),
    });
    this.flareMesh.blendMode = 'max';
    this.flareScene.addChild(this.flareMesh);
    // Two lamps on one patch of water light it once: the brighter wins.
    this.beamMesh.blendMode = 'max';
    this.beamScene.addChild(this.beamMesh);
    this.ghostScene.addChild(new Mesh({ geometry: quad, shader: this.ghostShader }));

    this.furniture = new Pen(this.penShader, 8192);
    this.wash = new Pen(this.penShader, 512);
    this.wash.mesh.blendMode = 'multiply';
    this.pen = new Pen(this.penShader, 8192);
    this.surroundShader = new Shader({ glProgram: program('surround', PEN_VERT, SURROUND_FRAG), resources: { ...plate } });
    this.surround = new Pen(this.surroundShader, 4096);
    this.swell = new Pen(this.surroundShader, 4096);
    this.top = new Pen(this.penShader, 1024);
    // Ships come in from under the frame; only what the keeper is handling lies over it.
    this.chartScene.addChild(
      new Mesh({ geometry: quad, shader: this.chartShader }), this.furniture.mesh, this.wash.mesh, this.pen.mesh,
      this.surround.mesh, this.swell.mesh, this.top.mesh, this.notes,
    );

    await loadGouge();
    this.resize(true);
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
    // The title is a picture, not a chart: it may run off the sheet on every side.
    this.resize(view.screen === 'title');
    if (this.width === 0 || this.height === 0) return;
    if (s.world !== this.world) this.load(s.world);
    // Names step aside for whatever has been built on them.
    const built = s.buildings.map((b) => `${b.cell.col},${b.cell.row}`).join(' ');
    if (built !== this.built) {
      this.built = built;
      this.stale = true;
    }
    if ((view.screen === 'title') !== this.bare) {
      this.bare = view.screen === 'title';
      this.stale = true;
    }
    if (this.stale) this.letter(s.buildings);

    const still = view.settings.reducedMotion;
    const run = view.paused ? 0 : Math.min(dt, 0.1);
    this.time += still ? 0 : run;
    this.sun(s, still, dt);
    this.sea(s, run, still);
    if (!still) this.roll += run * (Math.cos(s.def.currentDir) < -0.1 ? -7 : 7);

    const lit = s.night !== null && s.phase !== 'day';
    this.castBeams(lit ? s.night! : null, s.world, alpha, s.phase === 'day' && view.screen === 'play' ? preview(s, view, this.reach) : null);
    this.renderer.render({ container: this.beamScene, target: this.mask, clear: true, clearColor: [...CLEAR] });
    this.renderer.render({ container: this.flareScene, target: this.flare, clear: true, clearColor: [...CLEAR] });
    const keep = still || s.night !== this.night ? 0 : Math.exp(-run * view.speed * 3.0);
    if (s.night !== this.night) {
      this.night = s.night;
      this.effects.live = [];
      this.stamps.clear();
    }
    this.frame.uniforms.uKeep = keep;
    this.frame.uniforms.uPlan = s.phase === 'day' ? 1 : 0;
    this.frame.uniforms.uLight = view.settings.dimLight ? 0.8 : 1;
    const [from, to] = this.ghosts;
    this.ghostShader.resources.uGhost = from.source;
    this.renderer.render({ container: this.ghostScene, target: to, clear: true, clearColor: [...CLEAR] });
    this.ghosts = [to, from];
    this.chartShader.resources.uGhost = to.source;
    this.penShader.resources.uGhost = to.source;

    this.drawMarks(s, view, alpha, run);
    this.shocks(s);
    this.layOut(s);
    this.renderer.render({ container: this.chartScene });
  }

  // ── Setup ──────────────────────────────────────────────────────────────────
  private resize(cover: boolean): void {
    const w = this.mount.clientWidth;
    const h = this.mount.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === 0 || h === 0 || (w === this.width && h === this.height && dpr === this.dpr && cover === this.cover)) return;
    this.cover = cover;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.renderer.resize(w, h, dpr);
    this.mask.resize(w, h, Math.min(1.5, dpr));
    this.flare.resize(w, h, 1);
    for (const g of this.ghosts) g.resize(w, h, 0.5);
    const at = layChart(w, h, cover);
    const { s } = at;
    Object.assign(this.fit, at);
    const u = this.frame.uniforms;
    u.uSize = new Float32Array([w, h]);
    u.uView = new Float32Array([s, this.fit.x, this.fit.y, s * dpr]);
    this.stale = this.peaksStale = true;
  }

  private load(w: World): void {
    this.world = w;
    this.field = bakeField(w);
    this.fieldSource.resource = packField(this.field);
    this.fieldSource.update();
    drawFurniture(this.furniture, w, this.field);
    this.stale = this.peaksStale = true;
  }

  private letter(buildings: readonly Building[]): void {
    this.stale = false;
    if (this.peaksStale) {
      this.peaksStale = false;
      this.peaks.width = Math.round(this.width * this.dpr);
      this.peaks.height = Math.round(this.height * this.dpr);
      drawPeaks(this.peaks, this.world!, this.field, this.fit, this.dpr);
      const was = this.peaksSource;
      this.peaksSource = new CanvasSource({ resource: this.peaks, scaleMode: 'linear', autoGarbageCollect: false });
      this.chartShader.resources.uPeaks = this.peaksSource as TextureSource;
      was.destroy();
    }
    this.lettering.width = Math.round(this.width * this.dpr);
    this.lettering.height = Math.round(this.height * this.dpr);
    drawLettering(this.lettering, this.world!, this.field, this.fit, this.dpr, buildings, this.bare);
    const old = this.letteringSource;
    this.letteringSource = new CanvasSource({ resource: this.lettering, scaleMode: 'linear', autoGarbageCollect: false });
    this.chartShader.resources.uType = this.letteringSource as TextureSource;
    old.destroy();
  }

  /** The surround only changes with the window and the date; its sea keeps running. */
  private layOut(s: Readonly<Session>): void {
    const nights = s.map.endless ? 8 : s.map.nights.length;
    const phase = 0.18 + 0.82 * Math.min(1, ((s.nightIndex % nights) + 1) / nights);
    const v = { width: this.width, height: this.height, ...this.fit };
    const key = `${this.width} ${this.height} ${this.cover} ${phase}`;
    if (key !== this.sheet) {
      this.sheet = key;
      drawSurround(this.surround, v, phase);
    }
    drawSwell(this.swell, v, this.roll);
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

  private castBeams(n: Night | null, w: World, alpha: number, plan: Preview | null): void {
    let v = 0;
    const put = (x: number, y: number, rx: number, ry: number, half: number, range: number, glow: number): void => {
      if ((v + 1) * BEAM_WORDS > this.beamData.length) {
        const more = new Float32Array(this.beamData.length * 2);
        more.set(this.beamData);
        this.beamData = more;
      }
      this.beamData.set([x, y, rx, ry, half, range, glow], v++ * BEAM_WORDS);
    };
    let f = 0;
    /** Where a ray was stopped short, the ground that stopped it takes the light. */
    const climb = (x: number, y: number, c: number, s: number, p: readonly number[], half: number, range: number, glow: number): void => {
      const far = (i: number): number => Math.hypot(p[i]! - x, p[i + 1]! - y);
      for (let i = 0; i + 3 < p.length; i += 2) {
        const a = far(i);
        const b = far(i + 2);
        // The step from one ridge to the next, or past its shoulder, is not a slope.
        if (a > range * 0.999 || b > range * 0.999 || Math.abs(a - b) > 60) continue;
        if ((f + 6) * FLARE_WORDS > this.flareData.length) {
          const more = new Float32Array(this.flareData.length * 2);
          more.set(this.flareData);
          this.flareData = more;
        }
        const corner = (k: number, l: number, u: number): void => {
          const ux = (p[k]! - x) / l;
          const uy = (p[k + 1]! - y) / l;
          const d = l + u * CLIMB;
          this.flareData.set([x + ux * d, y + uy * d, (ux * c + uy * s) * d, (uy * c - ux * s) * d, -ux, -uy, u, half, range, glow], f++ * FLARE_WORDS);
        };
        corner(i, a, 0); corner(i + 2, b, 0); corner(i + 2, b, 1);
        corner(i, a, 0); corner(i + 2, b, 1); corner(i, a, 1);
      }
    };
    if (plan) {
      const o = plan.outline;
      for (let i = 0; i < o.length; i += 2) {
        const j = (i + 2) % o.length;
        put(plan.x, plan.y, 0, 0, 0, 1, -1);
        put(o[i]!, o[i + 1]!, 0, 0, 0, 1, -1);
        put(o[j]!, o[j + 1]!, 0, 0, 0, 1, -1);
      }
      for (const a of plan.beams) {
        const p = visibility(plan.x, plan.y, a, plan.halfArc, plan.range, w.occluders);
        const c = Math.cos(a);
        const s = Math.sin(a);
        climb(plan.x, plan.y, c, s, p, plan.halfArc, plan.range, 1);
        for (let i = 0; i + 3 < p.length; i += 2) {
          put(plan.x, plan.y, 0, 0, plan.halfArc, plan.range, 1);
          for (const k of [i, i + 2]) {
            const dx = p[k]! - plan.x;
            const dy = p[k + 1]! - plan.y;
            put(p[k]!, p[k + 1]!, dx * c + dy * s, dy * c - dx * s, plan.halfArc, plan.range, 1);
          }
        }
      }
    }
    for (const e of n?.emitters ?? []) {
      if (e.glow < 0.01) continue;
      const bearing = e.prevBearing + (e.bearing - e.prevBearing) * alpha;
      for (const a of beamAngles(bearing, e.beams)) {
        const p = visibility(e.x, e.y, a, e.halfArc + HALO, e.range * OVERSHOOT, w.occluders);
        const c = Math.cos(a);
        const s = Math.sin(a);
        climb(e.x, e.y, c, s, p, e.halfArc, e.range, e.glow);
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
    this.flareMesh.visible = f > 0;
    if (f > 0) this.flareBuffer.data = this.flareData.subarray(0, f * FLARE_WORDS);
  }

  /** Rescues, wrecks and arrivals ring out through the waves; a ship on the rocks keeps ringing. */
  private shocks(s: Readonly<Session>): void {
    const u = this.frame.uniforms;
    const a = u.uPulseA as Float32Array;
    const b = u.uPulseB as Float32Array;
    const tint = u.uPulseInk as Float32Array;
    a[3] = b[3] = 0;
    const e = [...this.effects.live].reverse().find((x) => x.type === 'home' || x.type === 'refloat' || x.type === 'foundered');
    if (e) {
      const t = e.age / LIFE[e.type]!;
      a.set([e.x, e.y, 40 + (e.type === 'home' ? 260 : 460) * (1 - (1 - t) ** 2), 1 - t]);
      tint[0] = e.type === 'home' ? 0 : e.type === 'refloat' ? 1 : 2;
    }
    const stuck = s.phase === 'night' && s.night?.ships.find((x) => x.state === 'aground');
    if (stuck) {
      const t = (s.night!.t * 0.55) % 1;
      b.set([stuck.x, stuck.y, 46 + 120 * t, 1.1 * (1 - t)]);
      tint[1] = 2;
    }
  }

  private drawMarks(s: Readonly<Session>, view: Readonly<View>, alpha: number, run: number): void {
    const { pen, top, world, field } = this;
    const w = world!;
    const n = s.night;
    const day = s.phase === 'day';
    const playing = view.screen === 'play';
    const moving = !view.settings.reducedMotion;
    this.share.length = 0;
    pen.begin();
    top.begin();

    this.wash.begin();
    if (day && playing) drawReaches(this.wash, pen, w, s, view, this.reach);
    this.wash.end();
    if (day && view.tool && playing) drawBuildDots(pen, w, s, view.tool);
    harbour(pen, w, field, this.time, !day);

    // The promise made by day stays on the chart until night has closed over it.
    const promise = day ? 1 : s.phase === 'dusk' ? Math.max(0, 1 - s.phaseT / DUSK_TIME) ** 0.5 : 0;
    drawLanes(pen, s, 1 - promise);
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
    drawBuildings(pen, top, field, s, view, (id) => {
      const e = n?.emitters.find((x) => x.id === id);
      return e ? { bearing: e.prevBearing + (e.bearing - e.prevBearing) * alpha, glow: e.glow } : null;
    });
    if (playing) {
      drawSelection(top, s, view, this.fit.s);
      // Off the chart there is nothing to refuse: the pointer is just over the picture.
      if (day && view.ghost?.quote.refusal !== 'chart') drawGhost(top, w, field, s, view, this.fit.s);
    }

    this.wakes.update(n && !day ? n : null);
    if (n && !day) drawShips(pen, w, n, this.wakes, alpha, moving);
    this.effects.draw(pen, run);
    if (n && s.phase === 'night' && playing && !view.paused) drawHand(top, w, n, view, this.time);
    pen.end();
    top.end();
    this.writeNotes(promise);
  }

  /** The few words that change: forecast shares and pay. */
  private writeNotes(promise: number): void {
    let i = 0;
    const size = Math.max(16, 25 * this.fit.s);
    const note = (text: string, fill: number, halo: number, alpha: number, big = 1): Text => {
      let t = this.notePool[i];
      if (!t) {
        t = new Text({ text, style: { fontFamily: GOUGE, fontSize: 17, padding: 10 } });
        t.anchor.set(0.5);
        this.notePool.push(t);
        this.notes.addChild(t);
      }
      i++;
      if (t.text !== text) t.text = text;
      if (t.style.fontSize !== size * big) t.style.fontSize = size * big;
      if (t.style.fill !== fill) {
        t.style.fill = fill;
        t.style.stroke = { color: halo, width: 8, join: 'round' };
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
      const t = note(`${m.share}%`, day ? 0xb92813 : HEX.nRed, day ? HEX.paper : HEX.nBlack, promise);
      const w = t.width;
      const covered = (y: number): number =>
        10 * placed.filter((p) => Math.abs(p.x - m.x) < (p.w + w) / 2 && Math.abs(p.y - y) < size).length +
        crosses.filter((c) => Math.abs(c.x - m.x) < w / 2 && Math.abs(c.y - y) < size / 2).length;
      const above = m.y - Math.max(42 * m.scale, clear);
      const below = m.y + Math.max(44 * m.scale, clear);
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
      const age = e.age / LIFE[e.type]!;
      const p = this.toScreen(e);
      // Stamped down hard, held, then gone.
      const big = (e.type === 'home' ? 2.1 : e.type === 'foundered' ? 2.6 : 1.9) * (1 + 0.7 * Math.max(0, 1 - e.age / 0.16));
      const fill = e.type === 'home' ? HEX.nPaper : e.type === 'refloat' ? HEX.nYellow : HEX.nRed;
      note(e.text, fill, HEX.nBlack, Math.min(1, 6 * (1 - age)), big)
        .position.set(Math.round(p.x), Math.round(Math.max(50, p.y - Math.max(70 * p.scale, clear) - 14 * p.scale * age)));
    }
    for (; i < this.notePool.length; i++) this.notePool[i]!.visible = false;
  }
}
