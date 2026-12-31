// A small sound with flat water on it, which the tests of that rule are written on. Not a coast of the game.
import type { MapDef } from '../types';
import { RULES } from '../rules';
import { night, pts, sail } from './draw';

/** Where flat water lies on the first night. */
const flat = { x: 400, y: 400 };

export const CALDER: MapDef = {
  id: 'calder', name: 'Calder Sound', blurb: '',
  land: [
    pts(-10, -10, -10, 250, 110, 262, 230, 236, 320, 280, 372, 332, 430, 350, 492, 322, 540, 246, 680, 200, 830, 206, 920, 262, 985, 322, 1048, 330, 1100, 290, 1170, 212, 1290, 186, 1390, 230, 1436, 310, 1450, 400, 1500, 440, 1610, 446, 1610, -10),
    pts(640, 628, 716, 582, 850, 566, 962, 590, 1014, 634, 950, 676, 810, 690, 690, 672),
    pts(420, 1010, 480, 930, 580, 882, 700, 862, 830, 872, 960, 876, 1090, 838, 1210, 760, 1300, 676, 1400, 626, 1500, 604, 1610, 598, 1610, 1010),
  ],
  ridges: [pts(730, 622, 800, 596, 900, 594, 960, 622, 930, 654, 820, 668, 740, 654)],
  meadows: [],
  reefs: [
    { x: 300, y: 508, r: 18 },
    { x: 610, y: 494, r: 22 }, { x: 640, y: 510, r: 13 },
    { x: 765, y: 500, r: 20 },
    { x: 900, y: 500, r: 20 }, { x: 1030, y: 508, r: 18 }, { x: 1160, y: 512, r: 22 }, { x: 1190, y: 500, r: 13 },
    { x: 540, y: 826, r: 18 }, { x: 740, y: 814, r: 20 }, { x: 1060, y: 788, r: 20 },
  ],
  banks: [{ x: 884, y: 414, r: 20 }, { x: 900, y: 419, r: 25 }, { x: 918, y: 423, r: 22 }],
  harbour: { col: 37, row: 10 },
  lanes: [
    { name: 'Calder Sound', points: pts(0, 430, 200, 442, 400, 446, 600, 428, 800, 422, 1000, 444, 1180, 440, 1320, 420, 1432, 432) },
    { name: 'The Back Door', points: pts(250, 1000, 330, 880, 460, 778, 660, 744, 880, 758, 1050, 724, 1180, 630, 1290, 544, 1432, 452), opens: 2 },
  ],
  nights: [
    night(165, 13, 'clear', sail(0, 'sloop', 4)),
    night(165, 16, 'clear', sail(0, 'sloop', 6)),
    night(165, 15, 'clear', sail(0, 'sloop', 5), sail(1, 'sloop', 2)),
    night(165, 22, 'clear', sail(0, 'sloop', 5), sail(0, 'freighter', 2), sail(1, 'packet', 4)),
  ],
  startOil: 24, stipend: 8, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror'], steadyLamps: 3,
  preset: [
    // Without flat water these two and the bell keep the first night safe, however they are aimed.
    { kind: 'lamp', cell: { col: 10, row: 8 }, facing: 1.2, nights: 1 },
    { kind: 'lamp', cell: { col: 25, row: 7 }, facing: 1.2 },
    { kind: 'buoy', cell: { col: 22, row: 10 } },
  ],
  labels: [
    { text: 'Calder Sound', x: 760, y: 320, kind: 'water', size: 28 },
    { text: 'The Back Door', x: 330, y: 700, kind: 'water', size: 24 },
    { text: 'The Holm', x: 700, y: 636, kind: 'land', size: 12 },
    { text: 'Stenna', x: 420, y: 180, kind: 'land', size: 24 },
    { text: 'Ure Head', x: 1000, y: 170, kind: 'land', size: 22 },
    { text: 'Low Calder', x: 1440, y: 130, kind: 'land', size: 22 },
    { text: 'Garth Moor', x: 1290, y: 800, kind: 'land', size: 26 },
  ],
  rules: { flat: 'company', uncharted: 'new', field: { ...RULES.field, sells: false } },
  hints: [
    { night: 0, when: 'day', text: 'This water lies quite flat. No light or bell reaches a ship on it, and no tide takes her.', at: flat },
    { night: 0, when: 'day', text: 'She comes off it not knowing her course. Something has to find her here.', at: { x: 580, y: 432 } },
    { night: 0, when: 'night', text: 'Hold a light and flat water comes toward it. Show a ship her course and it goes after her.', at: { x: flat.x, y: flat.y + 118 } },
    { night: 1, when: 'day', text: 'Flat water lies by the lamp that has burned longest. A night in the dark ends its count.' },
    { night: 1, when: 'day', text: 'The Back Door opens tomorrow, along the south side of the Holm.', at: { x: 880, y: 758 } },
    { night: 2, when: 'day', text: 'The Back Door opens tonight.', at: { x: 880, y: 758 } },
    { night: 3, when: 'day', text: 'The current is the strongest yet, and freighters take longest to cross flat water.' },
    ...[0, 1, 2, 3].map((night) => ({ night, when: 'kept' as const, text: 'Flat water keeps her whole, but no light reaches her there. Draw it off her first.' })),
  ],
};
