// The title: a lighthouse whose beam is the sheet the name is printed on. Drawn on a
// picture 900 tall, with its right-hand edge on the right of the window.
import { letters } from './gouge';

const LAMP = { x: 1262, y: 236 };
const pathOf = (loops: readonly (readonly [number, number])[][]): string =>
  loops.map((l) => `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`).join('');

/** The beam leaves the lamp through a gap this far above and below it, and meets the left edge of the sheet this far. */
const BEAM = { from: LAMP.x - 30, up: 26, down: 34, farUp: 232, farDown: 420 };
const beamEnd = (wide: number): number => -60 - wide;

/** The title is cut into a beam: every letter shrinks toward the lantern it is lit from. */
function billing(wide: number): string {
  const left = 34 - wide;
  const right = 1092;
  const apex = LAMP.x + 120;
  // The feet of the lower word run along the beam's own edge, with room for their shadow.
  const slope = (BEAM.farDown - BEAM.down) / (BEAM.from - beamEnd(wide));
  const foot = (x: number): number => BEAM.down + slope * (BEAM.from - x) - 18;
  // Where each line starts and ends, as shares of the way from the heads of the upper word to those feet.
  const lines = [['LIGHTHOUSE', 0, 0.473], ['COAST', 0.516, 1]] as const;
  return lines.map(([word, top, base]) => {
    const set = letters(word);
    const run = set.reduce((n, g) => n + g.width, 0);
    // Stepping along by a share of the height left keeps every letter in proportion.
    const k = Math.log((apex - left) / (apex - right)) / run;
    let at = 0;
    return set.map((g) => {
      const p = pathOf(g.loops.map((l) => l.map(([x, y]) => {
        const far = (apex - left) * Math.exp(-k * (at + x));
        const head = (-186 * far) / (apex - left);
        const down = base + ((top - base) * y) / 14;
        return [apex - far, LAMP.y + head + (foot(apex - far) - head) * down] as [number, number];
      })));
      at += g.width;
      return p;
    }).join('');
  }).join('');
}

const wild = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
const cutAt = (a: number, r0: number, r1: number, w: number, ox = LAMP.x, oy = LAMP.y): string => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const p = (r: number, o: number): string => `${(ox + c * r - s * o).toFixed(1)} ${(oy + s * r + c * o).toFixed(1)}`;
  return `M${p(r1, 0)}L${p(r0 + (r1 - r0) * 0.6, w * 0.4)}L${p(r0 + (r1 - r0) * 0.22, w / 2)}L${p(r0, 0)}L${p(r0 + (r1 - r0) * 0.22, -w / 2)}L${p(r0 + (r1 - r0) * 0.6, -w * 0.4)}Z`;
};

