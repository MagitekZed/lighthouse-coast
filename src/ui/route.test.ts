import { aheadOf, answerStop, chooseCoast, choicesOf, giveIn, isSeen, leaveCoast, newRun, stepRun, tradeOf, type Run } from '../game/run';
import { planOf, RUN_LEGS } from '../game/maps/run';
import { STOP_IDS, STOPS, type ChoiceId, type StopId } from '../game/stops';
import { LAST_IDS, LASTS, TWIST_IDS, TWISTS } from '../game/twists';
import { lastOf } from '../game/run';
import { beginDay, lightLamps } from '../game/session';
import { decline, until } from '../game/testkit';
import { coursesOf, marked, onlyAhead, spotsOf, way } from './route';
import { fakePage, happen, within } from './testkit';

const states = (run: Run): string[] => spotsOf(run).map((leg) => leg.map((c) => c.state).join(' '));
/** The coast in play to its last dawn, whatever becomes of its ships. */
function keep(run: Run): void {
  for (;;) {
    const s = run.session;
    s.lives = 99;
    decline(s);
    lightLamps(s);
    until(s, s.nightIndex === 2 ? 'won' : 'dawn');
    if (s.phase === 'won') break;
    decline(s);
    beginDay(s);
  }
  leaveCoast(run);
}
/** A run like any other, but for the stop on every road there is. */
const calling = (seed: number, stop: StopId): Run => {
  const drawn = newRun(seed);
  return { ...drawn, ways: drawn.ways.map((places) => places.map((p) => ({ ...p, roads: p.roads.map((r) => ({ ...r, stop })) }))) };
};
/** Sail on by the `i`th road, giving this answer on the way or whatever is offered last. */
function onward(run: Run, i = 0, say?: ChoiceId): void {
  chooseCoast(run, i);
  if (run.stage === 'stop') answerStop(run, say ?? choicesOf(run).filter((c) => c.refusal === null).at(-1)!.choice);
}
function lose(run: Run): void {
  run.session.lives = 0;
  run.session.phase = 'lost';
  stepRun(run, 0);
}
const nameOf = (leg: number, coast: string): string => planOf({ leg, coast }).chart.name;

beforeEach(fakePage);
afterEach(() => { vi.unstubAllGlobals(); });

