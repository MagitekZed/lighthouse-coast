// The interface over the chart. Reads the session and view, asks through Actions, and
// never changes either. Lettered, ruled and placed like the furniture on a sea chart.
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500-italic.css';
import '@fontsource/alegreya-sans/latin-800.css';
import './ui.css';
import type { Actions, IUi, ScreenPoint } from '../app/view';
import type { Vec2 } from '../game/types';
import { attr, differ, h, show } from './dom';
import { createHud } from './hud';
import { createFloats } from './floats';
import { createReport } from './report';
import { createCharts, createPause, createSettings, createTitle } from './screens';

export function createUi(root: HTMLElement, actions: Actions, toScreen: (p: Vec2) => ScreenPoint): IUi {
  let settingsOpen = false;
  const openSettings = (): void => { settingsOpen = true; };
  const closeSettings = (): void => { settingsOpen = false; };
  const isOpen = (): boolean => settingsOpen;

  const hud = createHud(actions);
  const floats = createFloats(root, hud, actions, toScreen);
  const report = createReport(actions);
  const play = h('main', { class: 'play' }, hud.el, floats.el, report.el);
  const title = createTitle(actions, openSettings);
  const charts = createCharts(actions);
  const pause = createPause(actions, openSettings, isOpen);
  const settings = createSettings(actions, closeSettings, isOpen);
  root.classList.add('lc-ui');
  root.dataset['plate'] = 'night'; // the title opens at night: no pale flash while it loads
  root.append(play, title.el, charts.el, pause.el, settings.el);

  // Settings is the UI's own dialog, so its Escape must not reach the game as well.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !settingsOpen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeSettings();
  }, true);

  const plate = attr(root, 'data-plate');
  const calm = attr(root, 'data-calm');
  const showPlay = show(play);
  const block = differ<boolean>((v) => { for (const el of [play, title.el, charts.el]) el.toggleAttribute('inert', v); });

  return {
    update(session, view, progress) {
      const night = session.phase === 'dusk' || session.phase === 'night' || session.phase === 'lost';
      plate(night ? 'night' : 'day');
      calm(String(view.settings.reducedMotion));
      const paused = view.screen === 'play' && view.paused;
      showPlay(view.screen === 'play');
      if (view.screen === 'play') {
        hud.update(session, view, progress);
        floats.update(session, view, progress);
      }
      for (const part of [report, title, charts]) part.update(session, view, progress);
      // A closing dialog hands focus back, so the page must stop being inert first.
      const modal = settingsOpen || paused;
      if (!modal) block(false);
      pause.update(session, view, progress);
      settings.update(session, view, progress);
      block(modal);
    },
  };
}
