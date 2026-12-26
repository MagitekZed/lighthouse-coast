import { answerStop, chooseCoast, choicesOf, leaveCoast, newRun, stepRun } from '../game/run';
import { isBest, watchOf, WATCHES_KEPT, withWatch, type Watch } from './watches';

const w = (coasts: number, home: number, lost = 0): Watch => ({ coasts, home, lost });

describe('the record of watches', () => {
  it('puts coasts before ships, and ships before losses', () => {
    const best = [w(1, 60), w(3, 20), w(3, 40, 9), w(3, 40, 2), w(0, 50), w(0, 0, 5)].reduce<Watch[]>((b, x) => withWatch(b, x), []);
    expect(best).toEqual([w(3, 40, 2), w(3, 40, 9), w(3, 20)]);
    expect(best).toHaveLength(WATCHES_KEPT);
  });
  it('knows a best watch, a draw included', () => {
    expect(isBest([], w(0, 0))).toBe(true);
    expect(isBest([w(2, 30)], w(2, 30))).toBe(true);
    expect(isBest([w(2, 30)], w(2, 29))).toBe(false);
  });
  it('remembers only watches that kept a coast', () => {
    expect(withWatch([], w(0, 9))).toEqual([]);
  });
  it('counts a coast from its last dawn on, whether or not it has been left', () => {
    const run = newRun(1);
    chooseCoast(run, 0);
    expect(watchOf(run)).toEqual(w(0, 0));
    run.session.phase = 'won';
    expect(watchOf(run)).toEqual(w(1, 0));
    leaveCoast(run);
    expect(watchOf(run)).toEqual(w(1, 0));
    chooseCoast(run, 0);
    expect(watchOf(run)).toEqual(w(1, 0));
    answerStop(run, choicesOf(run).at(-1)!.choice);
    expect(watchOf(run)).toEqual(w(1, 0));
    run.session.lives = 0;
    run.session.phase = 'lost';
    stepRun(run, 0);
    expect(run.stage).toBe('over');
    expect(watchOf(run)).toEqual(w(1, 0));
  });
});
