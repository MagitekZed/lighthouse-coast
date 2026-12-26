// The furniture around the chart: title block, stores, build tray, tonight, dial and speed.
import { runInPlay, type Actions, type Panel, type View } from '../app/view';
import type { Session } from '../game/session';
import type { Weather } from '../game/types';
import { basePrice } from '../game/build';
import { canUse, DAWN_READY, handSeconds, nightUpkeep } from '../game/session';
import { createShelf, createWaiting, waiting } from './gifts';
import { FIX_TIME } from '../game/tuning';
import { attr, button, differ, h, show, text, type Part } from './dom';
import { createDial } from './dial';
import { icon, lantern } from './dress';
import {
  BUILD_NAME, BUILD_ORDER, burnText, convoy, forecastText, handText, inTrouble, nightText, plural, priceText, takingsOf, tideText,
  tomorrowText, weatherText,
} from './words';

/** Css pixels between a panel and the nearest thing printed beside it. */
const CLEAR = 5;
const COUNT_STEP = 0.4;
/** How many of the dawn report's takings have been counted into the casks. */
export function counted(s: Readonly<Session>, view: Readonly<View>): number {
  const all = s.reports.length > 0 ? takingsOf(s, s.reports.at(-1)!).length : 0;
  const counting = s.phase === 'dawn' || (s.phase === 'won' && runInPlay(s, view)?.stage === 'coast');
  if (!counting || view.settings.reducedMotion) return all;
  return Math.max(0, Math.min(all, Math.floor((s.phaseT - DAWN_READY) / COUNT_STEP)));
}

function shownOil(s: Readonly<Session>, view: Readonly<View>): number {
  const r = s.reports.at(-1);
  const due = r ? takingsOf(s, r).slice(counted(s, view)).reduce((a, [, n]) => a + n, 0) : 0;
  return Math.ceil(s.oil - due);
}

function titleBlock(): Part {
  const name = h('h1');
  const night = h('p');
  const setName = text(name);
  const setNight = text(night);
  return {
    el: h('header', { class: 'paper title-block' }, name, night),
    update(s) {
      setName(s.map.name);
      setNight(nightText(s));
    },
  };
}

function stores(actions: Actions): Part {
  const oil = h('strong');
  const hand = h('span', { class: 'hand-left' });
  const lamps = h('span', { class: 'lanterns', role: 'img' });
  const setOil = text(oil);
  const setHand = text(hand);
  const setDry = attr(hand, 'data-dry');
  const setLabel = attr(lamps, 'aria-label');
  const setTotal = differ<number>((n) => lamps.replaceChildren(...Array.from({ length: n }, lantern)));
  const setLit = differ<string>((v) => {
    const lit = Number(v.split('/')[0]);
    [...lamps.children].forEach((c, i) => c.classList.toggle('out', i >= lit));
  });
  return {
    el: h('div', { class: 'paper stores' },
      icon('oil'), h('span', { class: 'oil' }, oil, ' oil'), hand, lamps,
      Object.assign(button('tool', () => actions.setPaused(true), icon('pause')), { ariaLabel: 'Pause and menu' })),
    update(s, view) {
      setOil(String(shownOil(s, view)));
      const secs = Math.round(handSeconds(s));
      const matters = s.phase === 'day' || s.phase === 'dusk' || s.phase === 'night';
      const said = handText(s);
      setHand(matters ? said : '');
      setDry(String(secs === 0 && s.rules.freeHold === 0 && said.startsWith('0')));
      const lit = Math.max(0, s.lives - (s.phase === 'night' && s.night ? s.night.lost : 0));
      const total = Math.max(s.map.lives, s.lives);
      setTotal(total);
      setLit(`${lit}/${total}`);
      setLabel(`${lit} of ${total} lanterns lit`);
    },
  };
}

