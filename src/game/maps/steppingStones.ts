import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const steppingStones: MapDef = {
  id: 'stepping-stones',
  name: 'Stepping Stones',
  blurb: 'A row of rocks, and oil for a few.',
  land: [
    // Garsby, and Long Moss to the south of it.
    pts(1010, -10, 1088, 26, 1196, 46, 1300, 82, 1364, 122, 1398, 190, 1390, 260, 1432, 340, 1448, 420, 1476, 500, 1450, 590, 1454, 690, 1430, 764, 1345, 806, 1280, 868, 1170, 900, 1100, 1010, 1610, 1010, 1610, -10),
    pts(-10, -10, 610, -10, 560, 48, 470, 88, 390, 146, 268, 178, 176, 232, 90, 244, 30, 262, -10, 262),
    // The stones, from the open sea inward: Wat, Tam, Drover, the Parson, Cuddy, Sim and Nan.
    pts(264, 798, 294, 758, 340, 764, 360, 798, 328, 832, 282, 834),
    pts(416, 716, 438, 676, 480, 664, 503, 694, 486, 736, 442, 750),
    pts(588, 672, 612, 628, 668, 606, 690, 636, 664, 682, 616, 698),
    pts(794, 600, 802, 538, 842, 510, 880, 522, 889, 582, 856, 626, 810, 636),
    pts(1000, 440, 1032, 390, 1076, 370, 1100, 404, 1078, 450, 1030, 472),
    pts(1202, 362, 1226, 322, 1260, 316, 1276, 350, 1244, 382),
    pts(1034, 810, 1060, 770, 1112, 756, 1140, 782, 1116, 824, 1068, 838),
  ],
  ridges: [pts(804, 594, 811, 546, 843, 522, 871, 532, 879, 578, 850, 614, 816, 622)],
  meadows: [pts(1430, 210, 1580, 200, 1585, 380, 1560, 385, 1460, 310)],
  reefs: [
    { x: 370, y: 660, r: 20 }, { x: 396, y: 674, r: 12 }, { x: 770, y: 490, r: 17 }, { x: 1164, y: 326, r: 20 },
    { x: 1192, y: 340, r: 12 }, { x: 484, y: 846, r: 18 }, { x: 510, y: 856, r: 12 }, { x: 806, y: 828, r: 20 },
    { x: 836, y: 838, r: 12 }, { x: 1000, y: 722, r: 17 }, { x: 1024, y: 712, r: 11 }, { x: 1286, y: 602, r: 20 },
    { x: 1312, y: 586, r: 11 }, { x: 1248, y: 814, r: 20 }, { x: 1276, y: 796, r: 13 }, { x: 1340, y: 716, r: 16 },
    { x: 1416, y: 578, r: 16 },
    // The nearest rock to any lane: one beam a turn is not enough here.
    { x: 1420, y: 474, r: 15 },
    // Without these, ships lost in Back Sound would drift off the bottom of the chart.
    { x: 658, y: 916, r: 21 }, { x: 688, y: 930, r: 13 }, { x: 764, y: 926, r: 17 }, { x: 804, y: 906, r: 23 },
    { x: 846, y: 890, r: 15 }, { x: 884, y: 886, r: 24 }, { x: 912, y: 912, r: 15 },
  ],
  banks: [
    { x: 1120, y: 214, r: 32 }, { x: 1137, y: 211, r: 26 }, { x: 1154, y: 208, r: 20 },
    { x: 712, y: 804, r: 34 }, { x: 728, y: 804, r: 32 }, { x: 744, y: 804, r: 30 }, { x: 764, y: 792, r: 28 }, { x: 784, y: 780, r: 26 },
    { x: 1212, y: 770, r: 28 }, { x: 1222, y: 757, r: 24 }, { x: 1232, y: 744, r: 20 },
    { x: 1188, y: 628, r: 24 }, { x: 1202, y: 614, r: 28 }, { x: 1216, y: 600, r: 32 },
    // Whoever passes here still knows the way from the open sea.
    { x: 104, y: 624, r: 18 }, { x: 122, y: 620, r: 25 }, { x: 140, y: 616, r: 32 }, { x: 159, y: 613, r: 28 }, { x: 178, y: 610, r: 24 },
    { x: 530, y: 548, r: 22 }, { x: 546, y: 539, r: 26 }, { x: 562, y: 530, r: 30 }, { x: 583, y: 519, r: 29 }, { x: 604, y: 508, r: 28 }, { x: 619, y: 500, r: 24 }, { x: 634, y: 492, r: 20 },
  ],
  harbour: { col: 35, row: 4 },
  lanes: [
    { name: 'Garsby Sound', points: pts(0, 675, 200, 650, 400, 560, 620, 455, 840, 365, 1060, 282, 1250, 215, 1366, 192) },
    { name: 'Back Sound', points: pts(0, 750, 160, 712, 300, 720, 440, 780, 620, 808, 800, 755, 1000, 675, 1180, 595, 1300, 485, 1355, 360, 1366, 222), opens: 2 },
    { name: 'The Stride', points: pts(940, 1000, 1125, 868, 1250, 748, 1342, 645, 1388, 520, 1390, 400, 1376, 310, 1366, 222), opens: 4 },
  ],
  nights: [
    night(150, 13, 'clear', sail(0, 'sloop', 3)),
    night(150, 15, 'clear', sail(0, 'sloop', 5)),
    night(150, 15, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 3)),
    night(150, 20, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 6)),
    night(150, 25, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 4), sail(2, 'sloop', 5)),
  ],
  startOil: 54, stipend: 18, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'field'], steadyLamps: 3,
  labels: [
    { text: 'Garsby Sound', x: 640, y: 340, kind: 'water', size: 30 },
    { text: 'Back Sound', x: 610, y: 850, kind: 'water', size: 26 },
    { text: 'The Stride', x: 1190, y: 710, kind: 'water', size: 20 },
    { text: 'Garsby', x: 1500, y: 140, kind: 'land', size: 26 },
    { text: 'Harden Moor', x: 260, y: 125, kind: 'land', size: 28 },
    { text: 'Long Moss', x: 1550, y: 530, kind: 'land', size: 22, angle: 1.5 },
    { text: 'Wat', x: 312, y: 795, kind: 'land', size: 16 },
    { text: 'Tam', x: 460, y: 707, kind: 'land', size: 16 },
    { text: 'Drover', x: 640, y: 652, kind: 'land', size: 16 },
    { text: 'The Parson', x: 842, y: 572, kind: 'land', size: 16 },
    { text: 'Cuddy', x: 1050, y: 420, kind: 'land', size: 16 },
    { text: 'Sim', x: 1240, y: 349, kind: 'land', size: 16 },
    { text: 'Nan', x: 1088, y: 796, kind: 'land', size: 16 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'No shore stands near most of this channel. A jetty to any stone costs eight oil.', at: { x: 1050, y: 420 } },
    { night: 0, when: 'day', text: 'There are more stones than you have oil to light. Look for one that sees two dangers.' },
    { night: 0, when: 'placed', text: 'A long lens reaches half as far again, in a narrower beam. Select a lamp to fit one.' },
    { night: 1, when: 'day', text: 'Back Sound opens tomorrow, along the far side of the stones.', at: { x: 700, y: 788 } },
    { night: 1, when: 'day', text: 'This stone is too steep for a lighthouse, and no light passes it.', at: { x: 842, y: 570 } },
    { night: 3, when: 'day', text: 'The Stride opens tomorrow, along the low shore. See which of your lamps reach it.', at: { x: 1238, y: 760 } },
    { night: 3, when: 'day', text: 'The current is stronger tonight, and most of the ships take Back Sound.', at: { x: 700, y: 788 } },
    { night: 4, when: 'day', text: 'The Stride is open tonight, and the current is the strongest yet.', at: { x: 1342, y: 645 } },
  ],
};