/** `wide` is how much further than 16:10 the window runs, in units of the picture: the beam and its words reach that far. */
export function poster(wide: number): string {
  const { x, y } = LAMP;
  const reach = 1 + wide / 1440;
  const wedge = (grow: number): string => `M${BEAM.from} ${y - BEAM.up - grow}L${beamEnd(wide)} ${y - BEAM.farUp - grow}L${beamEnd(wide)} ${y + BEAM.farDown + grow}L${BEAM.from} ${y + BEAM.down + grow}Z`;
  const halo = (seed: number): string => Array.from({ length: 74 }, (_, i) => {
    const a = (i / 74) * Math.PI * 2 + 0.02;
    // Nothing in the way of the beam itself, and shorter toward the sea.
    const toBeam = Math.abs(Math.PI - a);
    if (toBeam < 0.36 && a > Math.PI ? toBeam < 0.2 : toBeam < 0.36) return '';
    return cutAt(a, 78, 120 + 250 * wild(i * 3 + seed) ** 1.5, 9 + 5 * wild(i));
  }).join('');
  const hot = (seed: number): string => Array.from({ length: 34 }, (_, i) => {
    const a = Math.PI + (0.165 - (i / 33) * 0.475) / reach;
    return cutAt(a, (330 + 700 * wild(i + seed)) * reach, 1500 * reach, 5 + 15 * wild(i * 7 + seed));
  }).join('');
  const tower = `M${x - 46} ${y + 62}L${x + 46} ${y + 62}L${x + 88} 850L${x - 88} 850Z`;
  const half = (v: number): number => 46 + (42 * (v - y - 62)) / (850 - y - 62);
  const band = (a: number, b: number): string => `M${x - half(a)} ${a + 9}L${x + half(a)} ${a - 9}L${x + half(b)} ${b - 9}L${x - half(b)} ${b + 9}Z`;
  const shade = Array.from({ length: 34 }, (_, i) => {
    const v = y + 84 + i * 15.5;
    const w = half(v);
    return `M${x + w + 2} ${v - 5}L${x + w + 2} ${v + 7}L${x + w - 18 - 34 * wild(i + 2)} ${v + 2}Z`;
  }).join('');
  const rock = `M1010 900L1052 846L1098 858L1130 812L1180 826L1216 796L1300 806L1352 788L1392 822L1460 800L1460 2600L850 2600L880 1700L940 1420L918 1290L978 1130L960 1010Z`;
  const chips = Array.from({ length: 46 }, (_, i) => cutAt(-0.5 + 0.9 * wild(i), 0, 26 + 40 * wild(i + 9), 7 + 5 * wild(i + 5), 1060 + 380 * wild(i * 5), 846 + 60 * wild(i * 11))).join('')
    // On a tall sheet the rock goes on down into the sea.
    + Array.from({ length: 190 }, (_, i) => {
      const v = 905 + 900 * wild(i * 5 + 2);
      return cutAt(1.2 + 0.7 * wild(i), 0, 30 + 50 * wild(i + 9), 7 + 6 * wild(i + 5), 1040 - (v - 960) * 0.12 + (400 + (v - 960) * 0.12) * wild(i * 3), v);
    }).join('');
  const nicks = Array.from({ length: 60 }, (_, i) => cutAt(Math.PI + (0.1 - 0.4 * wild(i * 3)) / reach, 200 + 1000 * reach * wild(i * 13), 246 + 1000 * reach * wild(i * 13) + 30 * wild(i), 5)).join('');
  const word = billing(wide);
  return `<clipPath id="lc-sheet"><path d="${wedge(0)}"/></clipPath><clipPath id="lc-tower"><path d="${tower}"/></clipPath><clipPath id="lc-word"><path d="${word}" clip-rule="evenodd"/></clipPath>
    <g fill="#ffbe3d" stroke="#07090b" stroke-width="7" paint-order="stroke"><path class="flick" d="${halo(1)}"/><path class="flick" d="${halo(40)}"/></g>
    <path d="${wedge(12)}" fill="#07090b"/><path d="${wedge(0)}" fill="#fff3d6"/>
    <g clip-path="url(#lc-sheet)" fill="#ffbe3d"><path class="flick" d="${hot(1)}"/><path class="flick" d="${hot(60)}"/></g>
    <path d="${word}" fill="#d5341c" transform="translate(9 8)"/><path d="${word}" fill="#0d0c0a"/>
    <path d="${nicks}" fill="#fff3d6" clip-path="url(#lc-word)"/>
    <path d="${rock}" fill="#07090b" stroke="#07090b" stroke-width="14"/><path d="${chips}" fill="#3f8088"/>
    <path d="${tower}" stroke="#07090b" stroke-width="26" fill="#f4e9cf"/>
    <g clip-path="url(#lc-tower)"><path d="${band(y + 112, y + 214)}${band(y + 316, y + 424)}${band(y + 526, y + 640)}" fill="#d5341c"/><path d="${shade}" fill="#0d0c0a"/></g>
    <path d="M${x - 78} ${y + 40}H${x + 78}L${x + 66} ${y + 68}H${x - 66}Z" fill="#f4e9cf" stroke="#07090b" stroke-width="12" paint-order="stroke"/>
    <path d="${[-60, -36, -12, 12, 36, 60].map((o) => `M${x + o - 4} ${y + 46}h8v16h-8Z`).join('')}" fill="#0d0c0a"/>
    <path d="M${x - 40} ${y - 40}H${x + 40}V${y + 40}H${x - 40}Z" fill="#ffbe3d" stroke="#07090b" stroke-width="13" paint-order="stroke"/>
    <path d="M${x - 20} ${y - 34}H${x + 20}V${y + 34}H${x - 20}Z" fill="#fff3d6"/>
    <path d="${[-28, 0, 28].map((o) => `M${x + o - 3.5} ${y - 40}h7v80h-7Z`).join('')}" fill="#0d0c0a"/>
    <path d="M${x - 58} ${y - 36}L${x - 34} ${y - 78}L${x - 8} ${y - 100}V${y - 126}H${x + 8}V${y - 100}L${x + 34} ${y - 78}L${x + 58} ${y - 36}Z" fill="#d5341c" stroke="#07090b" stroke-width="13" paint-order="stroke"/>
    <path d="${cutAt(-0.98, 0, 56, 9, x - 40, y - 44)}${cutAt(-0.98, 0, 44, 6, x - 24, y - 46)}" fill="#fff3d6"/>`;
}

/** A few rows of the sea, for the small prints on the chart index. */
export const WAVES = `<path class="wave" d="${Array.from({ length: 170 }, (_, i) => {
  const x = (i % 10) * 168 + (Math.floor(i / 10) % 2) * 84 - 40;
  const y = Math.floor(i / 10) * 62 + 20;
  const w = 50 + 22 * wild(i);
  return `M${x - w} ${y}Q${x} ${y + 44} ${x + w} ${y}Q${x} ${y + 74} ${x - w} ${y}Z`;
}).join('')}"/>`;
