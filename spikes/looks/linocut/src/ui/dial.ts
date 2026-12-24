// The watch dial: a compass-rose clock. Its hand turns once a bar with every lamp, and
// each lamp is a magenta tick at its bearing at nightfall, so opposite ticks share the work.
import type { Building } from '../game/types';
import { LENS, OMEGA, TAU } from '../game/tuning';
import { angleDiff } from '../game/geometry';
import { attr, differ, svg, type Part } from './dom';
import { compass, plural } from './words';

const at = (a: number, r: number): string => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
const spoke = (a: number, r0: number, r1: number, cls = ''): string => `<path class="${cls}" d="M${at(a, r0)}L${at(a, r1)}"/>`;

const petal = (a: number, r: number): string =>
  `<path d="M0 0L${at(a - TAU / 16, 13)}L${at(a, r)}Z" class="petal"/><path d="M0 0L${at(a + TAU / 16, 13)}L${at(a, r)}Z" class="petal-line"/>`;
const wedge = (a: number, r0: number, r1: number, half: number): string =>
  `<path class="grad" d="M${at(a, r0)}L${at(a - half, r1)}L${at(a + half, r1)}Z"/>`;
/** A circle as a knife leaves it: many short flats. */
const flats = (r: number, seed: number, cls: string, dx = 0, dy = 0): string => `<path class="${cls}" d="M${Array.from({ length: 30 }, (_, k) => {
  const q = r + Math.sin(k * 12.9 + seed) * 0.9;
  const a = (k / 30) * TAU;
  return `${(Math.cos(a) * q + dx).toFixed(1)} ${(Math.sin(a) * q + dy).toFixed(1)}`;
}).join('L')}Z"/>`;

const FACE = `
  ${flats(78, 1, 'slip', 4, 4)}${flats(78, 2, 'rim')}<circle r="71" class="through" pathLength="1" transform="rotate(-90)"/><g class="arrivals"></g>${flats(64, 3, 'paper-disc')}
  ${Array.from({ length: 16 }, (_, k) => wedge((k * TAU) / 16, k % 2 === 0 ? 47 : 53, 60, 0.035)).join('')}
  ${[1, 3, 5, 7].map((k) => petal((k * TAU) / 8, 27)).join('')}${[0, 2, 4, 6].map((k) => petal((k * TAU) / 8, 40)).join('')}
  <g class="lamps"></g>
  <g class="hand"><path d="M-4 14L-3 -36L-10 -36L0 -61L10 -36L3 -36L4 14Z"/><circle r="6"/></g>`;

/** Lamps that point the same way stack inwards, so lamps in step are seen to clash. */
function lampTicks(lamps: readonly Building[], marked: number | null): string {
  const taken: number[] = [];
  return lamps.flatMap((b) => Array.from({ length: LENS[b.lens].beams }, (_, k) => {
    const a = b.facing + (k * TAU) / LENS[b.lens].beams;
    const depth = taken.filter((t) => Math.abs(angleDiff(a, t)) < 0.09).length;
    taken.push(a);
    const r = 64 - depth * 12;
    return spoke(a, r - (b.id === marked ? 24 : 16), r, `lamp${b.fuelled ? '' : ' dark'}`);
  })).join('');
}

export function createDial(): Part {
  const el = svg('-80 -80 160 160', FACE, 'dial');
  el.removeAttribute('aria-hidden');
  el.setAttribute('role', 'img');
  const q = (s: string): SVGElement => el.querySelector<SVGElement>(s)!;
  const lamps = q('.lamps');
  const arrivals = q('.arrivals');

  const turnHand = attr(q('.hand'), 'transform');
  const setThrough = attr(q('.through'), 'stroke-dasharray');
  const label = attr(el, 'aria-label');
  let ticks = '';
  const drawLamps = differ<string>(() => { lamps.innerHTML = ticks; });
  let marks = '';
  const drawArrivals = differ<unknown>(() => { arrivals.innerHTML = marks; });

  return {
    el,
    update(s, view) {
      const n = s.phase === 'day' ? null : s.night;
      const turn = ((n ? n.t : s.clock) * OMEGA * 180) / Math.PI;
      const step = view.settings.reducedMotion ? 45 : 0.5;
      turnHand(`rotate(${(Math.floor(turn / step) * step) % 360})`);

      const all = s.buildings.filter((b) => b.kind === 'lamp');
      const marked = view.selected ?? view.hover;
      ticks = lampTicks(all, marked);
      drawLamps(ticks);

      const last = n?.arrivals[n.arrivals.length - 1]?.t ?? 1;
      marks = n ? n.arrivals.map((a) => spoke((a.t / last) * TAU * 0.97 - TAU / 4, 65, 77)).join('') : '';
      drawArrivals(n?.arrivals ?? null);
      setThrough(`${n ? (Math.min(1, n.t / last) * 0.97).toFixed(3) : 0} 2`);

      label(n
        ? `Watch dial. ${n.entered} of ${plural(n.arrivals.length, 'ship')} have come in sight.`
        : all.length === 0 ? 'Watch dial. No lamps yet.'
          : `Watch dial. At nightfall the lamps point ${all.map((b) => compass(b.facing)).join(', ')}.`);
    },
  };
}
