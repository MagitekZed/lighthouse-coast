import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const oxbow: MapDef = {
  id: 'oxbow', name: 'The Oxbow', blurb: 'One green hill, and the water goes nearly all the way round it.',
  land: [
    // The far bank: the west side of the mouth, right round the outside of the loop, and under the pool.
    pts(920, -10, 926, 60, 896, 124, 840, 176, 764, 192, 700, 194, 620, 190, 550, 186, 460, 204, 370, 246, 300, 312, 256, 396, 236, 490, 242, 590, 272, 690, 330, 780, 420, 848, 520, 890, 640, 900, 740, 880, 806, 826, 856, 768, 920, 742, 1000, 740, 1080, 742, 1180, 742, 1262, 750, 1304, 784, 1342, 822, 1400, 838, 1460, 822, 1530, 798, 1610, 786, 1610, 1010, -10, 1010, -10, -10),
    // The east side of the mouth, the Yoke, and the hill inside the loop.
    pts(1130, -10, 1116, 70, 1094, 150, 1050, 222, 990, 286, 930, 334, 860, 366, 780, 386, 680, 384, 580, 388, 500, 412, 452, 468, 436, 540, 446, 610, 486, 660, 550, 692, 620, 718, 700, 730, 776, 714, 826, 676, 880, 646, 960, 640, 1040, 646, 1120, 650, 1210, 650, 1282, 640, 1326, 608, 1376, 588, 1440, 594, 1500, 630, 1610, 652, 1610, -10),
  ],
  ridges: [
    // Ennersby Law, from one side of the hill to the other: no lamp that stands on it sees both arms of the loop.
    pts(496, 500, 530, 464, 600, 452, 690, 450, 780, 452, 850, 462, 880, 500, 872, 556, 820, 600, 750, 630, 680, 640, 600, 622, 530, 590, 500, 550),
    // Yoke Fell.
    pts(1050, 424, 1120, 384, 1220, 410, 1270, 480, 1210, 530, 1140, 552, 1080, 560, 1036, 544, 1026, 490),
    // The Headland.
    pts(1150, 0, 1330, 0, 1340, 120, 1260, 220, 1130, 260, 1096, 226, 1124, 150, 1142, 70),
  ],
  meadows: [pts(996, 316, 1060, 300, 1180, 284, 1340, 262, 1450, 268, 1444, 362, 1310, 384, 1210, 372, 1110, 366, 1046, 380, 1014, 436, 968, 440, 962, 366)],
  reefs: [
    { x: 916, y: 168, r: 12 }, // the Gatepost
    { x: 860, y: 290, r: 12 }, { x: 790, y: 312, r: 14 }, { x: 726, y: 318, r: 13 }, { x: 650, y: 318, r: 14 }, // the Hurdles
    { x: 314, y: 460, r: 14 }, { x: 306, y: 540, r: 13 }, { x: 322, y: 622, r: 13 }, // the Milkmaids
    { x: 476, y: 792, r: 13 }, { x: 610, y: 819, r: 14 }, { x: 690, y: 817, r: 13 }, { x: 758, y: 798, r: 13 }, // the Goads
    { x: 1120, y: 721, r: 11 }, { x: 1196, y: 723, r: 11 }, // the Stile
  ],
  shelf: 0,
  banks: [
    // The first turn of the loop; abreast of the Milkmaids; the pool; and the mouth, where crews still know their course.
    { x: 474, y: 272, r: 19 }, { x: 489, y: 263, r: 23 }, { x: 506, y: 256, r: 24 }, { x: 523, y: 250, r: 21 },
    { x: 396, y: 562, r: 17 }, { x: 390, y: 579, r: 22 }, { x: 383, y: 596, r: 23 }, { x: 378, y: 613, r: 19 },
    { x: 1400, y: 752, r: 20 }, { x: 1418, y: 749, r: 25 }, { x: 1436, y: 747, r: 25 }, { x: 1453, y: 746, r: 20 },
    { x: 1066, y: 118, r: 18 }, { x: 1062, y: 134, r: 23 }, { x: 1056, y: 150, r: 23 }, { x: 1048, y: 165, r: 18 },
  ],
  harbour: { col: 23, row: 15 },
  lanes: [
    { name: 'The Halter', points: pts(1030, 0, 1016, 90, 960, 190, 850, 258, 730, 284, 580, 286, 460, 320, 380, 400, 348, 510, 362, 620, 430, 715, 530, 768, 620, 784, 700, 782, 770, 754, 830, 712, 890, 692, 950, 688) },
    { name: 'The Back Water', points: pts(1600, 720, 1500, 714, 1400, 708, 1300, 700, 1200, 697, 1080, 694, 950, 688), opens: 1 },
  ],
  nights: [
    night(190, 11, 'clear', sail(0, 'sloop', 3), sail(0, 'freighter', 1)),
    night(270, 18, 'clear', sail(0, 'sloop', 1), sail(0, 'freighter', 3), sail(1, 'sloop', 1)),
    night(120, 11, 'fog', sail(0, 'sloop', 3), sail(1, 'sloop', 3)),
    night(240, 16, 'fog', sail(0, 'sloop', 4), sail(1, 'sloop', 4)),
    night(200, 28, 'gale', sail(0, 'packet', 5), sail(0, 'freighter', 5), sail(1, 'sloop', 6)),
  ],
  startOil: 70, stipend: 8, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 6,
  // Their nights are the order flat water goes to them: above the pool, on the far side, on the hill. In fog neither of those first two reaches a ship, so to leave one dark then costs nothing.
  preset: [
    { kind: 'lamp', cell: { col: 20, row: 16 }, facing: 1.57, nights: 5 }, // the lamp on the hill
    { kind: 'lamp', cell: { col: 32, row: 9 }, facing: 1.57, nights: 7 }, // the lamp above the pool
    { kind: 'lamp', cell: { col: 1, row: 14 }, facing: 1.57, nights: 6 }, // the lamp on the far side, well back from the water
  ],
  labels: [
    { text: 'The Halter', x: 480, y: 232, kind: 'water', size: 24, angle: -0.42 },
    { text: 'The Byre', x: 1400, y: 800, kind: 'water', size: 20 },
    { text: 'The Back Water', x: 1470, y: 690, kind: 'water', size: 20 },
    { text: 'The Milkmaids', x: 262, y: 460, kind: 'water', size: 19, angle: -1.5 },
    { text: 'The Goads', x: 520, y: 866, kind: 'water', size: 16 },
    { text: 'The Stile', x: 1158, y: 727, kind: 'water', size: 16 },
    { text: 'Ennersby', x: 1066, y: 594, kind: 'land', size: 20 },
    { text: 'Ennersby Law', x: 650, y: 412, kind: 'land', size: 15 },
    { text: 'The Hurdles', x: 736, y: 365, kind: 'water', size: 13 },
    { text: 'The Yoke', x: 952, y: 470, kind: 'land', size: 18 },
    { text: 'Yoke Fell', x: 1360, y: 440, kind: 'land', size: 18 },
    { text: 'The Headland', x: 1236, y: 110, kind: 'land', size: 16 },
    { text: 'Far Side', x: 120, y: 680, kind: 'land', size: 26 },
    { text: 'Hay Meadow', x: 1320, y: 322, kind: 'land', size: 18 },
    { text: 'Nether Side', x: 985, y: 810, kind: 'land', size: 24 },
  ],
  rules: { flat: 'company' },
  hints: [
    { night: 0, when: 'day', text: 'The Back Water opens tomorrow. It comes in from the east, through the Byre.', at: { x: 1500, y: 714 } },
    { night: 0, when: 'day', text: 'The current sets south tonight, and carries lost ships down on to the Hurdles.', at: { x: 726, y: 318 } },
    { night: 0, when: 'today', text: 'This water lies quite flat. No light or bell reaches a ship on it, and no tide takes her.', at: { x: 1360, y: 660 } },
    { night: 0, when: 'night', text: 'Hold a light and flat water comes toward it. Show a ship her course and it goes after her.', at: { x: 1360, y: 660 } },
    { night: 1, when: 'day', text: 'Fog is coming up. Tomorrow night beams will fall short.' },
    { night: 1, when: 'day', text: 'The current sets west tonight. Look to the Milkmaids, round the far side of the hill.', at: { x: 306, y: 540 } },
    { night: 1, when: 'today', text: 'Flat water lies by the lamp that has burned longest. A night in the dark ends its count.' },
    { night: 1, when: 'today', text: 'Choose a lamp to see how long it has burned, and where flat water might lie instead.' },
    { night: 2, when: 'day', text: 'Fog tonight, and the current sets south-east. Not every lamp will reach the water.' },
    { night: 2, when: 'today', text: 'Over rocks, flat water keeps ships off them. Just short of rocks, ships come off it lost.' },
    { night: 2, when: 'today', text: 'The fog will not lift tomorrow, and the current goes round to the south-west.' },
    { night: 3, when: 'day', text: 'Fog again, and the current sets south-west. Look to the Milkmaids and the Goads.', at: { x: 610, y: 819 } },
    { night: 3, when: 'today', text: 'A gale is coming. Tomorrow the current will run harder than on any night so far.' },
    { night: 3, when: 'today', text: 'Which lamps stay dark tonight also settles where flat water will lie in the gale.' },
    { night: 4, when: 'day', text: 'A gale tonight. Beams reach as far as ever, but the current runs hard to the south.' },
    ...[0, 1, 2, 3, 4].map((night) => ({ night, when: 'kept' as const, text: 'She is safe aground on flat water. Boats will fetch her, though she then pays only half.' })),
  ],
};
