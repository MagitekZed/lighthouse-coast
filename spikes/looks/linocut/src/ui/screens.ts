// Title, chart index, settings and the pause menu.
import type { Actions, Settings } from '../app/view';
import type { MapDef } from '../game/types';
import type { Marks } from '../game/session';
import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { naturalise, smoothPath } from '../game/geometry';
import { WORLD_H, WORLD_W } from '../game/tuning';
import { attr, button, differ, h, show, showDialog, svg, text, type Part } from './dom';
import { letters } from './gouge';
import { icon } from './icons';
import { KEEPER_NIGHTS, plural } from './words';

export const MARKS = [
  { id: 'allHome', name: 'All Home', means: 'Not one ship was lost' },
  { id: 'clockwork', name: 'Clockwork', means: 'The last night ran without your hand' },
  { id: 'steadyHand', name: 'Steady Hand', means: 'Finished with few lighthouses' },
] as const satisfies readonly { id: keyof Marks; name: string; means: string }[];

const LAMP = { x: 1262, y: 236 };
const pathOf = (loops: readonly (readonly [number, number])[][]): string =>
  loops.map((l) => `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`).join('');

/** The title is cut into a beam: every letter shrinks toward the lantern it is lit from. */
function billing(wide: number): string {
  const left = 34 - wide;
  const right = 1092;
  const apex = LAMP.x + 120;
  // Top and bottom of each line, as heights above and below the lamp where the beam leaves the sheet.
  const lines = [['LIGHTHOUSE', -186, 78], ['COAST', 102, 372]] as const;
  return lines.map(([word, top, base]) => {
    const set = letters(word);
    const run = set.reduce((n, g) => n + g.width, 0);
    // Stepping along by a share of the height left keeps every letter in proportion.
    const k = Math.log((apex - left) / (apex - right)) / run;
    let at = 0;
    return set.map((g) => {
      const p = pathOf(g.loops.map((l) => l.map(([x, y]) => {
        const far = (apex - left) * Math.exp(-k * (at + x));
        const s = far / (apex - left);
        return [apex - far, LAMP.y + s * (base + ((top - base) * y) / 14)] as [number, number];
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
function poster(wide: number): string {
  const { x, y } = LAMP;
  const reach = 1 + wide / 1440;
  const wedge = (grow: number): string => `M${x - 30} ${y - 26 - grow}L${-60 - wide} ${y - 232 - grow}L${-60 - wide} ${y + 420 + grow}L${x - 30} ${y + 34 + grow}Z`;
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

export function createTitle(actions: Actions, openSettings: () => void): Part {
  const name = svg('0 0 1440 900', poster(0), 'name');
  name.setAttribute('preserveAspectRatio', 'xMaxYMin meet');
  const stretch = differ<number>((wide) => { name.innerHTML = poster(wide); });
  const where = h('span');
  const resume = button('primary', () => actions.resume(), 'Continue', where);
  const campaign = button('plain', () => actions.openCharts(), 'Campaign');
  const el = h('main', { class: 'title' },
    h('h1', { class: 'sr' }, 'Lighthouse Coast'), name,
    h('nav', { class: 'paper menu', 'aria-label': 'Main menu' }, resume,
      campaign,
      button('plain', () => actions.playMap(LONG_WATCH), 'The Long Watch'),
      button('plain', openSettings, 'Settings')));
  const visible = show(el);
  const canResume = show(resume);
  const setResume = text(where);
  const setCampaign = attr(campaign, 'class');
  return {
    el,
    update(_s, view, progress) {
      visible(view.screen === 'title');
      if (view.screen === 'title') stretch(Math.max(0, Math.round(((window.innerWidth / window.innerHeight) * 900 - 1440) / 20) * 20));
      const r = progress.resume;
      canResume(r !== null);
      if (r) setResume(`${r.name}, night ${r.night}`);
      // Everything the game teaches, it teaches on the first coast.
      setCampaign(r === null && !progress.marks[CAMPAIGN[0]!.id]?.kept ? 'primary' : 'plain');
    },
  };
}

const poly = (p: readonly { x: number; y: number }[]): string => `M${p.map((q) => `${q.x.toFixed(0)} ${q.y.toFixed(0)}`).join('L')}`;

/** A few rows of the sea, for the small prints on the chart index. */
const WAVES = `<path class="wave" d="${Array.from({ length: 170 }, (_, i) => {
  const x = (i % 10) * 168 + (Math.floor(i / 10) % 2) * 84 - 40;
  const y = Math.floor(i / 10) * 62 + 20;
  const w = 50 + 22 * wild(i);
  return `M${x - w} ${y}Q${x} ${y + 44} ${x + w} ${y}Q${x} ${y + 74} ${x - w} ${y}Z`;
}).join('')}"/>`;

function sketch(map: MapDef): SVGSVGElement {
  const outline = (ps: MapDef['land'], k: number): string => ps.map((p) => `${poly(naturalise(p, k, WORLD_W, WORLD_H))}Z`).join('');
  const el = svg(`0 0 ${WORLD_W} ${WORLD_H}`, WAVES + `<path class="land" d="${outline(map.land, 0.42)}"/>`
    + `<path class="ridge" d="${outline(map.ridges, 0.3)}"/>`
    + map.lanes.map((l) => `<path class="lane" d="${poly(smoothPath(l.points))}"/>`).join('')
    + map.reefs.map((r) => `<circle class="reef" cx="${r.x}" cy="${r.y}" r="${r.r}"/>`).join(''), 'sketch');
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  return el;
}

function sheet(map: MapDef, i: number, actions: Actions): { el: HTMLElement; set: (key: string) => void } {
  const no = String(i + 1);
  const el = h('li');
  const set = differ<string>((key) => {
    const [state, night, ...earned] = key.split(' ');
    if (state === 'locked') {
      el.replaceChildren(h('div', { class: 'sheet locked' }, h('span', { class: 'no' }, no), h('div', { class: 'legend-block' },
        h('span', { class: 'words' }, h('strong', {}, map.name), h('span', {}, `Finish ${CAMPAIGN[i - 1]!.name} to open this chart`)))));
      return;
    }
    const got = MARKS.filter((m) => earned.includes(m.id));
    el.replaceChildren(button('sheet', () => actions.playMap(map), sketch(map), h('span', { class: 'no' }, no), h('span', { class: 'legend-block' },
      h('span', { class: 'words' }, h('strong', {}, map.name), h('span', {}, night === '0' ? map.blurb : `In progress: night ${night} of ${map.nights.length}`)),
      h('span', { class: 'marks', role: 'img', 'aria-label': got.length > 0 ? `Marks: ${got.map((m) => m.name).join(', ')}` : 'No marks yet' },
        ...MARKS.map((m) => {
          const g = icon(m.id);
          g.classList.toggle('unearned', !got.includes(m));
          return g;
        })))));
  });
  return { el, set };
}

export function createCharts(actions: Actions): Part {
  const sheets = CAMPAIGN.map((m, i) => ({ map: m, ...sheet(m, i, actions) }));
  const best = h('span', { class: 'best' });
  const el = h('main', { class: 'charts', 'data-plate': 'day' },
    h('div', { class: 'index' },
      h('header', {}, h('h1', {}, 'Charts of the coast'), button('plain', () => actions.openTitle(), 'Back')),
      h('ol', { class: 'sheets' }, ...sheets.map((s) => s.el)),
      button('sheet legend-block', () => actions.playMap(LONG_WATCH),
        h('span', { class: 'words' }, h('strong', {}, 'The Long Watch'), h('span', {}, 'Nights without end. See how long the lights hold.')), best),
      h('ul', { class: 'legend' }, ...MARKS.map((m) => h('li', {}, icon(m.id), h('strong', {}, m.name), ` ${m.means}`)))));
  const visible = show(el);
  const setBest = text(best);
  return {
    el,
    update(_s, view, progress) {
      visible(view.screen === 'charts');
      if (view.screen !== 'charts') return;
      sheets.forEach((s, i) => {
        const marks = progress.marks[s.map.id];
        s.set(i > progress.unlocked ? 'locked' : ['open', progress.underway[s.map.id] ?? 0, ...MARKS.filter((m) => marks?.[m.id]).map((m) => m.id)].join(' '));
      });
      setBest(progress.bestNights === 0 ? 'Not yet kept'
        : `${progress.bestNights >= KEEPER_NIGHTS ? 'Keeper. ' : ''}Best watch ${plural(progress.bestNights, 'night')}, ${plural(progress.bestHome, 'ship')} home`);
    },
  };
}

export function createSettings(actions: Actions, close: () => void, isOpen: () => boolean): Part {
  const slider = (key: 'music' | 'effects', label: string): { el: HTMLElement; set: (s: Settings) => void } => {
    const input = h('input', { type: 'range', min: '0', max: '1', step: '0.05' });
    input.addEventListener('input', () => actions.setSettings({ [key]: Number(input.value) }));
    const set = differ<number>((v) => {
      input.value = String(v);
      input.style.setProperty('--fill', `${v * 100}%`);
      input.setAttribute('aria-valuetext', `${Math.round(v * 100)} percent`);
    });
    return { el: h('label', { class: 'row' }, label, input), set: (s) => set(s[key]) };
  };
  const toggle = (key: 'reducedMotion' | 'dimLight', label: string, does: string): { el: HTMLElement; set: (s: Settings) => void } => {
    const input = h('input', { type: 'checkbox' });
    input.addEventListener('change', () => actions.setSettings({ [key]: input.checked }));
    const set = differ<boolean>((v) => { input.checked = v; });
    return { el: h('label', { class: 'row' }, h('span', {}, label, h('small', {}, does)), input), set: (s) => set(s[key]) };
  };
  const rows = [
    slider('music', 'Music'), slider('effects', 'Effects'),
    toggle('reducedMotion', 'Reduced motion', 'Short fades instead of sweeps'),
    toggle('dimLight', 'Dim the light', 'Softer beams at night'),
  ];
  const el = h('div', { class: 'veil' }, h('section', { class: 'paper dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Settings' },
    h('h2', {}, 'Settings'), ...rows.map((r) => r.el), button('primary', close, 'Done')));
  const visible = showDialog(el, () => el.querySelector('input')!);
  return {
    el,
    update(_s, view) {
      visible(isOpen());
      for (const r of rows) r.set(view.settings);
    },
  };
}

export function createPause(actions: Actions, openSettings: () => void, settingsOpen: () => boolean): Part {
  const resume = button('primary', () => actions.setPaused(false), 'Resume');
  const again = button('plain', () => actions.retryNight(), 'Start this day again');
  const restart = button('plain', () => {
    if (sure) actions.restartCoast();
    else ask(true);
  });
  let sure = false;
  const ask = differ<boolean>((v) => {
    sure = v;
    restart.textContent = v ? 'Press again to lose this coast and restart' : 'Restart the coast';
    restart.classList.toggle('warn', v);
  });
  ask(false);
  restart.addEventListener('blur', () => { if (!restart.matches(':hover')) ask(false); });
  restart.addEventListener('pointerleave', () => ask(false));
  const el = h('div', { class: 'veil' }, h('section', { class: 'paper dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    h('h2', {}, 'Paused'), resume, button('plain', openSettings, 'Settings'), again, restart,
    button('plain', () => actions.openCharts(), 'Charts'),
    h('dl', { class: 'keys' },
      h('dt', {}, 'Keys by day'), h('dd', {}, 'Numbers choose what to build. Arrows turn the selected light, and Delete removes it.'),
      h('dt', {}, 'Keys by night'), h('dd', {}, 'F finds the ship in most trouble. Hold Space to keep a light on it.'))));
  const visible = showDialog(el, () => resume);
  return {
    el,
    update(_s, view) {
      const v = view.screen === 'play' && view.paused && !settingsOpen();
      if (!v) ask(false);
      visible(v);
    },
  };
}