function tray(actions: Actions): Part {
  const items = BUILD_ORDER.map((kind) => {
    const key = h('kbd');
    const cost = h('span', { class: 'cost' });
    const el = button('item', () => actions.chooseTool(kind), key, icon(kind), h('span', { class: 'name' }, BUILD_NAME[kind]), cost);
    return {
      kind, el, cost: text(cost), unlocked: show(el), key: text(key), shortcut: attr(el, 'aria-keyshortcuts'),
      pressed: attr(el, 'aria-pressed'), poor: attr(el, 'data-poor'),
    };
  });
  const el = h('div', { class: 'paper tray', role: 'group', 'aria-label': 'Build' }, ...items.map((i) => i.el));
  const visible = show(el);
  return {
    el,
    update(s, view) {
      const any = s.map.unlocks.some((u) => u !== 'twin' && u !== 'long');
      visible(s.phase === 'day' && any && s.boons.length === 0);
      // Keys count along the tray as shown; the controller listens for them.
      let n = 0;
      for (const i of items) {
        const usable = canUse(s, i.kind);
        i.unlocked(usable);
        if (usable) {
          i.key(String(++n));
          i.shortcut(String(n));
        }
        i.pressed(String(view.tool === i.kind));
        i.cost(priceText(i.kind, s.rules, s.buildings));
        i.poor(String(s.oil < basePrice(s.buildings, i.kind, s.rules)));
      }
    },
  };
}

function tonight(actions: Actions): Part {
  const ships = h('p', { class: 'ships' });
  const tide = h('span');
  const arrow = icon('tide');
  const weather = h('p', { class: 'fact' });
  const forecast = h('p', { class: 'forecast', 'aria-live': 'polite' });
  const burn = h('p', { class: 'burn' });
  const go = button('primary', () => actions.lightLamps(), 'Light the lamps');
  const el = h('section', { class: 'paper tonight', 'aria-label': 'Tonight' },
    h('div', { class: 'conditions' }, ships, h('div', { class: 'facts' }, h('p', { class: 'fact' }, arrow, tide), weather)),
    h('div', { class: 'verdict' }, forecast, burn), go);

  const visible = show(el);
  // It keeps its room while a gift waits, so the panel does not change size when one is taken.
  const canGo = differ<boolean>((v) => { go.style.visibility = v ? '' : 'hidden'; });
  const setWeather = differ<string>((t) => { weather.replaceChildren(icon(t.split('|')[0] as Weather), t.split('|')[1]!); });
  const setShips = differ<Session['def']>((def) => {
    ships.replaceChildren(...convoy(def).map((c) => h('span', {}, icon(c.kind), plural(c.count, c.kind))));
    arrow.style.transform = `rotate(${def.currentDir}rad)`;
    tide.textContent = tideText(def);
  });
  // Only worth saying once the crews are no longer the usual sort.
  const crews = h('p', { class: 'fact' });
  weather.after(crews);
  const showCrews = show(crews);
  const tomorrow = h('p', { class: 'tomorrow' });
  ships.parentElement!.append(tomorrow);
  const showTomorrow = show(tomorrow);
  const setTomorrow = text(tomorrow);
  const setCrews = differ<string>((t) => { crews.replaceChildren(icon('sloop'), t); });
  const setForecast = text(forecast);
  const setSafe = attr(forecast, 'data-safe');
  const setBurn = text(burn);
  const setShort = attr(burn, 'data-short');
  return {
    el,
    update(s) {
      visible(s.phase === 'day');
      if (s.phase !== 'day') return;
      canGo(s.boons.length === 0);
      setShips(s.def);
      setWeather(`${s.def.weather}|${weatherText(s.def.weather, s.rules)}`);
      showCrews(s.rules.fixTime !== FIX_TIME);
      setCrews(`Crews keep course ${s.rules.fixTime.toFixed(1)} s`);
      const next = tomorrowText(s);
      showTomorrow(next !== null);
      setTomorrow(next ?? '');
      setForecast(forecastText(s.forecast));
      setSafe(String(inTrouble(s.forecast) === 0));
      const need = nightUpkeep(s);
      setBurn(burnText(need, Math.floor(s.oil), s.buildings.filter((b) => b.kind === 'lamp').length));
      setShort(String(need > s.oil));
    },
  };
}

