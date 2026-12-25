// The watch dial: a compass-rose clock. Its hand turns once a bar with every lamp, and
// each lamp is a tick at its bearing at nightfall, so opposite ticks share the work. One that turns
// against the clock has a barb on its tick, pointing the way it goes.
import type { Building } from '../game/types';
import { LENS, OMEGA, TAU } from '../game/tuning';
import { angleDiff } from '../game/geometry';
import { attr, differ, svg, type Part } from './dom';
import { onDress, type Dress } from './dress';
import { compass, plural } from './words';

export const at = (a: number, r: number): string => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
export const spoke = (a: number, r0: number, r1: number, cls = ''): string => `<path class="${cls}" d="M${at(a, r0)}L${at(a, r1)}"/>`;

/** How far round the barb runs, radians. */
const BARB = 0.4;
const barb = (a: number, r: number, cls: string): string => `<path class="${cls}" d="M${at(a, r)}A${r} ${r} 0 0 0 ${at(a - BARB, r)}"/>`;

/** Lamps that point the same way stack inwards, so lamps in step are seen to clash. */
function lampTicks(lamps: readonly Building[], marked: number | null, { end, step, length, marked: long }: Dress['dial']['lamp']): string {
  const taken: number[] = [];
  return lamps.flatMap((b) => Array.from({ length: LENS[b.lens].beams }, (_, k) => {
    const a = b.facing + (k * TAU) / LENS[b.lens].beams;
    const depth = taken.filter((t) => Math.abs(angleDiff(a, t)) < 0.09).length;
    taken.push(a);
    const r = end - depth * step;
    const cls = `lamp${b.fuelled ? '' : ' dark'}`;
    const from = r - (b.id === marked ? long : length);
    return spoke(a, from, r, cls) + (b.counter ? barb(a, from, `${cls} barb`) : '');
  })).join('');
}

/** What this frame's dial shows, written only where it changed. */
function hands(el: SVGSVGElement): { turn: (v: string) => void; through: (v: string) => void; lamps: (v: string) => void; arrivals: (v: string) => void } {
  const q = (s: string): SVGElement => el.querySelector<SVGElement>(s)!;
  const into = (g: SVGElement): ((v: string) => void) => differ((v) => { g.innerHTML = v; });
  return { turn: attr(q('.hand'), 'transform'), through: attr(q('.through'), 'stroke-dasharray'), lamps: into(q('.lamps')), arrivals: into(q('.arrivals')) };
}

export function createDial(): Part {
  const el = svg('-80 -80 160 160', '', 'dial');
  el.removeAttribute('aria-hidden');
  el.setAttribute('role', 'img');
  const label = attr(el, 'aria-label');
  let dial!: Dress['dial'];
  let set!: ReturnType<typeof hands>;
  onDress((d) => {
    dial = d.dial;
    el.innerHTML = dial.face;
    set = hands(el);
  });
  return {
    el,
    update(s, view) {
      const n = s.phase === 'day' ? null : s.night;
      const turn = ((n ? n.t : s.clock) * OMEGA * 180) / Math.PI;
      const step = view.settings.reducedMotion ? 45 : 0.5;
      set.turn(`rotate(${(Math.floor(turn / step) * step) % 360})`);

      const all = s.buildings.filter((b) => b.kind === 'lamp');
      const marked = view.selected ?? view.hover;
      set.lamps(lampTicks(all, marked, dial.lamp));

      const last = n?.arrivals[n.arrivals.length - 1]?.t ?? 1;
      set.arrivals(n ? n.arrivals.map((a) => spoke((a.t / last) * TAU * 0.97 - TAU / 4, ...dial.arrival)).join('') : '');
      set.through(`${n ? (Math.min(1, n.t / last) * 0.97).toFixed(3) : 0} 2`);

      label(n
        ? `Watch dial. ${n.entered} of ${plural(n.arrivals.length, 'ship')} have come in sight.`
        : all.length === 0 ? 'Watch dial. No lamps yet.'
          : `Watch dial. At nightfall the lamps point ${all.map((b) => `${compass(b.facing)}${b.counter ? ' (turning against the clock)' : ''}`).join(', ')}.`);
    },
  };
}
