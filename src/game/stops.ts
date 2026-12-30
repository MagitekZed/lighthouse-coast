// The stops between the coasts of a run. Each asks one question, whose best answer depends on how
// the run is being kept. All that an answer will do is said before it is given.
import { TRADE_IDS, TRADES, type TradeId } from './crew';
import { clash, GIFT_IDS, GIFTS, type GiftId } from './gifts';
import { rng } from './rng';
import { RUN, STOP } from './tuning';

export type StopId = 'slack' | 'quay' | 'seed' | 'rich' | 'pilot' | 'hull' | 'chandler' | 'yard' | 'waiting' | 'anchorage' | 'opposite';
export type ChoiceId =
  | 'sleep' | 'watch' | 'back' | 'advance' | 'sell' | 'dress' | 'row' | 'guide' | 'still' | 'pass'
  | 'ask' | 'chart' | 'log' | 'casks' | 'lens' | 'bell' | 'lantern' | 'pawn' | 'learn' | 'learn2'
  | 'neap' | 'spring' | 'sloops' | 'freighters' | 'swap' | 'swap2';
/** What was agreed on the quay. */
export type Pledge = 'back' | 'advance';

export interface StopDef {
  readonly name: string;
  /** What is met there. */
  readonly scene: string;
  /** What it offers, in a word or two, for whoever is still choosing the way. */
  readonly offers: string;
}
export const STOPS: Readonly<Record<StopId, StopDef>> = {
  slack: { name: 'Slack Water', scene: 'No tide tonight. The crew want to sleep.', offers: 'Rest, or a little oil' },
  quay: { name: 'The Man on the Quay', scene: 'He would like to know how sure you are.', offers: 'A bet on yourself' },
  seed: { name: 'The Seed Ship', scene: 'Her ledger lists all that your fields will still send.', offers: 'A trade in fields' },
  rich: { name: 'The Rich Ship', scene: 'She is low in the water and off her course. Nobody else has seen her.', offers: 'Honest money, or a lot of it' },
  pilot: { name: 'The Old Pilot', scene: 'He has sailed every coast from here on, and he likes to talk.', offers: 'Word of what lies ahead' },
  hull: { name: 'The Hull on the Bar', scene: 'A wreck, dry until the tide turns. You have time to carry off one thing.', offers: 'One load of salvage' },
  chandler: { name: 'The Chandler', scene: 'His shop is full of lanterns, and he buys as gladly as he sells.', offers: 'A lantern more, or one less' },
  yard: { name: 'The Yard', scene: 'There is no work here this winter. For a little oil, somebody would teach your crew a trade.', offers: 'A trade for your crew' },
  waiting: { name: 'The Waiting Ground', scene: 'Ships lie at anchor here until the tide suits them.', offers: 'An easier tide, or a harder one' },
  anchorage: { name: 'The Anchorage', scene: 'These ships have waited nine days for somebody to light them in.', offers: 'More ships, and their money' },
  opposite: { name: 'The Light Opposite', scene: 'A lamp across the sound answers yours, one turn late.', offers: 'One gift for another' },
};
export const STOP_IDS = Object.keys(STOPS) as StopId[];

/** What a choice does. Plain data, kept with the run. */
export interface Answer {
  readonly stop: StopId;
  readonly choice: ChoiceId;
  /** Oil it brings aboard, or takes. */
  readonly oil: number;
  /** Oil it adds to what every later dawn brings. */
  readonly sends: number;
  /** A trade it teaches the crew. */
  readonly learns?: TradeId;
  /** A gift it sends away, and the one that comes back. */
  readonly gives?: GiftId;
  readonly takes?: GiftId;
}
export interface Choice extends Answer {
  readonly name: string;
  readonly text: string;
  /** Why it cannot be chosen; null if it can. */
  readonly refusal: string | null;
}

/** How things stand with a run that calls at a stop. */
export interface Call {
  /** Oil it would begin the next coast with. */
  readonly aboard: number;
  /** Has the crew slept at one before? */
  readonly slept: boolean;
  /** Has the Rich Ship been let go before? */
  readonly letGo: boolean;
  /** Oil the fields left behind send at each dawn, and at how many dawns that can still be spent. */
  readonly sent: number;
  readonly dawns: number;
  /** Only one coast is left. */
  readonly last: boolean;
  readonly gifts: readonly GiftId[];
  readonly crew: readonly TradeId[];
  /** The next coast lies in uncharted water. */
  readonly uncharted: boolean;
  /** Ships pay nothing there. */
  readonly unpaid?: boolean;
  /** Draws what is held out where that is left to chance. It is the run's and the leg's, so nothing is drawn twice. */
  readonly seed: number;
}

