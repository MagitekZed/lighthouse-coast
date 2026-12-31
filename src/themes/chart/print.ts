// The Sea Chart on the page: a real Admiralty-style chart, overprinted at night in deep teal
// ink. A lamp does not glow, it cuts the night plate away.
import { Container, GlProgram, Mesh, Shader } from 'pixi.js';
import { beamAngles, isEmber, stops, visibility } from '../../render/beams';
import { fitChart, phoneRest, stature } from '../../render/fit';
import { besideMark, isGreat } from '../../render/sailing';
import type { Field } from '../../render/field';
import { PEN_VERT, QUAD_VERT } from '../../render/glsl';
import { Layer } from '../../render/Layer';
import { Names } from '../../render/names';
import { Pen } from '../../render/Pen';
import type { Bench, Marks, NoteStyle, Page, Print } from '../../render/print';
import { BEAM_CORNER, FAINT, fan, Triangles } from '../../render/Triangles';
import type { World } from '../../game/world';
import { drawFurniture, drawLettering, lettering as setLetters } from './chart';
import * as day from './day';
import { BEAM_FRAG, BEAM_VERT, CHART_FRAG, PEN_FRAG } from './glsl';
import * as night from './night';
import { HEX } from './palette';
import { buoy, CLOCK, clock, colza, due, dueSize, feed, harbour, HULL_LENGTH, jetty, lashing, lighthouse, mirror, TALLEST, track, wreck } from './symbols';

const program = (name: string, vertex: string, fragment: string): GlProgram =>
  GlProgram.from({ name: `chart-${name}`, vertex, fragment, preferredFragmentPrecision: 'highp' });

const MARKS: Marks = {
  hulls: HULL_LENGTH, tallest: TALLEST, upright: false, clockSize: CLOCK, dueSize, effectLife: night.LIFE, effectWords: night.WORDS,
  reach: day.reach, earshot: day.earshot, spot: day.spot, risen: day.risen, forecast: day.forecast, unseen: day.unseen, due, rehearse: day.rehearse,
  turning: day.turning, pair: day.pair, horn: day.horn,
  brackets: day.brackets, handle: day.handle, refused: day.refused,
  track, jetty, field: colza, feed, lighthouse, mirror, buoy, harbour,
  // The flare on a tower is light enough, by night as by day.
  glow: () => {},
  clock, rain: night.rain, lashing, minding: night.minding, lanes: night.lanes, wake: night.wake, course: night.course, drift: night.drift, ship: night.ship, boats: night.boats,
  hand: night.hand, wreck, effect: night.effect,
};

const NOTES: NoteStyle = {
  type: { fontFamily: 'Alegreya Sans', fontWeight: '500', align: 'center' }, halo: 4,
  size: (scale) => Math.max(12.5, 17 * scale),
  shareDay: [HEX.danger, HEX.paper], shareNight: [HEX.nDanger, HEX.nDeep], wide: 0.56, cross: 13,
  shout: (e, t, p, clear) => {
    const great = isGreat(e.type);
    const k = stature(p.scale, TALLEST);
    return {
      fill: e.type === 'greatLost' ? HEX.nDanger : HEX.nPaper, halo: HEX.nLand, alpha: Math.min(1, 3 * (1 - t)), big: great ? 1.6 : 1,
      y: great ? besideMark(p, e.y, e.type === 'greatHome' ? night.GREAT.greatHome * night.roseSize(k) : night.GREAT.greatLost * k, e.text, NOTES.size(p.scale) * 1.6)
        : p.y - Math.max(34 * p.scale, clear) - 16 * p.scale * t,
    };
  },
};

export function chartPrint(bench: Bench): Print {
  const { frame, mask: uMask, ghost: uGhost } = bench;
  const plate = { frame, uMask, uGhost };
  let page: Page | null = null;
  let coast: { w: World; f: Field } | null = null;
  let stale = true;
  const names = new Names(setLetters());
  const lettering = new Layer(() => { stale = true; });

  const beams = new Triangles(new Shader({ glProgram: program('beam', BEAM_VERT, BEAM_FRAG), resources: { frame } }), BEAM_CORNER, 4096);
  const paper = new Shader({
    glProgram: program('page', QUAD_VERT, CHART_FRAG),
    resources: { ...plate, uField: bench.field, uNoise: bench.noise, uType: lettering.source },
  });
  lettering.use = (t) => { paper.resources.uType = t; };
  const ink = new Shader({ glProgram: program('pen', PEN_VERT, PEN_FRAG), resources: plate });
  const furniture = new Pen(ink, 8192);
  const wash = new Pen(ink, 512);
  wash.mesh.blendMode = 'multiply';
  const pen = new Pen(ink, 8192);

  /** Names are placed for this coast at this size, before anything has been built. */
  const letter = (): void => {
    stale = true;
    if (!coast || !page) return;
    const { w, f } = coast;
    names.lay(w, f, page.fit.s, 0, page.panels);
    names.keepOff = drawFurniture(furniture, w, f, names.all);
  };

  const light = new Container();
  light.addChild(beams.mesh);
  const scene = new Container();
  const sheet = new Mesh({ geometry: bench.quad, shader: paper });
  // It covers everything under it, so nothing is mixed.
  sheet.blendMode = 'none';
  scene.addChild(sheet, furniture.mesh, wash.mesh, pen.mesh);

  return {
    ground: HEX.nDeep, fade: 3.2, marks: MARKS, notes: NOTES,
    get names() { return names.all; }, get rose() { return names.keepOff; }, rim: 0,
    light, scene, wash, pen, top: pen, remembering: [paper, ink],
    fit: (width, height) => fitChart(width, height, phoneRest(width, height, 0.5)),
    load(w, f) {
      coast = { w, f };
      letter();
    },
    lay(next) {
      page = next;
      letter();
    },
    prepare(s) {
      if (!page || !coast) return;
      if (names.settle(s)) stale = true;
      if (!stale) return;
      stale = false;
      const { w, f } = coast;
      const to = page;
      lettering.draw(to, (canvas) => drawLettering(canvas, w, f, to, names.all, names.keepOff));
    },
    cast(w, lit, _plan, { alpha }) {
      beams.begin();
      for (const e of lit?.emitters ?? []) {
        if (e.glow < 0.01) continue;
        const glow = e.glow + (isEmber(e, lit!.rules) ? FAINT : 0);
        const bearing = e.prevBearing + (e.bearing - e.prevBearing) * alpha;
        for (const a of beamAngles(bearing, e.beams)) {
          fan(beams, e.x, e.y, a, visibility(e.x, e.y, a, e.halfArc, e.range, stops(e.range, w.occluders)), e.halfArc, e.range, glow);
        }
      }
      beams.end();
    },
    reprint() { stale = true; },
    destroy() {
      beams.destroy();
      for (const p of [furniture, wash, pen]) p.destroy();
      sheet.destroy();
      for (const s of [paper, ink]) s.destroy();
      lettering.destroy();
      light.destroy();
      scene.destroy();
    },
  };
}
