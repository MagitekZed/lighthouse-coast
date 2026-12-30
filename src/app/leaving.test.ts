import type { Account } from '../game/run';
import { beatsOf, incomeOf, toldBy } from './leaving';

const account = (a: Partial<Account>): Account => ({
  coast: 'two-clocks', name: 'Two Clocks', nights: 3, home: 16, clean: 14, lost: 1, lanterns: 4,
  income: { ships: 30, stipend: 12, fields: 8, sent: 0, quay: 0, commission: 69 },
  commission: { kept: 35, clean: 14, lanterns: 20 }, fields: 1, gifts: [], crew: [], unspent: 52, carried: 40, ...a,
});
const end = (a: Account): number => beatsOf(a).at(-1)!.at;

describe('the count on leaving a coast', () => {
  it('starts from what is in the casks and ends on what the next coast begins with', () => {
    const a = account({});
    expect(toldBy(a, 0)).toMatchObject({ aboard: 52, done: false });
    expect(toldBy(a, end(a))).toMatchObject({ aboard: 40 + 69, done: true });
    expect(toldBy(a, Infinity).aboard).toBe(109);
  });

  it('tells every ship and lantern, in order, and never keeps the keeper long', () => {
    const a = account({ clean: 40, commission: { kept: 35, clean: 40, lanterns: 20 } });
    const beats = beatsOf(a);
    expect(beats.filter((b) => b.part === 'ship')).toHaveLength(40);
    expect(beats.filter((b) => b.part === 'lantern')).toHaveLength(4);
    expect(beats.every((b, i) => i === 0 || b.at >= beats[i - 1]!.at)).toBe(true);
    expect(end(a)).toBeLessThan(10);
  });

  it('lands on the whole sum whatever a ship is worth', () => {
    for (const [clean, oil] of [[7, 10], [3, 1], [0, 0]] as const) {
      const a = account({ clean, commission: { kept: 35, clean: oil, lanterns: 20 } });
      expect(toldBy(a, Infinity).aboard).toBe(40 + 35 + oil + 20);
    }
  });

  it('leaves out what brought in nothing', () => {
    expect(incomeOf(account({})).map(([k]) => k)).toEqual(['Paid by ships', 'Fields here', 'Harbour stipend']);
    // In quarantine what the harbour paid was no stipend.
    expect(incomeOf(account({}), true).map(([k]) => k)).toEqual(['Paid by ships', 'Fields here', 'Paid on arrival']);
    // The man on the quay may have taken more than he gave.
    const a = account({});
    expect(incomeOf({ ...a, income: { ...a.income, quay: -16 } }).at(-1)).toEqual(['The man on the quay', -16]);
  });
});
