import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const equinox: MapDef = {
  id: 'equinox',
  name: 'The Equinox',
  blurb: 'Gales, and a tide that changes its mind.',
  land: [
    pts(-10, -10, 380, -10, 420, 100, 350, 210, 290, 300, 330, 400, 320, 500, 350, 590, 300, 690, 360, 800, 460, 880, 480, 1010, -10, 1010),
    pts(700, 440, 800, 370, 930, 350, 1060, 390, 1160, 460, 1130, 560, 1010, 610, 880, 620, 760, 580, 690, 520),
    pts(760, -10, 800, 80, 920, 130, 1060, 110, 1180, 160, 1320, 150, 1420, 220, 1610, 240, 1610, -10),
    pts(840, 1010, 900, 900, 1020, 840, 1180, 850, 1300, 780, 1430, 790, 1520, 700, 1610, 690, 1610, 1010),
    pts(520, 1010, 545, 960, 630, 930, 730, 922, 795, 950, 822, 1010),
  ],
  ridges: [pts(820, 440, 960, 415, 1060, 470, 1020, 540, 880, 560, 800, 510)],
  meadows: [pts(40, 120, 260, 120, 220, 340, 40, 360)],
  reefs: [
    { x: 1224, y: 355, r: 22 }, { x: 1256, y: 374, r: 14 }, { x: 866, y: 306, r: 18 }, { x: 711, y: 372, r: 20 },
    { x: 739, y: 390, r: 12 }, { x: 582, y: 402, r: 18 }, { x: 1085, y: 177, r: 24 }, { x: 1050, y: 156, r: 16 },
    { x: 906, y: 206, r: 18 }, { x: 748, y: 203, r: 22 }, { x: 718, y: 184, r: 12 }, { x: 1173, y: 778, r: 24 },
    { x: 1139, y: 799, r: 14 }, { x: 976, y: 773, r: 18 }, { x: 758, y: 783, r: 22 }, { x: 726, y: 802, r: 14 },
    { x: 598, y: 677, r: 18 }, { x: 1193, y: 617, r: 20 }, { x: 1055, y: 670, r: 18 }, { x: 1029, y: 653, r: 12 },
    { x: 666, y: 581, r: 22 }, { x: 698, y: 562, r: 14 },
    { x: 503, y: 962, r: 22 }, { x: 845, y: 962, r: 24 },
  ],
  // In the lee of the Anvil; above the rocks south of it; between the lanes, too far from either; and one north, one south of North About.
  banks: [
    { x: 1115, y: 640, r: 17 }, { x: 1131, y: 649, r: 26 }, { x: 1147, y: 655, r: 30 }, { x: 1164, y: 660, r: 27 }, { x: 1181, y: 663, r: 17 },
    { x: 721, y: 754, r: 18 }, { x: 737, y: 750, r: 27 }, { x: 753, y: 748, r: 31 }, { x: 769, y: 746, r: 33 }, { x: 786, y: 744, r: 30 }, { x: 802, y: 744, r: 24 },
    { x: 526, y: 501, r: 31 }, { x: 546, y: 493, r: 31 }, { x: 565, y: 487, r: 31 }, { x: 583, y: 485, r: 29 }, { x: 599, y: 487, r: 25 }, { x: 615, y: 492, r: 20 },
    { x: 652, y: 246, r: 32 }, { x: 634, y: 254, r: 28 }, { x: 618, y: 262, r: 24 }, { x: 605, y: 270, r: 20 }, { x: 593, y: 278, r: 17 },
    { x: 1290, y: 342, r: 34 }, { x: 1310, y: 338, r: 33 }, { x: 1329, y: 336, r: 32 }, { x: 1346, y: 336, r: 28 }, { x: 1362, y: 338, r: 24 },
  ],
  harbour: { col: 7, row: 11 },
  lanes: [
    { name: 'North About', points: pts(1600, 330, 1400, 310, 1200, 270, 980, 245, 760, 270, 560, 360, 355, 450) },
    { name: 'South About', points: pts(1600, 590, 1400, 640, 1220, 690, 1000, 730, 760, 720, 560, 600, 355, 470) },
  ],
  nights: [
    night(180, 16, 'clear', sail(0, 'sloop', 5)),
    night(180, 17, 'clear', sail(0, 'sloop', 3), sail(1, 'packet', 4)),
    night(0, 16, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 4)),
    night(180, 15, 'gale', sail(0, 'freighter', 4), sail(1, 'sloop', 6)),
    night(0, 19, 'clear', sail(0, 'packet', 6), sail(1, 'sloop', 6)),
    night(225, 22, 'gale', sail(0, 'sloop', 7), sail(1, 'freighter', 3), sail(1, 'packet', 4)),
  ],
  startOil: 47, stipend: 5, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 3,
  labels: [
    { text: 'North About', x: 1440, y: 360, kind: 'water', size: 26 },
    { text: 'South About', x: 1430, y: 560, kind: 'water', size: 26 },
    { text: 'The Anvil', x: 930, y: 590, kind: 'land', size: 18 },
    { text: 'Lantern Haven', x: 150, y: 520, kind: 'land', size: 24 },
    { text: 'Equinox Firth', x: 520, y: 170, kind: 'water', size: 30, angle: 1.2 },
    { text: 'Skirl Head', x: 960, y: 62, kind: 'land', size: 26 },
    { text: 'Drummer', x: 1520, y: 780, kind: 'land', size: 20 },
    { text: 'The Hammers', x: 1062, y: 792, kind: 'water', size: 18 },
    { text: 'The Sill', x: 645, y: 968, kind: 'land', size: 16 },
    { text: 'Longacre', x: 140, y: 240, kind: 'land', size: 20 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'South About opens tomorrow, past the other side of the Anvil.', at: { x: 1100, y: 712 } },
    { night: 0, when: 'today', text: 'The current sets south tonight. On this coast it will turn.', at: { x: 866, y: 280 } },
    { night: 1, when: 'day', text: 'South About opens tonight.', at: { x: 1100, y: 712 } },
    { night: 1, when: 'placed', text: 'The tide turns tomorrow. Danger moves to the other side of every lane.' },
    { night: 2, when: 'day', text: 'You may aim every lamp and mirror afresh each day, free.' },
    { night: 3, when: 'day', text: 'A gale tonight. Lost ships drift half as fast again.' },
    { night: 5, when: 'day', text: 'The gale sets south-west tonight, across both lanes.' },
  ],
};
