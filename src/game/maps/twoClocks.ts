import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const twoClocks: MapDef = {
  id: 'two-clocks',
  name: 'Two Clocks',
  blurb: 'A reef too close for one lamp.',
  land: [
    pts(-10, -10, 420, -10, 460, 90, 400, 190, 300, 240, 250, 330, 270, 430, 340, 520, 330, 640, 420, 720, 560, 740, 640, 690, 720, 635, 800, 660, 840, 750, 960, 820, 1120, 810, 1240, 760, 1330, 800, 1400, 900, 1420, 1010, -10, 1010),
    pts(700, 235, 820, 190, 980, 195, 1100, 235, 1180, 310, 1130, 390, 1010, 410, 900, 370, 800, 410, 700, 380, 650, 305),
    pts(620, -10, 680, 50, 790, 84, 930, 76, 1050, 86, 1125, 45, 1160, -10),
  ],
  ridges: [pts(830, 222, 960, 214, 1070, 257, 1040, 325, 900, 310)],
  meadows: [],
  reefs: [
    { x: 1133, y: 454, r: 20 }, { x: 1103, y: 436, r: 14 }, { x: 916, y: 472, r: 24 }, { x: 573, y: 370, r: 24 },
    { x: 539, y: 349, r: 14 }, { x: 912, y: 100, r: 18 }, { x: 885, y: 92, r: 11 },
  ],
  harbour: { col: 5, row: 9 },
  lanes: [
    { name: 'The Orrin Gate', points: pts(1600, 560, 1360, 590, 1120, 560, 900, 520, 700, 500, 500, 430, 280, 385) },
    { name: 'Orrin Sound', points: pts(1600, 235, 1400, 215, 1200, 175, 1000, 141, 800, 140, 640, 185, 500, 290, 280, 375), opens: 2 },
  ],
  nights: [
    night(0, 12.6, 'clear', sail(0, 'sloop', 3)),
    night(0, 13, 'clear', sail(0, 'sloop', 5)),
    night(0, 15, 'clear', sail(0, 'sloop', 4), sail(1, 'sloop', 4)),
  ],
  startOil: 46, stipend: 20, lives: 5, unlocks: ['lamp', 'twin'], steadyLamps: 3,
  labels: [
    { text: 'The Orrin Gate', x: 1330, y: 650, kind: 'water', size: 30 },
    { text: 'Orrin', x: 745, y: 300, kind: 'land', size: 34 },
    { text: 'The Tines', x: 1000, y: 470, kind: 'water', size: 18 },
    { text: 'Tally Point', x: 735, y: 740, kind: 'land', size: 22 },
    { text: 'Quarter Bay', x: 500, y: 630, kind: 'water', size: 24 },
    { text: 'Marrow', x: 130, y: 480, kind: 'land', size: 28 },
    { text: 'Ninepin', x: 560, y: 320, kind: 'water', size: 18 },
    { text: 'Orrin Sound', x: 550, y: 120, kind: 'water', size: 26 },
    { text: 'Hallow Down', x: 610, y: 870, kind: 'land', size: 26 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'Lost ships drift with the current. Tonight it sets north, onto the Tines.', at: { x: 916, y: 472 } },
    { night: 0, when: 'placed', text: 'One lamp leaves each spot dark for seven seconds. By the Tines that is too long.', at: { x: 886, y: 520 } },
    { night: 1, when: 'day', text: 'Orrin Sound opens tomorrow, north of the island.', at: { x: 912, y: 140 } },
    { night: 1, when: 'today', text: 'Aim a second lamp half a turn from the first. Their ticks stand opposite on the dial.' },
    { night: 2, when: 'today', text: 'A twin lens throws two opposite beams and halves the dark. Select a lamp to fit one.', at: { x: 912, y: 140 } },
  ],
};