function speed(actions: Actions): Part {
  const steps = ([1, 2, 3] as const).map((n) => {
    const el = button('tool', () => actions.setSpeed(n), `${n}x`);
    return { n, pressed: attr(el, 'aria-pressed'), el };
  });
  const el = h('div', { class: 'paper speed', role: 'group', 'aria-label': 'Speed' }, ...steps.map((s) => s.el));
  const visible = show(el);
  return {
    el,
    update(s, view) {
      visible(s.phase === 'dusk' || s.phase === 'night');
      for (const st of steps) st.pressed(String(view.speed === st.n));
    },
  };
}

/** For a hand that is busy holding a lamp: another finger, or any key. */
function tie(actions: Actions): Part {
  const el = h('button', { type: 'button', class: 'primary tie', 'aria-keyshortcuts': 'L' }, h('span', {}, 'Tie it here'), h('kbd', {}, 'L'));
  // A second finger never makes a click.
  el.addEventListener('pointerdown', () => actions.lash());
  el.addEventListener('click', (e) => { if (e.detail === 0) actions.lash(); });
  const visible = show(el);
  return { el, update: (s) => visible(s.phase === 'night' && s.rules.lash && Boolean(s.night?.hold)) };
}

export interface Hud extends Part {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  /** Pieces the pointer passes through, so the chart beneath stays usable. */
  readonly furniture: readonly (HTMLElement | SVGElement)[];
  /** The button that ties a lamp. */
  readonly rope: HTMLElement | SVGElement;
  /** All buttons, so nothing can be pointed at through it. */
  readonly tray: HTMLElement | SVGElement;
  /** Where the pieces over the chart lie by day. */
  standing(root: HTMLElement): Panel[];
}

export function createHud(actions: Actions): Hud {
  const title = titleBlock();
  const store = stores(actions);
  const build = tray(actions);
  const night = tonight(actions);
  const pace = speed(actions);
  const dial = createDial();
  const shelf = createShelf();
  const offer = createWaiting(actions);
  const rope = tie(actions);
  const parts = [title, shelf, store, build, offer, rope, night, pace, dial];
  const top = h('div', { class: 'bar top' }, title.el, shelf.el, store.el);
  const watch = h('div', { class: 'watch' }, night.el, pace.el, dial.el);
  const bottom = h('div', { class: 'bar bottom' }, build.el, offer.el, rope.el, watch);
  const el = h('div', { class: 'hud' }, top, bottom);
  const showBottom = show(bottom);
  return {
    standing(root) {
      const o = root.getBoundingClientRect();
      // Some are put away for the night, but they will be back.
      const away = [bottom, night.el, build.el].filter((x) => x.hasAttribute('hidden'));
      for (const x of away) x.removeAttribute('hidden');
      const offered = !offer.el.hasAttribute('hidden');
      offer.el.toggleAttribute('hidden', true);
      // Room for all the gifts of a run from the start, so that taking one moves no name.
      const pegs = shelf.stretch(true) ? [shelf.el] : [];
      const always = [title.el, ...pegs, store.el, dial.el];
      const out = [...always, night.el, build.el].map((part) => {
        const r = part.getBoundingClientRect();
        return { x: r.left - o.left - CLEAR, y: r.top - o.top - CLEAR, w: r.width + CLEAR * 2, h: r.height + CLEAR * 2, always: always.includes(part) };
      });
      shelf.stretch(false);
      offer.el.toggleAttribute('hidden', !offered);
      for (const x of away) x.setAttribute('hidden', '');
      return out;
    },
    el, top, bottom, furniture: [title.el, shelf.el, store.el, night.el, dial.el], tray: build.el, rope: rope.el,
    update(s, view, progress) {
      showBottom(s.phase === 'day' || s.phase === 'dusk' || s.phase === 'night' || waiting(s, view));
      for (const p of parts) p.update(s, view, progress);
    },
  };
}
