import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const shiftingBar: MapDef = {
  id: 'shifting-bar',
  name: 'The Shifting Bar',
  blurb: 'Sand that is never twice in the same place.',
  land: [
    pts(-10, -10, 1610, -10, 1610, 420, 1520, 450, 1430, 408, 1350, 400, 1285, 345, 1215, 325, 1160, 280, 1128, 220, 1105, 165, 1062, 128, 1012, 116, 972, 140, 962, 195, 935, 255, 880, 300, 810, 318, 730, 292, 650, 270, 570, 300, 480, 340, 380, 326, 290, 296, 190, 345, 90, 385, -10, 365),
    pts(822, 508, 760, 520, 690, 552, 610, 602, 520, 632, 430, 660, 345, 710, 270, 775, 262, 815, 320, 806, 400, 770, 500, 746, 590, 716, 680, 664, 760, 600, 815, 552),
    pts(40, 742, 95, 690, 170, 664, 250, 662, 205, 700, 150, 730, 100, 772, 55, 790),
    pts(1068, 505, 1030, 560, 985, 640, 942, 720, 910, 780, 906, 826, 948, 832, 1004, 776, 1062, 716, 1128, 672, 1150, 612, 1112, 545),
    pts(1225, 742, 1300, 718, 1390, 734, 1470, 772, 1530, 812, 1470, 820, 1400, 802, 1320, 790, 1250, 796),
  ],
  ridges: [pts(1290, 130, 1400, 100, 1510, 160, 1490, 270, 1390, 300, 1310, 230)],
  meadows: [pts(500, 70, 700, 60, 740, 170, 650, 220, 540, 240)],
  reefs: [
    { x: 322, y: 589, r: 18 }, { x: 297, y: 601, r: 12 }, { x: 548, y: 556, r: 18 }, { x: 940, y: 408, r: 11 }, { x: 1235, y: 660, r: 20 }, { x: 1262, y: 674, r: 12 }, { x: 842, y: 716, r: 18 },
  ],
  harbour: { col: 23, row: 3 },
  lanes: [
    { name: 'Skelby Deep', points: pts(0, 520, 200, 535, 420, 520, 650, 465, 850, 405, 960, 338, 1006, 255, 1010, 182) },
    { name: 'Eller Gat', points: pts(1600, 620, 1420, 625, 1270, 580, 1165, 480, 1095, 375, 1050, 270, 1018, 172), opens: 2 },
    { name: 'The Swin', points: pts(600, 1000, 640, 880, 720, 760, 860, 640, 965, 490, 1026, 350, 1028, 260, 1016, 182), opens: 4 },
  ],
  nights: [
    night(160, 19.3, 'clear', sail(0, 'sloop', 3)),
    night(160, 19.3, 'clear', sail(0, 'sloop', 6)),
    night(170, 20.5, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 3)),
    night(200, 22, 'clear', sail(0, 'packet', 4), sail(0, 'freighter', 1), sail(1, 'freighter', 2), sail(1, 'sloop', 2)),
    night(175, 23, 'fog', sail(0, 'sloop', 5), sail(1, 'sloop', 3), sail(2, 'sloop', 3)),
    night(150, 23, 'fog', sail(0, 'packet', 4), sail(0, 'freighter', 1), sail(1, 'sloop', 2), sail(1, 'freighter', 2), sail(2, 'sloop', 4), sail(2, 'freighter', 2)),
  ],
  startOil: 39, stipend: 8, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 3,
  labels: [
    { text: 'Skelby Deep', x: 170, y: 470, kind: 'water', size: 28 },
    { text: 'Eller Gat', x: 1440, y: 575, kind: 'water', size: 26 },
    { text: 'The Swin', x: 565, y: 905, kind: 'water', size: 22 },
    { text: 'Skelby Bar', x: 1090, y: 836, kind: 'water', size: 26 },
    { text: 'The Cork', x: 880, y: 455, kind: 'water', size: 16 },
    { text: 'Skelby', x: 850, y: 190, kind: 'land', size: 26 },
    { text: 'Samphire Level', x: 330, y: 200, kind: 'land', size: 24 },
    { text: 'Eller Side', x: 1250, y: 200, kind: 'land', size: 22 },
    { text: 'Long Dun', x: 520, y: 685, kind: 'land', size: 18 },
    { text: 'Hob Sand', x: 1015, y: 690, kind: 'land', size: 14, angle: -1.1 },
    { text: 'Penny Sand', x: 1345, y: 762, kind: 'land', size: 13 },
    { text: 'The Mole', x: 130, y: 715, kind: 'land', size: 12, angle: -0.35 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'The sands move here. Each morning from tomorrow, new shoals lie beside the channels.', at: { x: 650, y: 465 } },
    { night: 0, when: 'placed', text: 'Light the channel, not just the rock. A clear stretch today may have a shoal tomorrow.', at: { x: 650, y: 465 } },
    { night: 1, when: 'placed', text: 'Eller Gat opens tomorrow, east of the harbour.', at: { x: 1165, y: 480 } },
    { night: 2, when: 'placed', text: 'A channel lit from end to end needs less mending when the sands move.', at: { x: 650, y: 465 } },
    { night: 3, when: 'day', text: 'The Swin opens tomorrow, between Long Dun and Hob Sand, and fog comes with it.', at: { x: 720, y: 760 } },
    { night: 4, when: 'day', text: 'The Swin opens tonight, and fog has come with it. Long beams will fall short.', at: { x: 720, y: 760 } },
    { night: 5, when: 'day', text: 'The shoals of five mornings lie in the fog tonight. Look over all three channels.', at: { x: 650, y: 465 } },
  ],
  shoals: { from: 1, twice: 2 },
};
