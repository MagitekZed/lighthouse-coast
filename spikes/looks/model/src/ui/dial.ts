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
  `<path d="M0 0L${at(a - TAU / 16, 11)}L${at(a, r)}Z" class="petal"/><path d="M0 0L${at(a + TAU / 16, 11)}L${at(a, r)}Z" class="petal-line"/>`;

const FACE = `
  <defs><linearGradient id="lc-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset=".28" stop-color="#c8913c"/><stop offset=".5" stop-color="#7b4e19"/><stop offset=".7" stop-color="#ecc06a"/><stop offset="1" stop-color="#8b5a1e"/></linearGradient>
  <radialGradient id="lc-glass" cx=".35" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <circle r="80" class="paper-disc"/><circle r="80" class="bezel"/><circle r="84.6" class="bezel-edge"/><circle r="75.4" class="bezel-edge"/><circle r="75" class="glass"/><circle r="64" class="hair"/>
  ${[1, 3, 5, 7].map((k) => petal((k * TAU) / 8, 24)).join('')}${[0, 2, 4, 6].map((k) => petal((k * TAU) / 8, 34)).join('')}
  ${Array.from({ length: 32 }, (_, k) => spoke((k * TAU) / 32, k % 4 === 0 ? 56 : 60, 64, 'grad')).join('')}
  <g class="arrivals"></g><circle r="70" class="through" pathLength="1" transform="rotate(-90)"/>
  <g class="lamps"></g>
  <g class="hand"><path d="M0 9V-54"/><path d="M0 -62L4.5 -50H-4.5Z" class="tip"/><circle r="4" class="tip"/></g>`;

/** Lamps that point the same way stack inwards, so lamps in step are seen to clash. */
function lampTicks(lamps: readonly Building[], marked: number | null): string {
  const taken: number[] = [];
  return lamps.flatMap((b) => Array.from({ length: LENS[b.lens].beams }, (_, k) => {
    const a = b.facing + (k * TAU) / LENS[b.lens].beams;
    const depth = taken.filter((t) => Math.abs(angleDiff(a, t)) < 0.09).length;
    taken.push(a);
    const r = 62 - depth * 10;
    return spoke(a, r - (b.id === marked ? 22 : 14), r, `lamp${b.fuelled ? '' : ' dark'}`);
  })).join('');
}

export function createDial(): Part {
  const el = svg('-86 -86 172 172', FACE, 'dial');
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
      marks = n ? n.arrivals.map((a) => spoke((a.t / last) * TAU * 0.97 - TAU / 4, 66.5, 73.5)).join('') : '';
      drawArrivals(n?.arrivals ?? null);
      setThrough(`${n ? (Math.min(1, n.t / last) * 0.97).toFixed(3) : 0} 2`);

      label(n
        ? `Watch dial. ${n.entered} of ${plural(n.arrivals.length, 'ship')} have come in sight.`
        : all.length === 0 ? 'Watch dial. No lamps yet.'
          : `Watch dial. At nightfall the lamps point ${all.map((b) => compass(b.facing)).join(', ')}.`);
    },
  };
}
