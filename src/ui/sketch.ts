// A small print of a coast, for the chart index and the route of a run. The sea is a drawing
// of the theme's; its CSS colours the rest.
import type { Session } from '../game/session';
import type { MapDef, Polygon, Vec2 } from '../game/types';
import { smoothPath } from '../game/geometry';
import { shineAmong } from '../game/light';
import { TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { outlinesOf } from '../game/world';
import { beamAngles, visibility } from '../render/beams';
import { svg } from './dom';
import { icon, sketchSea } from './dress';

const poly = (p: readonly Vec2[]): string => `M${p.map((q) => `${q.x.toFixed(0)} ${q.y.toFixed(0)}`).join('L')}`;
const outline = (ps: readonly Polygon[]): string => ps.map((p) => `${poly(p)}Z`).join('');

export function sketch(map: Pick<MapDef, 'land' | 'ridges' | 'meadows' | 'lanes' | 'reefs' | 'flip'>, cls = 'sketch'): SVGSVGElement {
  const { land, ridges } = outlinesOf(map);
  const el = svg(`0 0 ${WORLD_W} ${WORLD_H}`, `<g class="sea">${sketchSea()}</g><path class="land" d="${outline(land)}"/>`
    + '<g class="lights"></g>'
    + `<path class="ridge" d="${outline(ridges)}"/>`
    // From the harbour out, or the dashes of two that end alike fill each other's gaps.
    + map.lanes.map((l) => `<path class="lane" d="${poly([...smoothPath(l.points)].reverse())}"/>`).join('')
    + map.reefs.map((r) => `<circle class="reef" cx="${r.x}" cy="${r.y}" r="${r.r}"/>`).join(''), cls);
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  return el;
}

/** A slice of light from 0 0 along the x axis. */
const wedge = (half: number, reach: number): string => {
  const x = (Math.cos(half) * reach).toFixed(0);
  const y = (Math.sin(half) * reach).toFixed(0);
  return `M0 0L${x} -${y}A${reach} ${reach} 0 0 1 ${x} ${y}Z`;
};
const deg = (a: number): string => ((a * 360) / TAU).toFixed(1);
/** World units across, as drawn. */
const SIZE = { lamp: 150, mirror: 110, buoy: 120, field: 84 } as const;

/** The coast by night with everything that was built on it, its lamps still turning, and stopped by high ground as ever. */
export function keepsake({ map, buildings, def, world, rules }: Pick<Session, 'map' | 'buildings' | 'def' | 'world' | 'rules'>): SVGSVGElement {
  const el = sketch(map, 'sketch keepsake');
  el.querySelector('.lights')!.innerHTML = buildings.filter((b) => b.kind === 'lamp' || b.kind === 'mirror').map((b) => {
    const { beams, halfArc, range } = shineAmong(b, buildings, def, rules);
    const beam = beamAngles(b.facing, beams).map((a) => `<path d="${wedge(halfArc, range)}" transform="rotate(${deg(a)})"/>`).join('');
    const seen = visibility(b.x, b.y, 0, Math.PI, range, world.occluders).map((v) => v.toFixed(0)).join(' ');
    return `<clipPath id="seen-${b.id}"><polygon points="${seen}"/></clipPath><g clip-path="url(#seen-${b.id})">`
      + `<g transform="translate(${b.x} ${b.y})"><g${b.kind === 'lamp' ? ` class="turning${b.counter ? ' counter' : ''}"` : ''}>${beam}</g></g></g>`;
  }).join('');
  for (const b of [...buildings].sort((p, q) => p.y - q.y)) {
    const mark = icon(b.kind, 'mark');
    const d = SIZE[b.kind];
    // A tower stands on its foot, below where its light is.
    const top = b.kind === 'lamp' ? b.y - d * 0.28 : b.y - d / 2;
    for (const [k, v] of [['x', b.x - (b.kind === 'lamp' ? d * 0.375 : d / 2)], ['y', top], ['width', d], ['height', d]] as const) mark.setAttribute(k, v.toFixed(0));
    el.append(mark);
  }
  return el;
}
