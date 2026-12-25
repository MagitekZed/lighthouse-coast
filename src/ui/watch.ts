// The Long Watch before it sails, or while it waits: what it is, the coasts ahead and the best so far.
import type { Actions } from '../app/view';
import { giftsOf, type Run } from '../game/run';
import type { GiftId } from '../game/gifts';
import { CAMPAIGN } from '../game/maps';
import { attr, button, differ, h, show, sureButton, text, type Part } from './dom';
import { giftList } from './gifts';
import { landing } from './notes';
import { route } from './route';
import { coastText, plural, RUN_TERMS, watchText } from './words';

export function createWatch(actions: Actions): Part {
  const terms = h('ul', { class: 'terms' }, ...RUN_TERMS.map((t) => h('li', {}, t)));
  const where = h('p', { class: 'sentence' });
  const gifts = h('div');
  const coasts = h('div', { class: 'coasts' });
  const go = button('primary', () => actions.playRun());
  const over = sureButton('Start over', 'Press again to end this watch and begin another', () => actions.newRun());
  const best = h('ol', { class: 'watches' });
  const record = h('section', { class: 'record', 'aria-label': 'Best watches' }, h('h2', {}, 'Best watches'), best);
  const lesson = h('p', { class: 'lesson' }, 'New to the coast? The campaign teaches it one light at a time.');
  const el = h('main', { class: 'charts', 'data-plate': 'day' },
    h('div', { class: 'index voyage' },
      h('header', {}, h('h1', {}, 'The Long Watch'), button('plain', () => actions.openTitle(), 'Back')),
      terms, where, gifts, coasts, h('footer', {}, h('div', { class: 'go' }, go, over.el), record, lesson)));
  const visible = show(el);
  const setGo = text(go);
  const setWhere = text(where);
  const parts = [terms, where, over.el, record, lesson].map((x) => show(x));
  const [showTerms, showWhere, showOver, showRecord, showLesson] = parts as [typeof visible, typeof visible, typeof visible, typeof visible, typeof visible];
  const setBest = differ<string>((v) => { best.replaceChildren(...v.split('|').map((w) => h('li', {}, w.charAt(0).toUpperCase() + w.slice(1)))); });
  const setGifts = differ<string>((v) => gifts.replaceChildren(...(v ? [giftList(v.split(' ') as GiftId[], 'Gifts aboard')] : [])));
  let open = false;
  let waiting: Readonly<Run> | null = null;
  const draw = differ<string | null>(() => coasts.replaceChildren(route(waiting)));
  return {
    el,
    update(_s, view, progress) {
      const now = view.screen === 'watch';
      visible(now);
      if (!now) over.reset();
      const opening = now && !open;
      open = now;
      if (!now) return;
      const { run } = view;
      waiting = run;
      draw(run && `${run.seed} ${run.stage} ${run.leg} ${run.session.nightIndex}`);
      showTerms(run === null);
      showWhere(run !== null);
      showOver(run !== null && run.stage !== 'over');
      setGifts(run ? giftsOf(run).join(' ') : '');
      setGo(!run ? 'Begin the watch' : run.stage === 'over' ? 'See how it ended' : 'Carry on the watch');
      if (run) {
        const { session: s } = run;
        setWhere(run.stage === 'leaving' ? `${s.map.name} is kept. The boat is loaded and ready to sail on.`
          : run.stage === 'over' ? 'This watch has ended.'
          : `Your watch waits at ${s.map.name}, night ${s.nightIndex + 1} of ${s.map.nights.length}, with ${Math.floor(s.oil)} oil and ${plural(s.lives, 'lantern')}.`);
      }
      showRecord(progress.watches.length > 0);
      setBest(progress.watches.map(watchText).join('|'));
      showLesson(run === null && progress.watches.length === 0 && !progress.marks[CAMPAIGN[0]!.id]?.kept);
      if (opening) go.focus();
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
      setLeg(coastText(s.map.run!.leg));
      setName(s.map.name);
      setBlurb(s.map.blurb);
    },
  };
}
