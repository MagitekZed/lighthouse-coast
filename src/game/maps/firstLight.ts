import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const firstLight: MapDef = {
  id: 'first-light',
  name: 'First Light',
  blurb: 'One lane, one headland, one lamp.',
  land: [
    pts(-10, -10, 1610, -10, 1610, 760, 1480, 740, 1360, 670, 1280, 570, 1230, 450, 1160, 350, 1060, 270, 960, 240, 895, 300, 880, 395, 805, 425, 735, 360, 700, 250, 560, 190, 410, 220, 310, 310, 200, 330, 100, 280, -10, 300),
    pts(560, 900, 620, 820, 720, 790, 830, 810, 900, 870, 880, 940, 760, 970, 630, 960),
    pts(985, 905, 1030, 880, 1075, 900, 1080, 945, 1035, 965, 990, 945),
  ],
  ridges: [
    pts(480, 60, 640, 50, 800, 90, 820, 160, 720, 180, 560, 130),
    pts(1370, 210, 1480, 150, 1560, 230, 1540, 370, 1440, 420, 1360, 320),
  ],
  meadows: [],
  reefs: [{ x: 620, y: 640, r: 32 }, { x: 662, y: 660, r: 18 }, { x: 960, y: 626, r: 26 }],
  banks: [
    // Bells may come here on a run. These lie too far apart for a few of them to keep the whole lane.
    { x: 474, y: 516, r: 16 }, { x: 490, y: 531, r: 21 }, { x: 506, y: 546, r: 26 },
    { x: 312, y: 636, r: 16 }, { x: 327, y: 631, r: 21 }, { x: 342, y: 626, r: 26 }, { x: 359, y: 614, r: 27 }, { x: 376, y: 602, r: 28 },
    { x: 978, y: 498, r: 22 }, { x: 991, y: 501, r: 25 }, { x: 1004, y: 504, r: 28 },
    // And this one is just out of hearing.
    { x: 744, y: 630, r: 22 }, { x: 760, y: 625, r: 28 }, { x: 776, y: 620, r: 35 }, { x: 796, y: 616, r: 28 }, { x: 816, y: 612, r: 22 },
    { x: 108, y: 664, r: 18 }, { x: 124, y: 660, r: 24 }, { x: 140, y: 656, r: 30 }, { x: 160, y: 659, r: 27 }, { x: 180, y: 662, r: 24 },
  ],
  harbour: { col: 31, row: 11 },
  lanes: [{ name: 'Landfall', points: pts(0, 600, 260, 610, 560, 570, 860, 545, 1060, 530, 1210, 480) }],
  nights: [
    night(180, 11, 'clear', sail(0, 'sloop', 2)),
    night(180, 12, 'clear', sail(0, 'sloop', 3)),
    night(135, 20, 'clear', sail(0, 'sloop', 6)),
  ],
  startOil: 30, stipend: 10, lives: 5, unlocks: ['lamp'], steadyLamps: 2, opensAtNight: true,
  preset: [{ kind: 'lamp', cell: { col: 19, row: 9 }, facing: 1.2 }],
  labels: [
    { text: 'Landfall Bay', x: 250, y: 460, kind: 'water', size: 34 },
    { text: 'Gull Head', x: 935, y: 178, kind: 'land', size: 22 },
    { text: 'The Kettle', x: 540, y: 700, kind: 'water', size: 20 },
    { text: 'Bell Cove', x: 985, y: 370, kind: 'water', size: 20 },
    { text: 'Little Sister', x: 735, y: 845, kind: 'land', size: 18 },
    { text: 'Ferrow', x: 1390, y: 500, kind: 'land', size: 26 },
    { text: 'High Ferrow', x: 330, y: 140, kind: 'land', size: 24 },
    { text: 'Candlewick Sound', x: 1130, y: 770, kind: 'water', size: 28 },
  ],
  hints: [
    { night: 0, when: 'night', text: 'When a ship comes within reach of the lamp, press and hold on her to keep the light there.', at: { x: 520, y: 574 } },
    { night: 0, when: 'aground', text: 'She is aground. Hold the light on her until she floats free.' },
    { night: 1, when: 'day', text: 'Ships will ground at each red circle tonight. Build a lighthouse on low land near one.', at: { x: 600, y: 860 } },
    { night: 1, when: 'placed', text: 'The number by a circle is the share of ships grounding there. Turn the lamp to change it.', at: { x: 620, y: 600 } },
    { night: 1, when: 'today', text: 'The water is shallow along the shores and over the sandbanks. It does ships no harm.', at: { x: 780, y: 624 } },
    { night: 1, when: 'night', text: 'A ship that sees a light keeps her course for as far as the line ahead of her.' },
    { night: 2, when: 'day', text: 'The current has shifted. Turn your lamps to meet it: aiming afresh costs nothing.' },
    { night: 2, when: 'day', text: 'Long dashes are where ships lose their course but pass clear of the rock.' },
    { night: 2, when: 'placed', text: 'Oil you do not spend today is oil for your hand tonight.' },
  ],
};
