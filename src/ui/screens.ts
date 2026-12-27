// Title, chart index, settings and the pause menu.
import type { Actions, Settings } from '../app/view';
import type { MapDef } from '../game/types';
import type { Marks } from '../game/session';
import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { PRINTS } from '../themes/prints';
import { isOpen, nextUp, runInPlay } from '../app/view';
import { attr, button, differ, h, show, showDialog, sureButton, svg, text, type Part } from './dom';
import { icon, onDress } from './dress';
import { waitingPrints } from './prints';
import { sketch } from './sketch';
import { papersRead } from '../app/story';
import { KEEPER_NIGHTS, plural, standing, UNSAVED } from './words';

export const MARKS = [
  { id: 'allHome', name: 'All Home', means: 'Not one ship was lost' },
  { id: 'clockwork', name: 'Clockwork', means: 'The last night ran without your hand' },
  { id: 'steadyHand', name: 'Steady Hand', means: 'Finished with few lighthouses' },
] as const satisfies readonly { id: keyof Marks; name: string; means: string }[];

export function createTitle(actions: Actions, openPrints: () => void, openSettings: () => void): Part {
  const name = svg('0 0 1440 900', '', 'name');
  let stretch: (wide: number) => void = () => {};
  onDress(({ title }) => {
    name.setAttribute('viewBox', title.box);
    name.setAttribute('preserveAspectRatio', title.fit);
    stretch = differ((wide) => { name.innerHTML = title.draw(wide); });
  });
  const where = h('span');
  const resume = button('primary', () => actions.resume(), 'Continue', where);
  const campaign = button('plain', () => actions.openCharts(), 'Campaign');
  const news = h('span', { class: 'news' }, 'New');
  const underway = h('span', { class: 'news underway' });
  const el = h('main', { class: 'title' },
    h('h1', { class: 'sr' }, 'Lighthouse Coast'), name,
    h('nav', { class: 'paper menu', 'aria-label': 'Main menu' }, resume,
      campaign,
      button('plain', () => actions.openWatch(), 'The Long Watch', underway),
      button('plain half', openPrints, 'Prints', news),
      button('plain half', openSettings, 'Settings')));
  const visible = show(el);
  const canResume = show(resume);
  const hasNews = show(news);
  const setResume = text(where);
  const setUnderway = text(underway);
  const setCampaign = attr(campaign, 'class');
  return {
    el,
    update(_s, view, progress) {
      visible(view.screen === 'title');
      if (view.screen === 'title') stretch(Math.max(0, Math.round(((window.innerWidth / window.innerHeight) * 900 - 1440) / 20) * 20));
      const { run } = view;
      const r = progress.resume;
      const next = nextUp(progress, run);
      canResume(next !== null);
      hasNews(waitingPrints(progress).length > 0);
      if (next === 'run') setResume(standing(run!));
      else if (r) setResume(`${r.name}, night ${r.night}`);
      setUnderway(run && run.stage !== 'setting-out' && next !== 'run' ? `Coast ${run.leg + 1}` : '');
      // Everything the game teaches, it teaches on the first coast.
      setCampaign(next === null && !progress.marks[CAMPAIGN[0]!.id]?.kept ? 'primary' : 'plain');
    },
  };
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

export function createCharts(actions: Actions, openLetters: () => void): Part {
  const sheets = CAMPAIGN.map((m, i) => ({ map: m, ...sheet(m, i, actions) }));
  const best = h('span', { class: 'best' });
  const letters = button('plain', openLetters, 'Letters');
  const el = h('main', { class: 'charts', 'data-plate': 'day' },
    h('div', { class: 'index' },
      h('header', {}, h('h1', {}, 'Charts of the coast'), h('div', { class: 'ways-out' }, letters, button('plain', () => actions.openTitle(), 'Back'))),
      h('ol', { class: 'sheets' }, ...sheets.map((s) => s.el)),
      button('sheet legend-block', () => actions.playMap(LONG_WATCH),
        h('span', { class: 'words' }, h('strong', {}, LONG_WATCH.name), h('span', {}, 'Nights without end. See how long the lights hold.')), best),
      h('ul', { class: 'legend' }, ...MARKS.map((m) => h('li', {}, icon(m.id), h('strong', {}, m.name), ` ${m.means}`)))));
  const visible = show(el);
  const setBest = text(best);
  const hasLetters = show(letters);
  return {
    el,
    update(_s, view, progress) {
      visible(view.screen === 'charts');
      if (view.screen !== 'charts') return;
      sheets.forEach((s, i) => {
        const marks = progress.marks[s.map.id];
        s.set(!isOpen(progress, i) ? 'locked' : ['open', progress.underway[s.map.id] ?? 0, ...MARKS.filter((m) => marks?.[m.id]).map((m) => m.id)].join(' '));
      });
      hasLetters(papersRead(progress.told).length > 0);
      setBest(progress.bestNights === 0 ? 'Not yet kept'
        : `${progress.bestNights >= KEEPER_NIGHTS ? 'Keeper. ' : ''}Best watch ${plural(progress.bestNights, 'night')}, ${plural(progress.bestHome, 'ship')} home`);
    },
  };
}

export function createSettings(actions: Actions, openPrints: () => void, close: () => void, isOpen: () => boolean): Part {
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
  const print = h('small');
  const setPrint = text(print);
  const el = h('div', { class: 'veil' }, h('section', { class: 'paper dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Settings' },
    h('h2', {}, 'Settings'), ...rows.map((r) => r.el), 
    h('div', { class: 'row' }, h('span', {}, 'Print', print), Object.assign(button('plain', openPrints, 'Change'), { ariaLabel: 'Change the print' })),
    button('primary', close, 'Done')));
  const visible = showDialog(el, () => el.querySelector('input')!);
  return {
    el,
    update(_s, view, progress) {
      visible(isOpen());
      for (const r of rows) r.set(view.settings);
      setPrint(waitingPrints(progress).length > 0 ? 'A new one is waiting' : PRINTS.find((p) => p.id === view.print)!.name);
    },
  };
}

export function createPause(actions: Actions, openSettings: () => void, covered: () => boolean): Part {
  const resume = button('primary', () => actions.setPaused(false), 'Resume');
  const restart = sureButton('Restart the coast', 'Press again to lose this coast and restart', () => actions.restartCoast());
  const giveUp = sureButton('Give up the watch', 'Press again to end this watch for good', () => actions.giveUpRun());
  const kept = h('small');
  const nightKeys = h('dd');
  const setNightKeys = text(nightKeys);
  const coast = [button('plain', () => actions.retryNight(), 'Start this day again'), restart.el, button('plain', () => actions.openCharts(), 'Charts')];
  const run = [button('plain', () => actions.openTitle(), 'Leave for now', kept), giveUp.el];
  const el = h('div', { class: 'veil' }, h('section', { class: 'paper dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    h('h2', {}, 'Paused'), resume, button('plain', openSettings, 'Settings'), ...coast, ...run,
    h('dl', { class: 'keys' },
      h('dt', {}, 'Keys by day'), h('dd', {}, 'Numbers choose what to build. Arrows turn the selected light, and Delete removes it.'),
      h('dt', {}, 'Keys by night'), nightKeys)));
  const visible = showDialog(el, () => resume);
  const setKept = text(kept);
  const inRun = differ<boolean>((v) => {
    for (const b of coast) b.hidden = v;
    for (const b of run) b.hidden = !v;
  });
  return {
    el,
    update(s, view) {
      const v = view.screen === 'play' && view.paused && !covered();
      if (!v) for (const b of [restart, giveUp]) b.reset();
      if (v) {
        setNightKeys(`F finds the ship in most trouble. Hold Space to keep a light on it.${s.rules.lash ? ' L ties the lamp you hold.' : ''}`);
        inRun(runInPlay(s, view) !== null);
        setKept(view.unsaved ? UNSAVED : 'Your watch is saved at this very moment.');
      }
      visible(v);
    },
  };
}
