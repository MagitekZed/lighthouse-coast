import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const yellowFields: MapDef = {
  id: 'yellow-fields',
  name: 'Yellow Fields',
  blurb: 'Plant for next week, or be safe tonight.',
  land: [
    pts(-10, -10, 760, -10, 800, 80, 740, 180, 630, 230, 580, 300, 578, 370, 650, 440, 670, 530, 600, 600, 480, 610, 390, 550, 330, 450, 250, 420, 160, 470, 90, 560, -10, 590),
    pts(1610, 1010, 560, 1010, 620, 900, 740, 840, 860, 850, 960, 780, 1000, 680, 1100, 640, 1200, 690, 1290, 780, 1420, 800, 1500, 740, 1610, 720),
    pts(1020, 210, 1110, 150, 1230, 160, 1330, 220, 1370, 310, 1290, 370, 1170, 360, 1060, 310),
  ],
  ridges: [pts(1130, 200, 1230, 200, 1300, 260, 1270, 320, 1170, 310, 1110, 260)],
  meadows: [pts(60, 90, 420, 80, 620, 90, 620, 190, 520, 270, 430, 380, 330, 380, 80, 420)],
  reefs: [
    { x: 1182, y: 604, r: 22 }, { x: 1191, y: 640, r: 14 }, { x: 1053, y: 593, r: 18 }, { x: 931, y: 557, r: 20 },
    { x: 938, y: 590, r: 12 }, { x: 801, y: 535, r: 20 }, { x: 718, y: 453, r: 18 }, { x: 1049, y: 159, r: 22 },
    { x: 1013, y: 150, r: 14 }, { x: 759, y: 349, r: 18 },
    { x: 528, y: 752, r: 24 }, { x: 498, y: 770, r: 14 },
  ],
  // The shore is steep, or one place under Barley Isle would have a bell every year.
  shelf: 40,
  banks: [
    { x: 826, y: 212, r: 28 }, { x: 845, y: 195, r: 25 }, { x: 864, y: 178, r: 22 },
    { x: 340, y: 736, r: 20 }, { x: 358, y: 740, r: 26 }, { x: 376, y: 744, r: 32 }, { x: 396, y: 743, r: 28 }, { x: 416, y: 742, r: 24 },
    { x: 976, y: 500, r: 24 }, { x: 994, y: 497, r: 27 }, { x: 1012, y: 494, r: 30 }, { x: 1031, y: 493, r: 25 }, { x: 1050, y: 492, r: 20 },
    { x: 1370, y: 462, r: 20 }, { x: 1389, y: 461, r: 26 }, { x: 1408, y: 460, r: 32 }, { x: 1425, y: 455, r: 24 }, { x: 1442, y: 450, r: 16 },
    { x: 1324, y: 140, r: 22 }, { x: 1345, y: 143, r: 26 }, { x: 1366, y: 146, r: 30 }, { x: 1383, y: 149, r: 24 }, { x: 1400, y: 152, r: 17 },
    { x: 626, y: 708, r: 18 }, { x: 643, y: 714, r: 26 }, { x: 660, y: 720, r: 34 }, { x: 681, y: 728, r: 29 }, { x: 702, y: 736, r: 24 },
  ],
  harbour: { col: 13, row: 8 },
  lanes: [
    { name: 'The Swatchway', points: pts(1600, 470, 1400, 520, 1220, 545, 1040, 535, 880, 500, 760, 420, 610, 345) },
    { name: 'Herring Road', points: pts(1460, 0, 1440, 90, 1280, 90, 1060, 90, 930, 150, 860, 260, 760, 320, 610, 335), opens: 2 },
    { name: 'Sleeper Road', points: pts(0, 700, 200, 690, 400, 698, 580, 690, 720, 610, 776, 482, 738, 398, 610, 345), opens: 4 },
  ],
  nights: [
    night(225, 15, 'clear', sail(0, 'sloop', 4)),
    night(225, 15, 'clear', sail(0, 'sloop', 5)),
    night(225, 16, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 2)),
    night(225, 17, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 4)),
    night(225, 19, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 4), sail(2, 'sloop', 4)),
  ],
  startOil: 47, stipend: 11, lives: 5, unlocks: ['lamp', 'twin', 'mirror', 'field'], steadyLamps: 3,
  labels: [
    { text: 'The Swatchway', x: 1380, y: 600, kind: 'water', size: 28 },
    { text: 'Herring Road', x: 965, y: 60, kind: 'water', size: 22 },
    { text: 'Colza Vale', x: 330, y: 250, kind: 'land', size: 30 },
    { text: 'The Sickle', x: 520, y: 540, kind: 'land', size: 22 },
    { text: 'Barley Isle', x: 1202, y: 335, kind: 'land', size: 16 },
    { text: 'Sallow Ness', x: 1120, y: 760, kind: 'land', size: 24 },
    { text: 'Sleeper Bay', x: 245, y: 530, kind: 'water', size: 22 },
    { text: 'Sleeper Road', x: 130, y: 655, kind: 'water', size: 20 },
    { text: 'Threshers', x: 860, y: 620, kind: 'water', size: 18 },
    { text: 'Low Sallow', x: 1310, y: 838, kind: 'land', size: 22 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'Colza gives oil every dawn. It grows only on meadow, like this.', at: { x: 460, y: 300 } },
    { night: 0, when: 'placed', text: 'Fields side by side give more.', at: { x: 460, y: 300 } },
    { night: 1, when: 'day', text: 'Herring Road opens tomorrow. Keep something back for it.', at: { x: 1000, y: 110 } },
    { night: 2, when: 'day', text: 'A field takes two or three dawns to earn back its cost, and it cannot be sold again.', at: { x: 460, y: 300 } },
    { night: 3, when: 'day', text: 'Sleeper Road opens tomorrow, south of the Sickle. It will need a light of its own.', at: { x: 580, y: 688 } },
  ],
};
