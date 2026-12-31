// Linocut on the page: five inks cut into one block. The sea is a carved height that every
// light cuts to a different depth, and high ground is a carving that only the light on it changes.
import { Container, GlProgram, Mesh, RenderTexture, Shader, UniformGroup } from 'pixi.js';
import type { Night } from '../../game/night';
import type { Session } from '../../game/session';
import type { World } from '../../game/world';
import { beamAngles, isEmber, visibility } from '../../render/beams';
import type { Field } from '../../render/field';
import { PEN_VERT, QUAD_VERT } from '../../render/glsl';
import { Layer } from '../../render/Layer';
import { Names } from '../../render/names';
import { Pen } from '../../render/Pen';
import type { PlannedLight } from '../../render/plan';
import type { Bench, Marks, NoteStyle, Page, Print } from '../../render/print';
import { besideMark, isGreat, type Effect, type EffectKind, type Effects } from '../../render/sailing';
import { stature } from '../../render/fit';
import { BEAM_CORNER, FAINT, fan, Triangles } from '../../render/Triangles';
import { drawFurniture, drawLettering, drawPeaks, lettering as cutLetters } from './chart';
import * as day from './day';
import { BEAM_FRAG, BEAM_VERT, CHART_FRAG, FLARE_FRAG, FLARE_VERT, HALO, OVERSHOOT, PEN_FRAG, SURROUND_FRAG } from './glsl';
import { GOUGE } from './gouge';
import * as night from './night';
import { HEX } from './palette';
import { drawSurround, drawSwell, layChart, opening } from './surround';
import { buoy, CLOCK, clock, colza, DUE, due, feed, glow, harbour, HULL_LENGTH, jetty, lashing, lighthouse, mirror, TALLEST, track, wreck } from './symbols';

/** How far light climbs the near side of a range, in world units. */
const CLIMB = 190;

const program = (name: string, vertex: string, fragment: string): GlProgram =>
  GlProgram.from({ name: `linocut-${name}`, vertex, fragment, preferredFragmentPrecision: 'highp' });

const MARKS: Marks = {
  hulls: HULL_LENGTH, tallest: TALLEST, upright: true, clockSize: CLOCK, dueSize: () => DUE, effectLife: night.LIFE, effectWords: night.SHOUTS,
  reach: day.reach, earshot: day.earshot, spot: day.spot, risen: day.risen, forecast: day.forecast, unseen: day.unseen, due, rehearse: day.rehearse,
  turning: day.turning, pair: day.pair, horn: day.horn,
  brackets: day.brackets, handle: day.handle, refused: day.refused,
  track, jetty, field: colza, feed, glow, lighthouse, mirror, buoy, harbour,
  clock, rain: night.rain, lashing, minding: night.minding, lanes: night.lanes, wake: night.wake, course: night.course, drift: night.drift, ship: night.ship, boats: night.boats,
  hand: night.hand, wreck, effect: night.effect,
};

/** How large each word is cut. What the Great Ship does is the largest thing on the chart. */
const BIG: Readonly<Partial<Record<EffectKind, number>>> = { home: 2.1, foundered: 2.6, greatHome: 3, greatLost: 3.4 };
/** On a small chart there is less room for it. */
const bigOf = ({ type }: Effect, scale: number): number => (BIG[type] ?? 1.9) * (scale < 0.5 && isGreat(type) ? 0.8 : 1);
/** Above the ship it is about, or below where the panels along the top would hide it. */
const cry = (y: number, off: number): number => (y - off < 90 ? y + off : y - off);

const NOTES: NoteStyle = {
  type: { fontFamily: GOUGE, padding: 10, align: 'center' }, halo: 8,
  size: (scale) => Math.max(16, 25 * scale),
  shareDay: [0xb92813, HEX.paper], shareNight: [HEX.nRed, HEX.nBlack], wide: 0.57, cross: 26,
  // Stamped down hard, held, then gone.
  shout: (e, t, p, clear) => ({
    fill: e.type === 'home' ? HEX.nPaper : e.type === 'refloat' || e.type === 'greatHome' ? HEX.nYellow : HEX.nRed, halo: HEX.nBlack, alpha: Math.min(1, 6 * (1 - t)),
    big: bigOf(e, p.scale) * (1 + (e.still ? 0 : 0.7 * Math.max(0, 1 - e.age / 0.16))),
    y: isGreat(e.type) ? besideMark(p, e.y, night.GREAT[e.type] * stature(p.scale, TALLEST), e.text, NOTES.size(p.scale) * bigOf(e, p.scale))
      : cry(p.y, Math.max(70 * p.scale, clear) + 14 * p.scale * t),
  }),
};

/** What rings out through the waves: how far, and in which ink, as the shader counts them. */
const RINGS: Readonly<Partial<Record<EffectKind, readonly [far: number, ink: number]>>> = {
  home: [260, 0], refloat: [460, 1], foundered: [460, 2], greatHome: [760, 1], greatLost: [760, 2],
};

