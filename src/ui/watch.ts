// The Long Watch before it sails, or while it waits: what it is, the coasts ahead and the best so far.
import type { Actions } from '../app/view';
import { crewOf, giftsOf, purseOf, type Run } from '../game/run';
import type { GiftId } from '../game/gifts';
import type { TradeId } from '../game/crew';
import { CAMPAIGN } from '../game/maps';
import { LASTS } from '../game/twists';
import { attr, button, differ, h, show, sureButton, text, type Part } from './dom';
import { icon, lantern } from './dress';
import { crewList, giftList } from './gifts';
import { landing } from './notes';
import { marked, way, type Way } from './route';
import { coastText, lastName, plural, RUN_TERMS, watchText, waterAndTwist } from './words';

export function createWatch(actions: Actions): Part {
  const terms = h('ul', { class: 'terms' }, ...RUN_TERMS.map((t) => h('li', {}, t.icon === 'lantern' ? lantern() : icon(t.icon), h('span', {}, h('strong', {}, t.name), h('span', {}, t.means)))));
  const where = h('p', { class: 'sentence' });
  const aboard = h('div', { class: 'aboard-now' });
  const coasts = h('div', { class: 'coasts' });
  const go = button('primary', () => { if (waiting?.stage === 'setting-out') actions.sailOn(); else actions.playRun(); });
  const over = sureButton('Start over', 'Press again to end this watch and begin another', () => actions.newRun());
  const best = h('ol', { class: 'watches' });
  const record = h('section', { class: 'record', 'aria-label': 'Best watches' }, h('h2', {}, 'Best watches'), best);
  const lesson = h('p', { class: 'lesson' }, 'New to the coast? The campaign teaches it one light at a time.');
  const saved = h('p', { class: 'lesson' }, 'It is saved as you play, so you can leave at any moment and carry on later.');
  const el = h('main', { class: 'charts', 'data-plate': 'day' },
    h('div', { class: 'index voyage' },
      h('header', {}, h('h1', {}, 'The Long Watch'), button('plain', () => actions.openTitle(), 'Back')),
      terms, where, aboard, coasts, h('footer', {}, h('div', { class: 'go' }, go, over.el), record, h('div', { class: 'asides' }, lesson, saved))));
  const visible = show(el);
  const setGo = text(go);
  const setWhere = text(where);
  const parts = [terms, where, over.el, record, lesson, saved].map((x) => show(x));
  const [showTerms, showWhere, showOver, showRecord, showLesson, showSaved] = parts as [typeof visible, typeof visible, typeof visible, typeof visible, typeof visible, typeof visible];
  const setBest = differ<string>((v) => { best.replaceChildren(...v.split('|').map((w) => h('li', {}, w.charAt(0).toUpperCase() + w.slice(1)))); });
  /** The gifts and then the trades, each a list of names. */
  const setAboard = differ<string>((v) => {
    const [gifts, crew] = v.split('|').map((ids) => ids.split(' ').filter(Boolean)) as [GiftId[], TradeId[]];
    aboard.replaceChildren(...(gifts.length > 0 ? [giftList(gifts, 'Gifts aboard')] : []), ...crewList(crew ?? [], gifts));
    aboard.hidden = aboard.children.length === 0;
  });
  /** The run on show while this is open. */
  let shown: number | null | undefined;
  let waiting: Readonly<Run> | null = null;
  let map: Way | null = null;
  const draw = differ<string | null>(() => {
    // Between two coasts the way on is chosen on the sheet that asks for it, not here.
    map = waiting && way(waiting, waiting.stage === 'setting-out' ? (i) => actions.chooseCoast(i) : null);
    coasts.replaceChildren(...(map ? [map.el] : []));
  });
  return {
    el,
    update(_s, view, progress) {
      const now = view.screen === 'watch';
      visible(now);
      if (!now) over.reset();
      const { run } = view;
      // A new run in place of the old takes away the button that asked for it.
      const seed = now ? run?.seed ?? null : undefined;
      const opening = now && seed !== shown;
      shown = seed;
      if (!now) return;
      waiting = run;
      const fresh = !run || run.stage === 'setting-out';
      const first = run && marked(run, view.fork);
      // A gift may change what the coasts ahead will pay.
      draw(run && `${run.seed} ${run.stage} ${run.leg} ${run.session.nightIndex} ${run.answers.length} ${giftsOf(run).join()}`);
      map?.mark(view.fork ?? null);
      showTerms(fresh);
      showWhere(!fresh);
      showOver(!fresh && run.stage !== 'over');
      setAboard(fresh ? '|' : `${giftsOf(run).join(' ')}|${crewOf(run).join(' ')}`);
      setGo(fresh ? (first ? `Begin at ${first}` : 'Choose your first coast') : run.stage === 'over' ? 'See how it ended' : 'Carry on the watch');
      go.disabled = fresh && !first;
      if (!fresh) {
        const { session: s } = run;
        setWhere(run.stage === 'leaving' || run.stage === 'stop' ? `${s.map.name} is kept. The boat is loaded with ${purseOf(run)} oil and ready to sail on.`
          : run.stage === 'over' ? 'This watch has ended.'
          : `Your watch waits at ${s.map.name}, night ${s.nightIndex + 1} of ${s.map.nights.length}, with ${Math.floor(s.oil)} oil and ${plural(s.lives, 'lantern')}.`);
      }
      showRecord(progress.watches.length > 0);
      setBest(progress.watches.map(watchText).join('|'));
      showSaved(fresh && !view.unsaved);
      showLesson(fresh && progress.watches.length === 0 && !progress.marks[CAMPAIGN[0]!.id]?.kept);
      if (opening) (go.disabled ? coasts.querySelector<HTMLElement>('button') : go)?.focus();
    },
  };
}

/** The name of the coast just reached, large, until the keeper gets to work. */
export function createLandfall(): Part {
  const leg = h('span');
  const name = h('strong');
  const blurb = h('span');
  const el = h('div', { class: 'paper landfall', 'aria-hidden': 'true' }, leg, name, blurb);
  const setLeg = text(leg);
  const setName = text(name);
  const setBlurb = text(blurb);
  const shown = attr(el, 'data-shown');
  return {
    el,
    update(s, view) {
      const now = landing(s, view);
      shown(String(now));
      if (!now) return;
      const { last } = s.map.nights.at(-1)!;
      setLeg(`${coastText(s.map.run!.leg)}, ${waterAndTwist(s.map.run!).toLowerCase()}`);
      setName(s.map.name);
      // The last coast is remembered for its last night.
      setBlurb(last ? `It ends with ${lastName(last)}. ${LASTS[last].saying}` : s.map.blurb);
    },
  };
}
