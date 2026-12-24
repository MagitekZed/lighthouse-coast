import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const blindSide: MapDef = {
  id: 'blind-side',
  name: 'The Blind Side',
  blurb: 'High ground, long shadow. Light can turn a corner.',
  land: [
    pts(-10, -10, 940, -10, 990, 80, 950, 180, 850, 240, 780, 330, 790, 430, 770, 540, 690, 600, 600, 590, 520, 530, 430, 530, 350, 600, 290, 680, 230, 760, 260, 880, 250, 1010, -10, 1010),
    pts(420, 1010, 480, 910, 610, 860, 760, 830, 880, 760, 940, 660, 980, 550, 1080, 470, 1200, 410, 1300, 300, 1350, 150, 1370, -10, 1610, -10, 1610, 1010),
  ],
  ridges: [
    pts(590, 420, 690, 350, 768, 350, 775, 430, 750, 530, 690, 580, 610, 570, 570, 500),
    pts(900, 775, 955, 670, 995, 562, 1088, 484, 1205, 424, 1290, 338, 1350, 420, 1300, 560, 1180, 680, 1050, 780, 950, 830),
  ],
  meadows: [],
  reefs: [
    { x: 1079, y: 375, r: 24 }, { x: 1118, y: 366, r: 14 }, { x: 959, y: 475, r: 18 }, { x: 902, y: 583, r: 20 },
    { x: 935, y: 576, r: 12 }, { x: 831, y: 737, r: 24 }, { x: 676, y: 746, r: 18 }, { x: 707, y: 738, r: 14 },
    { x: 552, y: 772, r: 26 }, { x: 541, y: 814, r: 16 },
  ],
  harbour: { col: 5, row: 18 },
  lanes: [{ name: 'The Throat', points: pts(1230, 0, 1190, 190, 1070, 310, 920, 380, 870, 520, 840, 650, 700, 710, 480, 700, 275, 745) }],
  nights: [
    night(135, 14, 'clear', sail(0, 'sloop', 3)),
    night(135, 14, 'clear', sail(0, 'sloop', 5)),
    night(135, 16, 'clear', sail(0, 'sloop', 6)),
    night(150, 25, 'clear', sail(0, 'sloop', 9)),
  ],
  startOil: 60, stipend: 14, lives: 5, unlocks: ['lamp', 'twin', 'mirror'], steadyLamps: 2,
  labels: [
    { text: 'The Throat', x: 1085, y: 185, kind: 'water', size: 28, angle: 1.45 },
    { text: 'Gaunt Head', x: 670, y: 470, kind: 'land', size: 22 },
    { text: 'The Buttress', x: 1120, y: 640, kind: 'land', size: 22 },
    { text: 'Hollin', x: 120, y: 640, kind: 'land', size: 28 },
    { text: 'Hollin Water', x: 400, y: 650, kind: 'water', size: 22 },
    { text: 'Upper Gaunt', x: 480, y: 200, kind: 'land', size: 30 },
    { text: 'Stour Fell', x: 1470, y: 570, kind: 'land', size: 30 },
    { text: 'The Beads', x: 640, y: 800, kind: 'water', size: 18 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'Light cannot cross the hatched ridges. Look for water they leave in shadow.', at: { x: 780, y: 560 } },
    { night: 0, when: 'placed', text: 'Lamps shine over low land. Only high ground stops them.' },
    { night: 1, when: 'day', text: 'A mirror throws on any light that strikes it. Stand one where a lamp can reach it.', at: { x: 780, y: 460 } },
    { night: 3, when: 'day', text: 'The current is stronger tonight. Lost ships drift further.' },
  ],
};
