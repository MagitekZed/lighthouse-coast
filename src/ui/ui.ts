// The interface over the chart. Reads the session and view, asks through Actions, and
// never changes either. Lettered, ruled and placed like the furniture on a sea chart.
import './ui.css';
import { runInPlay, type Actions, type IUi, type Panel, type ScreenPoint } from '../app/view';
import type { MapDef, Vec2 } from '../game/types';
import { attr, differ, h, show } from './dom';
import { wear } from './dress';
import { createHud } from './hud';
import { createPrints } from './prints';
import { createFloats } from './floats';
import { createReport } from './report';
import { createLandfall, createWatch } from './watch';
import { createLetters, createPaper } from './story';
import { createBriefing } from './challenge';
import { createCharts, createPause, createSettings, createTitle } from './screens';

export function createUi(root: HTMLElement, actions: Actions, toScreen: (p: Vec2) => ScreenPoint): IUi {
  // The interface's own dialogs. The prints may lie on top of the settings.
  let settingsOpen = false;
  let printsOpen = false;
  let lettersOpen = false;
  const openSettings = (): void => { settingsOpen = true; };
  const closeSettings = (): void => { settingsOpen = false; };
  const openPrints = (): void => { printsOpen = true; };
  const closePrints = (): void => { printsOpen = false; };
  const openLetters = (): void => { lettersOpen = true; };
  const closeLetters = (): void => { lettersOpen = false; };
  let briefing: MapDef | null = null;
  const covered = (): boolean => settingsOpen || printsOpen || lettersOpen || briefing !== null;

  const hud = createHud(actions);
  const floats = createFloats(root, hud, actions, toScreen);
  const report = createReport(actions, openPrints);
  const landfall = createLandfall();
  const play = h('main', { class: 'play' }, hud.el, floats.el, landfall.el, report.el);
  const title = createTitle(actions, openPrints, openSettings);
  const charts = createCharts(actions, openLetters, (map) => { briefing = map; });
  const watch = createWatch(actions);
  const paper = createPaper(actions);
  const letters = createLetters(closeLetters, () => lettersOpen);
  const brief = createBriefing(actions, () => { briefing = null; }, () => briefing);
  let reading = false;
  const pause = createPause(actions, openSettings, () => covered() || reading);
  const settings = createSettings(actions, openPrints, closeSettings, () => settingsOpen);
  const prints = createPrints(actions, closePrints, () => printsOpen);
  root.classList.add('lc-ui');
  root.dataset['plate'] = 'night'; // the title opens at night: no pale flash while it loads
  root.append(play, title.el, charts.el, watch.el, paper.el, letters.el, brief.el, pause.el, settings.el, prints.el);

  // While one of our own dialogs is open its keys must not reach the game as well.
  window.addEventListener('keydown', (e) => {
    if (!covered()) return;
    e.stopImmediatePropagation();
    const leaf = lettersOpen ? { ArrowLeft: -1, ArrowRight: 1 }[e.key] : undefined;
    if (leaf) letters.turn(leaf);
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (printsOpen) closePrints();
    else if (lettersOpen) closeLetters();
    else if (briefing) briefing = null;
    else closeSettings();
  }, true);

  const plate = attr(root, 'data-plate');
  const calm = attr(root, 'data-calm');
  const showPlay = show(play);
  const stage = attr(play, 'data-stage');
  const block = differ<boolean>((v) => { for (const el of [play, title.el, charts.el, watch.el]) el.toggleAttribute('inert', v); });
  const blockSettings = differ<boolean>((v) => settings.el.toggleAttribute('inert', v));

  // Measured once for each coast and window, so a figure growing longer moves no name on the chart.
  let panels: readonly Panel[] = [];
  let measured = '';
  const measure = (key: string): void => {
    if (key === measured) return;
    measured = key;
    panels = key === '' ? [] : hud.standing(root);
  };

  return {
    get panels() { return panels; },
    wear(theme) {
      root.dataset['theme'] = theme.id;
      wear(theme.dress, root);
    },
    update(session, view, progress) {
      const night = session.phase === 'dusk' || session.phase === 'night' || session.phase === 'lost';
      plate(night ? 'night' : 'day');
      calm(String(view.settings.reducedMotion));
      const paused = view.screen === 'play' && view.paused;
      showPlay(view.screen === 'play');
      stage(runInPlay(session, view)?.stage ?? 'coast');
      if (view.screen === 'play') {
        hud.update(session, view, progress);
        floats.update(session, view, progress);
        landfall.update(session, view, progress);
      }
      measure(view.screen !== 'play' ? '' : `${session.map.id} ${root.dataset['theme']} ${window.innerWidth} ${window.innerHeight}`);
      // A sheet that opens takes focus, and a closing dialog hands it back, so the page must stop being inert first.
      reading = Boolean(view.reading);
      const modal = covered() || paused || reading;
      if (!modal) block(false);
      for (const part of [report, title, charts, watch]) part.update(session, view, progress);
      if (!printsOpen) blockSettings(false);
      paper.update(session, view, progress);
      letters.update(session, view, progress);
      brief.update(session, view, progress);
      pause.update(session, view, progress);
      settings.update(session, view, progress);
      prints.update(session, view, progress);
      block(modal);
      blockSettings(printsOpen);
    },
  };
}
