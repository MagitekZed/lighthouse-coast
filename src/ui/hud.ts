// The furniture around the chart: title block, stores, build tray, tonight, dial and speed.
import { partIndex, runInPlay, shownPart, type Actions, type Panel, type View } from '../app/view';
import type { Session } from '../game/session';
import type { Weather } from '../game/types';
import { basePrice } from '../game/build';
import { tollOf } from '../game/night';
import { canUse, DAWN_READY, nightUpkeep } from '../game/session';
import { createShelf, createWaiting, waiting } from './gifts';
import { FIX_TIME } from '../game/tuning';
import { attr, button, differ, h, show, text, type Part } from './dom';
import { createDial } from './dial';
import { icon, lantern } from './dress';
import { chosenText, createStrip, type Strip } from './strip';
import { isRisky, linerText, newsReader } from './tonight';
import {
  BUILD_NAME, BUILD_ORDER, burnText, convoy, crewsText, fedLamps, handText, isWarning, kindText, nightWords, priceText, takingsOf, tideText,
  tomorrowText, verdictText, weatherText,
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
  const coast = h('span', { class: 'coast' });
  const night = h('span');
  const when = h('p', { class: 'when' }, coast, night);
  // What has just changed in the night is told here for a few seconds, where it covers no water and asks for no answer.
  const news = h('p', { class: 'news', role: 'status' });
  const el = h('header', { class: 'paper title-block' }, name, when, news);
  const setName = text(name);
  const setCoast = text(coast);
  const setNight = text(night);
  const setNews = text(news);
  const telling = attr(el, 'data-news');
  const ending = attr(when, 'data-last');
  const read = newsReader();
  return {
    el,
    update(s, view) {
      setName(s.map.name);
      const [which, on] = nightWords(s);
      setCoast(which);
      setNight(on);
      ending(String(s.def.last !== undefined));
      const now = s.phase === 'night' && s.night ? read(s.night, s.buildings, view.speed) : null;
      setNews(now ?? '');
      telling(String(now !== null));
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
      const matters = s.phase === 'day' || s.phase === 'dusk' || s.phase === 'night';
      const said = handText(s);
      setHand(matters ? said : '');
      setDry(String(said === '0 s of hand'));
      const lit = Math.max(0, s.lives - (s.phase === 'night' && s.night ? tollOf(s.night) : 0));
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

function tonight(actions: Actions): Strip {
  const ships = h('p', { class: 'ships' });
  const tide = h('span');
  const arrow = icon('tide');
  const weather = h('p', { class: 'fact' });
  const forecast = h('p', { class: 'forecast', 'aria-live': 'polite' });
  const burn = h('p', { class: 'burn' });
  const liner = h('p', { class: 'forecast great' });
  // On a phone an open card leaves room for one line more, and this is the one that goes with the marks on the chart.
  const during = h('p', { class: 'during', 'aria-live': 'polite' });
  const hours = createStrip(actions);
  const go = button('primary', () => actions.lightLamps(), 'Light the lamps');
  const after = icon('tide');
  const el = h('section', { class: 'paper tonight', 'aria-label': 'Tonight' },
    h('div', { class: 'conditions' }, ships, h('div', { class: 'facts' }, h('p', { class: 'fact' }, arrow, after, tide), weather)),
    h('div', { class: 'verdict' }, forecast, liner, burn), go, during, hours.el);

  const visible = show(el);
  const setLast = attr(el, 'data-last');
  // It keeps its room while a gift waits, so the panel does not change size when one is taken.
  const canGo = differ<boolean>((v) => { go.style.visibility = v ? '' : 'hidden'; });
  const setWeather = differ<string>((t) => { weather.replaceChildren(icon(t.split('|')[0] as Weather), t.split('|')[1]!); });
  const setShips = differ<Session['def']>((def) => {
    ships.replaceChildren(...convoy(def).map((c) => h('span', {}, icon(c.kind), kindText(c.kind, c.count))));
    after.style.transform = `rotate(${def.currentDir + Math.PI}rad)`;
  });
  const setArrow = differ<number>((a) => { arrow.style.transform = `rotate(${a}rad)`; });
  const showAfter = differ<boolean>((v) => { after.toggleAttribute('hidden', !v); });
  const setTide = text(tide);
  // Only worth saying once the crews are no longer the usual sort.
  const crews = h('p', { class: 'fact crews' });
  weather.after(crews);
  const showCrews = show(crews);
  const setTold = attr(crews, 'data-told');
  const tomorrow = h('p', { class: 'tomorrow' });
  ships.parentElement!.append(tomorrow);
  const showTomorrow = show(tomorrow);
  const setTomorrow = text(tomorrow);
  const setCrews = differ<string>((t) => { crews.replaceChildren(icon('sloop'), t); });
  const setForecast = text(forecast);
  const setWarning = attr(forecast, 'data-warning');
  const setBurn = text(burn);
  const setShort = attr(burn, 'data-short');
  const showLiner = show(liner);
  const setLiner = text(liner);
  const setPeril = attr(liner, 'data-warning');
  const showDuring = show(during);
  const setDuring = text(during);
  const setCost = attr(during, 'data-warning');
  return {
    el,
    stretch: hours.stretch,
    update(s, view, progress) {
      visible(s.phase === 'day');
      if (s.phase !== 'day') return;
      canGo(s.boons.length === 0);
      setShips(s.def);
      setLast(s.def.last ?? '');
      const now = view.ghost?.forecast ?? s.forecast;
      const part = shownPart(now, view);
      const sea = part?.hour.sea;
      setTide(tideText(s.def, s.rules, sea));
      setArrow(sea ? Math.atan2(sea.currentY, sea.currentX) : s.def.currentDir);
      showAfter(!sea && s.def.last === 'storm');
      setWeather(`${s.def.weather}|${weatherText(s.def.weather, s.rules)}`);
      const keep = sea?.fixTime ?? s.rules.fixTime;
      showCrews(keep !== FIX_TIME);
      setCrews(crewsText(keep));
      setTold(String(sea !== undefined && sea.fixTime !== s.rules.fixTime));
      const next = tomorrowText(s);
      showTomorrow(next !== null);
      setTomorrow(next ?? '');
      const her = linerText(now, s);
      // Where there is more to say of tonight than one line, all of it goes by the same forecast.
      const told = her !== null || now.parts.length > 0 || s.forecast.parts.length > 0 ? now : s.forecast;
      setForecast(verdictText({ map: s.map, def: s.def, rules: s.rules, forecast: told }));
      setWarning(String(isWarning(told)));
      showLiner(her !== null);
      setLiner(her ?? '');
      setPeril(String((now.liner ?? 0) > 0));
      const chosen = partIndex(now, view);
      // Where and when she comes can be seen on the chart, and is said again once the card is closed.
      const said = chosenText(s, view) || her?.replace(/, by .*? around midnight/, '') || '';
      showDuring(said !== '');
      setDuring(said);
      setCost(String(chosen === null ? (now.liner ?? 0) > 0 : isRisky(now, chosen)));
      hours.update(s, view, progress);
      const need = nightUpkeep(s);
      setBurn(burnText(need, Math.floor(s.oil), s.buildings.filter((b) => b.kind === 'lamp').length, fedLamps(s.buildings, s.rules).length));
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
  /** Does any night on this coast change part-way? */
  let changes = false;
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
      if (changes) night.stretch(true);
      const always = [title.el, ...pegs, store.el, dial.el];
      const out = [...always, night.el, build.el].map((part) => {
        const r = part.getBoundingClientRect();
        return { x: r.left - o.left - CLEAR, y: r.top - o.top - CLEAR, w: r.width + CLEAR * 2, h: r.height + CLEAR * 2, always: always.includes(part) };
      });
      shelf.stretch(false);
      if (changes) night.stretch(false);
      offer.el.toggleAttribute('hidden', !offered);
      for (const x of away) x.setAttribute('hidden', '');
      return out;
    },
    el, top, bottom, furniture: [title.el, shelf.el, store.el, night.el, dial.el], tray: build.el, rope: rope.el,
    update(s, view, progress) {
      changes = s.rules.badOil || s.map.nights.some((n) => n.last === 'storm' || n.last === 'dark');
      showBottom(s.phase === 'day' || s.phase === 'dusk' || s.phase === 'night' || waiting(s, view));
      for (const p of parts) p.update(s, view, progress);
    },
  };
}
