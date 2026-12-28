import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

/** As the last keeper left them: all alike, and all set to meet ships in the old channel. */
const LEFT = { kind: 'lamp', facing: 1.56, counter: true } as const;

export const oldStation: MapDef = {
  id: 'old-station',
  name: 'The Old Station',
  blurb: 'Four lamps, still set for a channel that has moved.',
  land: [
    pts(
      -10, -10, 1235, -10, 1205, 40, 1150, 58, 1080, 62, 990, 52, 905, 74, 815, 54, 745, 42, 680, 66, 610, 96, 530, 118, 435, 132, 345, 190, 250, 260, 215, 350, 260, 450, 338, 488,
      420, 434, 520, 444, 640, 480, 750, 474, 860, 432, 960, 372, 1070, 305, 1170, 275, 1255, 300, 1292, 380, 1262, 470, 1196, 502,
      1200, 450, 1150, 446, 1050, 466, 910, 540, 780, 610, 660, 650, 550, 690, 440, 690, 338, 594,
      262, 635, 285, 740, 370, 830, 490, 870, 610, 850, 730, 850, 850, 790, 950, 732, 1045, 755, 1120, 850, 1240, 925, 1380, 900, 1510, 945, 1610, 925,
      1610, 1010, -10, 1010,
    ),
    pts(1462, 640, 1412, 698, 1335, 690, 1306, 636, 1364, 588, 1442, 598),
  ],
  ridges: [pts(655, 520, 590, 540, 515, 556, 430, 550, 400, 510, 460, 470, 550, 482, 610, 488, 648, 500), pts(1003, 368, 1010, 410, 975, 438, 930, 446, 912, 428, 945, 398, 975, 378)],
  meadows: [pts(50, 640, 215, 625, 235, 745, 230, 815, 60, 820)],
  reefs: [
    { x: 1104, y: 101, r: 21 }, { x: 1070, y: 92, r: 13 }, { x: 896, y: 136, r: 17 }, { x: 664, y: 222, r: 22 }, { x: 628, y: 235, r: 14 },
    { x: 976, y: 210, r: 16 }, { x: 947, y: 224, r: 11 }, { x: 762, y: 282, r: 15 }, { x: 494, y: 395, r: 15 },
    { x: 1214, y: 608, r: 15 }, { x: 1048, y: 536, r: 22 }, { x: 1010, y: 545, r: 14 }, { x: 802, y: 646, r: 18 }, { x: 764, y: 665, r: 12 }, { x: 604, y: 723, r: 14 },
  ],
  // Below the Carlins; further in; behind the rocks halfway; off Long Neb, well clear of the lane; and at the mouth of the Old Deep.
  banks: [
    { x: 668, y: 278, r: 28 }, { x: 683, y: 270, r: 26 }, { x: 699, y: 262, r: 25 }, { x: 713, y: 254, r: 23 }, { x: 728, y: 246, r: 22 },
    { x: 522, y: 298, r: 27 }, { x: 502, y: 307, r: 32 }, { x: 484, y: 316, r: 33 }, { x: 469, y: 323, r: 28 }, { x: 456, y: 330, r: 20 },
    { x: 1002, y: 186, r: 33 }, { x: 1015, y: 189, r: 28 }, { x: 1028, y: 195, r: 23 }, { x: 1041, y: 202, r: 21 },
    { x: 1271, y: 250, r: 26 }, { x: 1255, y: 240, r: 31 }, { x: 1239, y: 236, r: 32 }, { x: 1224, y: 238, r: 29 }, { x: 1208, y: 246, r: 22 },
    { x: 1180, y: 642, r: 28 }, { x: 1165, y: 653, r: 29 }, { x: 1151, y: 663, r: 28 }, { x: 1137, y: 673, r: 24 }, { x: 1123, y: 682, r: 19 },
  ],
  harbour: { col: 8, row: 13 },
  lanes: [
    { name: 'The New Deep', points: pts(1600, 165, 1380, 152, 1180, 146, 1040, 150, 900, 180, 770, 226, 640, 284, 510, 340, 410, 388, 350, 462) },
    { name: 'The Old Deep', points: pts(1600, 800, 1480, 785, 1350, 742, 1200, 640, 1070, 580, 960, 610, 840, 675, 700, 740, 540, 772, 400, 748, 322, 622), opens: 4 },
  ],
  nights: [
    night(0, 14, 'clear', sail(0, 'sloop', 4)),
    night(335, 21, 'clear', sail(0, 'sloop', 7)),
    night(205, 24, 'clear', sail(0, 'packet', 4), sail(0, 'sloop', 5)),
    night(150, 26, 'clear', sail(0, 'sloop', 5), sail(0, 'packet', 4), sail(0, 'freighter', 1)),
    night(350, 30, 'clear', sail(0, 'sloop', 4), sail(0, 'packet', 4), sail(1, 'packet', 3), sail(1, 'sloop', 5)),
  ],
  startOil: 17, stipend: 4, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 4,
  rules: { counterTurn: true },
  // The two that still see the channel ships use come first, so that they are the last to go dark.
  preset: [
    { ...LEFT, cell: { col: 27, row: 10 } }, { ...LEFT, cell: { col: 16, row: 15 } },
    { ...LEFT, cell: { col: 12, row: 16 } }, { ...LEFT, cell: { col: 34, row: 16 } },
  ],
  labels: [
    { text: 'The New Deep', x: 1390, y: 220, kind: 'water', size: 28 },
    { text: 'The Old Deep', x: 1270, y: 815, kind: 'water', size: 26 },
    { text: 'Long Neb', x: 1195, y: 350, kind: 'land', size: 18 },
    { text: 'Thornwick', x: 130, y: 530, kind: 'land', size: 24 },
    { text: 'Station Law', x: 735, y: 515, kind: 'land', size: 14 },
    { text: 'The Calf', x: 1385, y: 650, kind: 'land', size: 14 },
    { text: 'Carr Moor', x: 590, y: 930, kind: 'land', size: 28 },
    { text: 'The Carlins', x: 480, y: 235, kind: 'water', size: 18 },
    { text: 'The Dregs', x: 945, y: 690, kind: 'water', size: 18 },
    { text: 'Ragwell', x: 400, y: 62, kind: 'land', size: 24 },
    { text: 'Saltpans', x: 1000, y: 25, kind: 'land', size: 14 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'The lamps still turn to suit the Old Deep. Choose one and set it to turn the other way.', at: { x: 1100, y: 380 } },
    { night: 0, when: 'day', text: 'A beam that sweeps to meet the ships comes round to each of them sooner.', at: { x: 770, y: 226 } },
    { night: 1, when: 'day', text: 'An old lamp takes a new lens, and that costs less than another lighthouse.', at: { x: 1100, y: 380 } },
    { night: 2, when: 'day', text: 'The tide has turned. High ground hides the end of the New Deep from every old lamp.', at: { x: 582, y: 311 } },
    { night: 3, when: 'day', text: 'The Old Deep opens tomorrow, south of the spit. Ships will pass on both sides of it.', at: { x: 840, y: 675 } },
    { night: 4, when: 'day', text: 'The Old Deep has been dredged, and ships sail it again tonight.', at: { x: 580, y: 766 } },
  ],
};