export function linocutPrint(bench: Bench): Print {
  const { frame, mask: uMask, ghost: uGhost } = bench;
  const plate = { frame, uMask, uGhost };
  const cuts = new UniformGroup({
    uPlan: { value: 0, type: 'f32' },
    uPulseA: { value: new Float32Array(4), type: 'vec4<f32>' },
    uPulseB: { value: new Float32Array(4), type: 'vec4<f32>' },
    uPulseInk: { value: new Float32Array(2), type: 'vec2<f32>' },
  });
  const frameOf = new UniformGroup({ uOpening: { value: new Float32Array(4), type: 'vec4<f32>' } });
  let page: Page | null = null;
  let coast: { w: World; f: Field } | null = null;
  let stale = true;
  let peaksStale = true;
  let rim = 0;
  const names = new Names(cutLetters());
  /** Behind the title the coast goes unnamed. */
  let bare = false;
  let roll = 0;
  let sheetKey = '';
  const reprint = (): void => { stale = peaksStale = true; };
  /** Names are placed for this coast at this size, before anything has been built. */
  const letter = (): void => {
    if (!coast || !page) return;
    const { w, f } = coast;
    names.lay(w, f, page.fit.s, rim, page.panels);
    names.keepOff = drawFurniture(furniture, w, f, names.all);
    reprint();
  };
  const lettering = new Layer(reprint);
  const peaks = new Layer(reprint);
  /** Light arriving on high ground, by the side it comes from. */
  const flare = RenderTexture.create({ width: 8, height: 8, dynamic: true, scaleMode: 'linear' });

  const beams = new Triangles(new Shader({ glProgram: program('beam', BEAM_VERT, BEAM_FRAG), resources: { frame } }), BEAM_CORNER, 4096);
  const climbs = new Triangles(
    new Shader({ glProgram: program('flare', FLARE_VERT, FLARE_FRAG), resources: { frame } }), { aPosition: 2, aRel: 2, aFrom: 3, aBeam: 3 }, 1024,
  );
  const block = new Shader({
    glProgram: program('page', QUAD_VERT, CHART_FRAG),
    resources: { ...plate, cuts, uField: bench.field, uNoise: bench.noise, uType: lettering.source, uPeaks: peaks.source, uFlare: flare.source },
  });
  lettering.use = (t) => { block.resources.uType = t; };
  peaks.use = (t) => { block.resources.uPeaks = t; };
  const ink = new Shader({ glProgram: program('pen', PEN_VERT, PEN_FRAG), resources: plate });
  const around = new Shader({ glProgram: program('surround', PEN_VERT, SURROUND_FRAG), resources: { ...plate, window: frameOf } });
  const furniture = new Pen(ink, 8192);
  const wash = new Pen(ink, 512);
  wash.mesh.blendMode = 'multiply';
  const pen = new Pen(ink, 8192);
  /** The sheet round the chart, and the little that may lie across both. */
  const surround = new Pen(around, 4096);
  const swell = new Pen(around, 4096);
  const top = new Pen(ink, 1024);

  const light = new Container();
  light.addChild(beams.mesh);
  const uphill = new Container();
  uphill.addChild(climbs.mesh);
  const scene = new Container();
  const sheet = new Mesh({ geometry: bench.quad, shader: block });
  // It covers everything under it, so nothing is mixed.
  sheet.blendMode = 'none';
  // Ships come in from under the frame; only what the keeper is handling lies over it.
  scene.addChild(sheet, furniture.mesh, wash.mesh, pen.mesh, surround.mesh, swell.mesh, top.mesh);

  /** Where a ray was stopped short, the ground that stopped it takes the light. */
  function climb(x: number, y: number, axis: number, p: readonly number[], half: number, range: number, glow: number): void {
    const c = Math.cos(axis);
    const s = Math.sin(axis);
    const far = (i: number): number => Math.hypot(p[i]! - x, p[i + 1]! - y);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = far(i);
      const b = far(i + 2);
      // The step from one ridge to the next, or past its shoulder, is not a slope.
      if (a > range * 0.999 || b > range * 0.999 || Math.abs(a - b) > 60) continue;
      const corner = (k: number, l: number, u: number): void => {
        const ux = (p[k]! - x) / l;
        const uy = (p[k + 1]! - y) / l;
        const d = l + u * CLIMB;
        climbs.corner(x + ux * d, y + uy * d, (ux * c + uy * s) * d, (uy * c - ux * s) * d, -ux, -uy, u, half, range, glow);
      };
      corner(i, a, 0); corner(i + 2, b, 0); corner(i + 2, b, 1);
      corner(i, a, 0); corner(i + 2, b, 1); corner(i, a, 1);
    }
  }

  /** By day the lamp in hand is cut into the chart as it will be cut into the night. */
  function castPlan(w: World, plan: PlannedLight): void {
    const { x, y, outline: o, halfArc, range } = plan;
    for (let i = 0; i < o.length; i += 2) {
      const j = (i + 2) % o.length;
      beams.corner(x, y, 0, 0, 0, 1, -1);
      beams.corner(o[i]!, o[i + 1]!, 0, 0, 0, 1, -1);
      beams.corner(o[j]!, o[j + 1]!, 0, 0, 0, 1, -1);
    }
    for (const a of plan.bearings) {
      const p = visibility(x, y, a, halfArc, range, w.occluders);
      climb(x, y, a, p, halfArc, range, 1);
      fan(beams, x, y, a, p, halfArc, range, 1);
    }
  }

  function castLamps(w: World, n: Night, alpha: number): void {
    for (const e of n.emitters) {
      if (e.glow < 0.01) continue;
      const bearing = e.prevBearing + (e.bearing - e.prevBearing) * alpha;
      for (const a of beamAngles(bearing, e.beams)) {
        const p = visibility(e.x, e.y, a, e.halfArc + HALO, e.range * OVERSHOOT, w.occluders);
        const ember = isEmber(e, n.rules);
        if (!ember) climb(e.x, e.y, a, p, e.halfArc, e.range, e.glow);
        fan(beams, e.x, e.y, a, p, e.halfArc, e.range, e.glow + (ember ? FAINT : 0));
      }
    }
  }

  /** Rescues, wrecks and arrivals ring out through the waves; a ship on the rocks keeps ringing. */
  function shocks(s: Readonly<Session>, effects: Effects): void {
    const a = cuts.uniforms.uPulseA as Float32Array;
    const b = cuts.uniforms.uPulseB as Float32Array;
    const tint = cuts.uniforms.uPulseInk as Float32Array;
    a[3] = b[3] = 0;
    const recent = [...effects.live].reverse();
    const great = recent.find((x) => isGreat(x.type));
    const e = great && !great.still ? great : recent.find((x) => x !== great && RINGS[x.type] !== undefined);
    if (e) {
      const t = effects.progress(e);
      const [far, colour] = RINGS[e.type]!;
      a.set([e.x, e.y, 40 + far * (1 - (1 - t) ** 2), 1 - t]);
      tint[0] = colour;
    }
    const stuck = s.phase === 'night' && s.night?.ships.find((x) => x.state === 'aground' && !x.flat);
    if (stuck) {
      const t = (s.night!.t * 0.55) % 1;
      b.set([stuck.x, stuck.y, 46 + 120 * t, 1.1 * (1 - t)]);
      tint[1] = 2;
    }
  }

  return {
    ground: HEX.nBlack, fade: 3, marks: MARKS, notes: NOTES,
    get names() { return names.all; },
    get rose() { return names.keepOff; },
    get rim() { return rim; },
    light, scene, wash, pen, top, remembering: [block, ink],
    fit: layChart,
    load(w, f) {
      coast = { w, f };
      letter();
    },
    lay(next) {
      page = next;
      const open = opening(next);
      frameOf.uniforms.uOpening = new Float32Array(open);
      rim = Math.max(open[0], open[1]);
      flare.resize(next.width, next.height, 1);
      reprint();
      letter();
    },
    prepare(s, view) {
      if (!page || !coast) return;
      if (names.settle(s)) stale = true;
      const titled = view.screen === 'title';
      if (titled !== bare) stale = true;
      bare = titled;
      if (!stale) return;
      const { w, f } = coast;
      const to = page;
      if (peaksStale) peaks.draw(to, (canvas) => drawPeaks(canvas, w, f, to));
      lettering.draw(to, (canvas) => drawLettering(canvas, w, f, to, bare ? [] : names.all));
      stale = peaksStale = false;
    },
    cast(w, lit, plan, { alpha }) {
      cuts.uniforms.uPlan = lit ? 0 : 1;
      beams.begin();
      climbs.begin();
      if (plan) castPlan(w, plan);
      if (lit) castLamps(w, lit, alpha);
      beams.end();
      climbs.end();
    },
    extra(renderer) {
      renderer.render({ container: uphill, target: flare, clear: true, clearColor: [0, 0, 0, 0] });
    },
    finish(s, effects, { run, still }) {
      if (!page) return;
      if (!still) roll += run * ((frame.uniforms.uTide as Float32Array)[0]! < -0.1 ? -7 : 7);
      shocks(s, effects);
      // The surround only changes with the window and the date; its sea keeps running.
      const nights = s.map.endless ? 8 : s.map.nights.length;
      const phase = 0.18 + 0.82 * Math.min(1, ((s.nightIndex % nights) + 1) / nights);
      const key = `${page.width} ${page.height} ${bare} ${phase}`;
      if (key !== sheetKey) {
        sheetKey = key;
        drawSurround(surround, page, phase);
      }
      drawSwell(swell, page, roll);
    },
    reprint,
    destroy() {
      beams.destroy();
      climbs.destroy();
      for (const p of [furniture, wash, pen, surround, swell, top]) p.destroy();
      sheet.destroy();
      for (const s of [block, ink, around]) s.destroy();
      lettering.destroy();
      peaks.destroy();
      flare.destroy(true);
      light.destroy();
      uphill.destroy();
      scene.destroy();
    },
  };
}