describe('the map of the way', () => {
  it('shows what may be chosen, what was, what is behind, and only the water of all the rest, at every stage', () => {
    const run = newRun(3);
    const roads = run.ways[1]!.map((_, i) => run.ways[0]![1]!.roads.some((r) => r.to === i));
    const second = (yes: string, no = 'hidden'): string => roads.map((x) => (x ? yes : no)).join(' ');
    const third = 'hidden hidden hidden';
    expect(states(run)).toEqual(['open open open', 'hidden hidden hidden hidden', third, 'hidden']);
    chooseCoast(run, 1);
    expect(states(run)).toEqual(['passed here passed', 'hidden hidden hidden hidden', third, 'hidden']);
    keep(run);
    expect(states(run)).toEqual(['passed kept passed', second('open'), third, 'hidden']);
    chooseCoast(run, 0);
    const chosen = (it: string): string => second('open').replace('open', it).replace('open', 'passed');
    expect(states(run)).toEqual(['passed kept passed', chosen('next'), third, 'hidden']);
    answerStop(run, choicesOf(run).at(-1)!.choice);
    expect(states(run)).toEqual(['passed kept passed', chosen('here'), third, 'hidden']);
    lose(run);
    expect(run.stage).toBe('over');
    // And then what might have been.
    expect(states(run)).toEqual(['passed kept passed', chosen('lost').replaceAll('hidden', 'known'), 'known known known', 'known']);
    expect(giveIn(run)).toBe(false);
  });

  it('knows which road was sailed, which are open and which are out of reach, and names a stop only on roads that were the keeper\'s to choose', () => {
    const run = newRun(5);
    chooseCoast(run, 0);
    keep(run);
    const on = (leg: number, state: string) => coursesOf(run).filter((c) => c.leg === leg && c.state === state);
    expect(on(0, 'open').map((c) => c.stop)).toEqual(run.ways[0]![0]!.roads.map((r) => r.stop));
    expect(on(0, 'shut').every((c) => c.stop === null)).toBe(true);
    // Nobody can come any more to two of the four, nor sail on from there.
    expect(on(1, 'beyond')).toHaveLength(4);
    expect([...on(1, 'beyond'), ...on(1, 'shut')].every((c) => c.stop === null)).toBe(true);
    onward(run, 1);
    expect(on(0, 'taken')).toMatchObject([{ from: 0, to: run.path[1], stop: run.calls[0] }]);
    lose(run);
    expect(coursesOf(run).every((c) => c.stop !== null)).toBe(true);
  });

  it('shows the ship that was let go on the last coast, once that is in sight', () => {
    const run = calling(3, 'rich');
    onward(run);
    keep(run);
    onward(run, 0, 'still');
    expect(states(run)[3]).toBe('hidden');
    keep(run);
    onward(run, 1, 'guide');
    keep(run);
    const [last] = spotsOf(run)[3]!;
    if (last!.state !== 'open') throw new Error('the last coast is not in sight');
    expect(last!.leg.nights[2]!.ships.at(-1)!.kind).toBe('derelict');
    expect(tradeOf(last!.leg).ships).toBe(tradeOf(run.ways[3]![0]!).ships + 1);
    expect(way(run, () => {}).el.outerHTML).toContain('A derelict on night 3');
  });

  it('gives nothing away of what is hidden, in no letter of the page', () => {
    let looked = 0;
    const look = (run: Run): void => {
      const html = [way(run, () => {}), way(run, null)].map((x) => x.el.outerHTML).join('');
      const seen = { coasts: new Set<string>(), stops: new Set<StopId>(coursesOf(run).flatMap((c) => c.stop ?? [])) };
      const places = run.ways.flatMap((row, leg) => row.map((p, i) => ({ ...p, seen: isSeen(run, leg, i) })));
      for (const p of places) if (p.seen) seen.coasts.add(p.coast);
      for (const { chart } of RUN_LEGS.flat()) {
        if (seen.coasts.has(chart.id)) continue;
        expect(html).not.toContain(chart.name);
        expect(html).not.toContain(chart.id);
      }
      // A stop has the same name wherever it lies, so what is told of it is told of the road in sight.
      for (const id of STOP_IDS) if (!seen.stops.has(id)) for (const word of [STOPS[id].name, STOPS[id].offers, `icons/${id}`]) expect(html).not.toContain(word);
      // A twist is told only of the coasts in sight that have it; the night that ends the watch always, and no other.
      const twists = new Set(places.flatMap((p) => (p.seen && p.twist ? [p.twist] : [])));
      for (const id of TWIST_IDS) for (const word of [TWISTS[id].name, TWISTS[id].text, `icons/${id}"`]) if (!twists.has(id)) expect(html).not.toContain(word);
      for (const id of LAST_IDS) expect(html.includes(LASTS[id].name)).toBe(id === lastOf(run));
      // Nor does anything else on it change with what is hidden: put others there and the page is the same.
      const known = new Set(coursesOf(run).filter((c) => c.stop !== null).map((c) => `${c.leg} ${c.from} ${c.nth}`));
      const others: Run = { ...run, ways: run.ways.map((row, leg) => row.map((p, i) => {
        const roads = p.roads.map((r, nth) => (known.has(`${leg} ${i} ${nth}`) ? r : { ...r, stop: STOP_IDS[(STOP_IDS.indexOf(r.stop) + 1) % STOP_IDS.length]! }));
        if (isSeen(run, leg, i)) return { ...p, roads };
        const other = RUN_LEGS[leg]!.find((c) => c.chart.id !== p.coast)!;
        return { ...p, roads, coast: other.chart.id, lanes: other.ways[0]!.lanes, seed: 1, flip: 'plain' as const, nights: p.nights.slice(1), ...(p.twist && { twist: TWIST_IDS.find((t) => t !== p.twist)! }) };
      })) };
      expect([way(others, () => {}), way(others, null)].map((x) => x.el.outerHTML).join('')).toBe(html);
      if (places.some((p) => !p.seen)) looked++;
    };
    for (const seed of [1, 2, 3, 4]) {
      const run = newRun(seed);
      look(run);
      for (const road of [seed % 3, seed % 2, 0, 1]) {
        chooseCoast(run, road);
        look(run);
        if (run.stage === 'stop') answerStop(run, choicesOf(run).filter((c) => c.refusal === null && c.choice !== 'ask').at(-1)!.choice);
        look(run);
        keep(run);
        look(run);
      }
    }
    expect(looked).toBeGreaterThan(40);
  });

  it('says what a twist does on every card where one decides, and only its name once that is behind', () => {
    let seen = 0;
    for (const seed of [1, 2, 3]) {
      const run = newRun(seed);
      onward(run);
      keep(run);
      const said = (): string => way(run, () => {}).el.outerHTML;
      for (const { leg } of aheadOf(run)) if (leg.twist) { seen++; expect(said()).toContain(TWISTS[leg.twist].text); }
      const { twist } = aheadOf(run)[0]!.leg;
      onward(run);
      if (twist) expect([said().includes(TWISTS[twist].name), said().includes(TWISTS[twist].text)]).toEqual([true, false]);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('names the last night at the last coast from the first minute, with what it does, and on that coast\'s own card once it is in sight', () => {
    const run = newRun(4);
    const { name, text } = LASTS[lastOf(run)];
    const said = (): string => way(run, () => {}).el.outerHTML;
    expect([said().includes(name), said().split(text).length - 1]).toEqual([true, 1]);
    onward(run);
    for (let k = 0; k < 2; k++) { keep(run); onward(run); }
    keep(run);
    // There the whole of it stands on the card, and is not said over again below.
    expect(said().split(text).length - 1).toBe(1);
    expect(said()).toContain(`${name}, on night 3.`);
  });

  it('tells whoever cannot see it what is known of a place, and no more', () => {
    const run = newRun(2);
    const said = within(way(run, () => {}).el, (x) => x.classList.contains('token')).map((x) => x.getAttribute('aria-label'));
    expect(said).toEqual(run.ways.slice(1).flatMap((row, k) => row.map((p) => `Coast ${k + 2}: ${p.water} water, not yet known`)));
  });

  it('shows the water of every coast on its card, sailed, passed by or only heard of, and says it too', () => {
    const run = newRun(3);
    onward(run);
    keep(run);
    onward(run);
    lose(run);
    const cards = within(way(run, null).el, (x) => x.classList.contains('small'));
    expect(cards.length).toBe(run.ways.flat().length);
    for (const card of cards) {
      const [seal, ...more] = within(card as unknown as Element, (x) => x.classList.contains('counter'));
      expect(more).toEqual([]);
      const water = seal!.getAttribute('data-water');
      expect(card.outerHTML.toLowerCase()).toContain(`${water} water.`);
    }
  });

  it('shows every coast and every stop once the Old Pilot has marked it', () => {
    const run = calling(6, 'pilot');
    onward(run);
    keep(run);
    onward(run, 0, 'ask');
    expect(states(run).join(' ')).not.toContain('hidden');
    const html = way(run, null).el.outerHTML;
    for (const p of run.ways.flat()) expect(html).toContain(nameOf(p.leg, p.coast));
    expect(html).not.toContain('icons/call');
  });

  it('shows where the way on that is marked leads, or the one that is pointed at for as long as it is', () => {
    const run = newRun(7);
    const asked: number[] = [];
    const map = way(run, (i) => asked.push(i));
    const buttons = within(map.el, (x) => x.tag === 'button');
    const led = (): number[] => within(map.el, (x) => x.classList.contains('token')).slice(0, 4).flatMap((x, i) => (x.classList.contains('led') ? [i] : []));
    const from = (i: number): number[] => run.ways[0]![i]!.roads.map((r) => r.to);
    expect(buttons).toHaveLength(3);
    map.mark(null);
    expect(led()).toEqual([]);
    happen(buttons[2]!, 'click');
    expect(asked).toEqual([2]);
    map.mark(2);
    expect(led()).toEqual(from(2));
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    happen(buttons[0]!, 'pointerenter', { pointerType: 'mouse' });
    expect(led()).toEqual(from(0));
    happen(buttons[0]!, 'pointerleave');
    expect(led()).toEqual(from(2));
    happen(buttons[1]!, 'focus');
    expect(led()).toEqual(from(1));
  });

  it('asks for a road where two of them lead to one coast, and says which', () => {
    const run = newRun(4);
    onward(run);
    for (let k = 0; k < 2; k++) { keep(run); onward(run); }
    expect(onlyAhead(run)).toBeNull();
    keep(run);
    const [a, b] = aheadOf(run);
    const last = nameOf(3, a!.leg.coast);
    expect([onlyAhead(run), a!.to, b!.to]).toEqual([last, 0, 0]);
    expect([marked(run, 0), marked(run, 1), marked(run, null)]).toEqual([`${last} by way of ${STOPS[a!.stop!].name}`, `${last} by way of ${STOPS[b!.stop!].name}`, null]);
    const buttons = within(way(run, () => {}).el, (x) => x.tag === 'button');
    expect(buttons.map((x) => x.outerHTML.includes(STOPS[a!.stop!].name))).toEqual([true, false]);
  });
});