const draw = <T>(xs: readonly T[], count: number, r: () => number): T[] => {
  const left = [...xs];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(r() * left.length), 1)[0]!);
};
/** The gifts that the light opposite would have, and what it sends for each. */
function swapsOf({ gifts, seed }: Call): { gives: GiftId; takes: GiftId }[] {
  const r = rng(seed);
  const sent: GiftId[] = [];
  return draw(gifts, 2, r).flatMap((gives) => {
    const rest = gifts.filter((g) => g !== gives);
    const [takes] = draw(GIFT_IDS.filter((id) => !gifts.includes(id) && !sent.includes(id) && !rest.some((g) => clash(g, id))), 1, r);
    if (takes === undefined) return [];
    sent.push(takes);
    return [{ gives, takes }];
  });
}

export function choicesAt(stop: StopId, call: Call): Choice[] {
  const { aboard, slept, letGo, sent, dawns, last, gifts, crew, uncharted, unpaid = false, seed } = call;
  const choice = (id: ChoiceId, name: string, text: string, oil = 0, sends = 0, refusal: string | null = null): Choice =>
    ({ stop, choice: id, oil, sends, name, text, refusal: refusal ?? (aboard + oil < 0 ? 'You have not the oil for it' : null) });
  const pass = (name: string): Choice => choice('pass', name, 'Nothing changes.');
  const great = gifts.includes('great');
  const paid = unpaid ? 'but no ship pays anything there' : 'and pay like any others';
  switch (stop) {
    case 'slack': return [
      choice('sleep', 'Sleep', 'Once, after a night that went badly, you may wake on its morning and keep it again. Not the last night of the watch.',
        0, 0, slept ? 'The crew has slept once already' : null),
      choice('watch', 'Keep watch', `${STOP.watch} oil comes aboard.`, STOP.watch),
    ];
    case 'quay': {
      const { back, advance } = STOP;
      return [
        choice('back', 'Back yourself', `Pay ${back.stake} oil now. If no ship touches bottom on the next coast's first two nights, he pays you ${back.wins}.`, -back.stake),
        choice('advance', 'Take his advance', `${advance.pays} oil now. At the next coast's first two dawns he takes ${advance.takes} for each ship that touched bottom, up to ${advance.most} in all.`, advance.pays),
        pass('Sign nothing'),
      ];
    }
    case 'rich': {
      const { guide, still } = STOP.rich;
      return [
        choice('guide', 'Light her in', `She pays you ${guide} oil.`, guide),
        choice('still', 'Keep your hands still', `${still} oil now. On the last night of the watch she sails again, with nobody at the wheel. She is as slow as a freighter, pays nothing, and once a light has left her keeps her course only half as long. A hand can save her. If she founders, she puts out a lantern.`,
          still, 0, letGo ? 'You have let her go once already' : null),
      ];
    }
    case 'pilot': {
      const { chart, log } = STOP.pilot;
      return [
        choice('ask', 'Let him talk', 'He marks your map with every coast and every stop that still lies ahead.'),
        choice('chart', 'Buy his soundings', `Pay ${chart} oil. Every channel on the next coast is charted from its first night${unpaid ? '' : ', and ships there still pay as they would for uncharted water'}.`,
          -chart, 0, !uncharted ? 'The next coast is charted already' : gifts.includes('blind') ? 'You have given up your charts' : null),
        choice('log', 'Sell him your log', `He pays ${log} oil to read what you have written down.`, log),
      ];
    }
    case 'hull': {
      const { casks, bell } = STOP.hull;
      return [
        choice('casks', 'Her casks', `${casks} oil comes aboard.`, casks),
        choice('lens', 'Her lens', 'The first lens you fit on the next coast is free.', 0, 0,
          great ? 'The great light takes no other lens' : crew.includes('lampwrights') ? 'Your lampwrights do as much already' : null),
        choice('bell', 'Her bell', `Pay ${bell} oil to raise it. The first bell buoy you lay on the next coast is free.`, -bell, 0,
          crew.includes('bellfounders') ? 'Your bellfounders do as much already' : null),
      ];
    }
    case 'chandler': {
      const { sells, buys } = STOP.chandler;
      return [
        choice('lantern', 'Buy a lantern', `Pay ${sells} oil. You begin the next coast with ${RUN.lanterns + 1} lanterns, not ${RUN.lanterns}.`, -sells),
        choice('pawn', 'Sell him one', `${buys} oil now. You begin the next coast with ${RUN.lanterns - 1} lanterns, not ${RUN.lanterns}.`, buys),
        pass('Only look round'),
      ];
    }
    case 'yard': {
      const open = TRADE_IDS.filter((id) => !crew.includes(id) && !(great && id === 'lampwrights') && !(last && sent === 0 && id === 'growers'));
      return [
        ...draw(open, 2, rng(seed)).map((id, i) => ({
          ...choice(i === 0 ? 'learn' : 'learn2', `Learn from the ${TRADES[id].name.toLowerCase()}`, `Pay ${STOP.yard[id]} oil. ${TRADES[id].text}`, -STOP.yard[id]), learns: id,
        })),
        pass('Wish them luck'),
      ];
    }
    case 'waiting': {
      const { berth, first } = STOP.tide;
      return [
        choice('neap', 'Wait for the neap', `Pay ${berth} oil for a berth. On the next coast the tide runs a sixth weaker, all three nights.`, -berth),
        choice('spring', 'Go out on the spring tide', `The others pay you ${first} oil to go first. On the next coast the tide runs a sixth stronger, all three nights.`, first, 0,
          gifts.includes('siren') ? 'No tide runs harder than yours already does' : null),
        pass('Sail on as you are'),
      ];
    }
    case 'anchorage': {
      const { sloops, freighters } = STOP.convoy;
      return [
        choice('sloops', 'Lead the sloops', `${sloops.pays} oil now. On the next coast's second night ${sloops.count} more sloops sail, ${paid}.`, sloops.pays),
        choice('freighters', 'Lead the freighters', `${freighters.pays} oil now. On the next coast's last night ${freighters.count} more freighters sail, ${paid}.`, freighters.pays),
        pass('Leave them at anchor'),
      ];
    }
    case 'opposite': return [
      ...swapsOf(call).map(({ gives, takes }, i) => ({
        ...choice(i === 0 ? 'swap' : 'swap2', `Send ${GIFTS[gives].name}`, `${GIFTS[takes].name} comes back. ${GIFTS[takes].text}`), gives, takes,
      })),
      pass('Cover your lamp'),
    ];
    case 'seed': {
      const owed = sent * dawns;
      const none = owed === 0 ? 'You have no fields behind you' : null;
      const adds = Math.max(1, Math.round(sent * STOP.dress.adds));
      const price = Math.max(1, Math.round(adds * dawns * (STOP.dress.costs / STOP.dress.adds)));
      const { row } = STOP;
      return [
        // Early on, a whole run's harvest in one purse would buy the next coast outright.
        last ? choice('sell', 'Sell the harvest', none ? 'Oil now, for most of what your fields would still send.' : `${Math.round(owed * STOP.sell)} oil now, and your fields send you nothing more. Left alone, they would send ${owed}.`, Math.round(owed * STOP.sell), -sent, none)
          : choice('dress', 'Dress the fields', none ? 'Pay oil now, and the fields behind you send half as much again.' : `Pay ${price} oil. The fields behind you send ${adds} more at every dawn: ${adds * dawns} by the end.`, -price, adds, none),
        choice('row', 'Buy a planted row', `Pay ${row.costs} oil. It sends ${row.sends} at each of the next coast's first two dawns, and then it is spent.`, -row.costs),
        pass('Wave her on'),
      ];
    }
  }
}

interface Touched { readonly scraped: number; readonly lost: number }
/**
 * What the man on the quay pays at this dawn, or takes if it is less than nothing. A ship has touched
 * bottom if she was pulled off the rocks or lost on them.
 */
export function settle(pledge: Pledge, before: readonly Touched[], tonight: Touched): number {
  const night = before.length;
  if (night >= STOP.nights) return 0;
  const touched = ({ scraped, lost }: Touched): number => scraped + lost;
  const past = before.reduce((n, r) => n + touched(r), 0);
  if (pledge === 'back') return night === STOP.nights - 1 && past + touched(tonight) === 0 ? STOP.back.wins : 0;
  return due(past) - due(past + touched(tonight)) || 0;
}
const due = (ships: number): number => Math.min(STOP.advance.most, ships * STOP.advance.takes);
/** The most he may still ask for on the advance. */
export const askable = (reports: readonly Touched[]): number =>
  STOP.advance.most - due(reports.slice(0, STOP.nights).reduce((n, r) => n + r.scraped + r.lost, 0));
/** Has the bet been lost already? */
export const forfeit = (reports: readonly Touched[]): boolean => reports.slice(0, STOP.nights).some((r) => r.scraped + r.lost > 0);
