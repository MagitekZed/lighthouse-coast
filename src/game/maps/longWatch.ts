// Watch Island, the endless coast. Its id is older than its name.
import type { MapDef } from '../types';
import { COST, LASTING_FIELD } from '../tuning';
import { night, pts, sail } from './draw';

export const longWatch: MapDef = {
  id: 'long-watch',
  name: 'Watch Island',
  blurb: 'Nights without end.',
  land: [
    pts(560, 380, 640, 280, 780, 240, 920, 250, 1040, 330, 1090, 440, 1050, 550, 960, 590, 900, 530, 860, 450, 780, 450, 740, 540, 680, 600, 590, 570, 540, 480),
    pts(-10, -10, 330, -10, 380, 90, 300, 190, 160, 220, 90, 300, -10, 310),
    pts(1230, -10, 1200, 90, 1290, 190, 1430, 200, 1500, 290, 1610, 300, 1610, -10),
    pts(1610, 1010, 1610, 720, 1500, 730, 1420, 800, 1290, 820, 1200, 900, 1190, 1010),
    pts(-10, 700, 110, 690, 200, 760, 330, 790, 420, 880, 430, 1010, -10, 1010),
  ],
  ridges: [pts(700, 310, 820, 285, 940, 310, 960, 380, 840, 390, 710, 390)],
  meadows: [pts(965, 345, 1035, 365, 1062, 440, 1035, 535, 980, 555, 930, 470)],
  reefs: [
    { x: 410, y: 699, r: 24 }, { x: 444, y: 720, r: 14 }, { x: 622, y: 718, r: 18 }, { x: 321, y: 490, r: 22 },
    { x: 289, y: 471, r: 14 }, { x: 1279, y: 661, r: 22 }, { x: 1115, y: 707, r: 20 }, { x: 1145, y: 725, r: 14 },
    { x: 939, y: 742, r: 20 }, { x: 1225, y: 525, r: 22 }, { x: 1193, y: 506, r: 14 }, { x: 1058, y: 620, r: 16 },
    { x: 502, y: 322, r: 20 }, { x: 530, y: 340, r: 12 }, { x: 522, y: 514, r: 14 }, { x: 869, y: 775, r: 18 },
  ],
  banks: [
    { x: 746, y: 906, r: 22 }, { x: 764, y: 904, r: 25 }, { x: 782, y: 902, r: 26 }, { x: 800, y: 902, r: 26 }, { x: 817, y: 903, r: 26 }, { x: 835, y: 904, r: 24 }, { x: 852, y: 907, r: 21 }, { x: 869, y: 910, r: 18 },
    { x: 462, y: 262, r: 22 }, { x: 452, y: 278, r: 27 }, { x: 443, y: 294, r: 30 }, { x: 436, y: 311, r: 30 }, { x: 429, y: 327, r: 29 }, { x: 424, y: 344, r: 26 },
    { x: 662, y: 776, r: 30 }, { x: 651, y: 789, r: 28 }, { x: 632, y: 806, r: 24 },
    { x: 262, y: 610, r: 20 }, { x: 279, y: 613, r: 24 }, { x: 296, y: 617, r: 26 }, { x: 313, y: 619, r: 28 }, { x: 330, y: 622, r: 27 }, { x: 347, y: 624, r: 26 }, { x: 364, y: 626, r: 23 },
    { x: 1404, y: 594, r: 18 }, { x: 1424, y: 584, r: 28 }, { x: 1442, y: 580, r: 25 }, { x: 1460, y: 576, r: 24 }, { x: 1482, y: 568, r: 17 },
    { x: 1216, y: 614, r: 22 }, { x: 1200, y: 622, r: 24 }, { x: 1184, y: 634, r: 28 }, { x: 1174, y: 656, r: 22 }, { x: 1164, y: 676, r: 18 },
  ],
  harbour: { col: 20, row: 10 },
  lanes: [
    { name: 'Westerly', points: pts(0, 470, 200, 500, 400, 620, 600, 680, 760, 640, 820, 500) },
    { name: 'Easterly', points: pts(1600, 470, 1400, 520, 1200, 620, 1020, 690, 860, 640, 820, 500), opens: 1 },
    { name: 'Southerly', points: pts(1100, 1000, 1060, 900, 900, 850, 740, 800, 760, 700, 840, 620, 820, 500), opens: 7 },
    { name: 'Northerly', points: pts(700, 0, 620, 120, 470, 240, 440, 440, 520, 620, 700, 680, 820, 500), opens: 11 },
  ],
  nights: [
    night(180, 13, 'clear', sail(0, 'sloop', 4)),
    night(0, 13, 'clear', sail(0, 'sloop', 3), sail(1, 'sloop', 2)),
    night(180, 14, 'clear', sail(0, 'sloop', 3), sail(1, 'sloop', 3)),
  ],
  startOil: 46, stipend: 4, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 3,
  labels: [
    { text: 'Westerly', x: 130, y: 420, kind: 'water', size: 26 },
    { text: 'Easterly', x: 1460, y: 440, kind: 'water', size: 26 },
    { text: 'Southerly', x: 660, y: 900, kind: 'water', size: 24 },
    { text: 'Northerly', x: 560, y: 70, kind: 'water', size: 24 },
    { text: 'Watch Island', x: 645, y: 470, kind: 'land', size: 20 },
    { text: 'Sallowmere', x: 1005, y: 450, kind: 'land', size: 18 },
    { text: 'Farrow', x: 150, y: 120, kind: 'land', size: 26 },
    { text: 'Eastern Reach', x: 1450, y: 110, kind: 'land', size: 24 },
    { text: 'Skarn', x: 115, y: 800, kind: 'land', size: 26 },
    { text: 'Old Harry', x: 1520, y: 785, kind: 'land', size: 18 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'There is no last night on this watch. See how long the coast holds.' },
    { night: 0, when: 'placed', text: 'Easterly opens tomorrow.', at: { x: 1200, y: 617 } },
    { night: 2, when: 'day', text: 'Every third dawn offers one of two gifts.' },
    { night: 2, when: 'night', text: 'A night without a scratch relights a lantern.' },
    { night: 6, when: 'day', text: 'Southerly opens tomorrow.', at: { x: 768, y: 808 } },
    { night: 10, when: 'day', text: 'Northerly opens tomorrow.', at: { x: 470, y: 240 } },
    { night: 5, when: 'day', text: 'The crews are tiring. Each night from now, ships lose their course a little sooner.' },
  ],
  endless: true,
  rules: { pay: 0.45, cost: { ...COST, field: LASTING_FIELD } },
};
