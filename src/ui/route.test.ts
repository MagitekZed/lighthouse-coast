import { chooseCoast, answerStop, choicesOf, giveIn, leaveCoast, newRun, stepRun, type Run } from '../game/run';
import { beginDay, lightLamps } from '../game/session';
import { decline, until } from '../game/testkit';
import { callsOf } from './route';

const states = (run: Run): string[] => callsOf(run).map((leg) => leg.map((c) => c.state).join(' '));
/** The coast in play to its last dawn, whatever becomes of its ships. */
function keep(run: Run): void {
  for (;;) {
    const s = run.session;
    s.lives = 99;
    decline(s);
    lightLamps(s);
    until(s, s.nightIndex === 2 ? 'won' : 'dawn');
    if (s.phase === 'won') return;
    decline(s);
    beginDay(s);
  }
}

describe('the map of the way', () => {
  it('shows what may be chosen, what was, what is behind and what lies ahead, at every stage', () => {
    const run = newRun(3);
    expect(states(run)).toEqual(['open open', 'ahead ahead', 'ahead ahead', 'ahead']);
    chooseCoast(run, 1);
    expect(states(run)).toEqual(['passed here', 'ahead ahead', 'ahead ahead', 'ahead']);
    keep(run);
    leaveCoast(run);
    expect(states(run)).toEqual(['passed kept', 'open open', 'ahead ahead', 'ahead']);
    chooseCoast(run, 0);
    expect(states(run)).toEqual(['passed kept', 'ahead passed', 'ahead ahead', 'ahead']);
    answerStop(run, choicesOf(run).at(-1)!.choice);
    expect(states(run)).toEqual(['passed kept', 'here passed', 'ahead ahead', 'ahead']);
    run.session.lives = 0;
    run.session.phase = 'lost';
    stepRun(run, 0);
    expect(run.stage).toBe('over');
    expect(states(run)).toEqual(['passed kept', 'lost passed', 'unseen unseen', 'unseen']);
    expect(giveIn(run)).toBe(false);
  });
});
