import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const haar: MapDef = {
  id: 'haar',
  name: 'Haar',
  blurb: 'Sea fog, crossing lanes, and bells.',
  land: [
    pts(-10, -10, 560, -10, 620, 70, 560, 170, 440, 200, 360, 280, 230, 290, 120, 380, -10, 400),
    pts(700, 330, 790, 270, 930, 250, 1050, 300, 1090, 390, 1040, 440, 960, 445, 890, 460, 800, 540, 700, 520, 645, 430),
    pts(540, 800, 610, 760, 710, 770, 770, 830, 730, 900, 620, 910, 550, 870),
    pts(180, 780, 250, 745, 330, 770, 340, 830, 260, 860, 190, 840),
    pts(1290, 560, 1370, 530, 1460, 580, 1480, 680, 1430, 760, 1330, 750, 1280, 660),
    pts(1140, 110, 1200, 80, 1280, 110, 1290, 170, 1210, 200, 1150, 170),
    pts(1610, 1010, 1100, 1010, 1180, 920, 1320, 900, 1430, 850, 1520, 860, 1610, 810),
  ],
  ridges: [pts(760, 340, 860, 300, 960, 310, 980, 360, 880, 390, 790, 410)],
  meadows: [
    pts(40, 90, 460, 90, 420, 180, 330, 240, 60, 330),
    // Every field over there needs a jetty of its own; these are by the harbour.
    pts(850, 415, 890, 402, 1000, 352, 1050, 362, 1062, 395, 1030, 425, 960, 432, 880, 445),
  ],
  reefs: [
    { x: 410, y: 686, r: 24 }, { x: 449, y: 677, r: 14 }, { x: 541, y: 697, r: 20 }, { x: 660, y: 687, r: 20 },
    { x: 693, y: 680, r: 12 }, { x: 1346, y: 455, r: 18 }, { x: 1247, y: 511, r: 18 }, { x: 1277, y: 504, r: 12 },
    { x: 1178, y: 609, r: 22 }, { x: 730, y: 687, r: 16 }, { x: 891, y: 648, r: 18 }, { x: 884, y: 678, r: 12 },
    { x: 1205, y: 385, r: 20 },
  ],
  harbour: { col: 23, row: 10 },
  lanes: [
    { name: 'West Sound', points: pts(0, 610, 240, 600, 500, 640, 740, 650, 890, 600, 935, 500) },
    { name: 'The Haaf', points: pts(1600, 260, 1420, 320, 1260, 420, 1160, 540, 1050, 580, 955, 500) },
    { name: 'Selkie Gut', points: pts(1010, 0, 1070, 100, 1130, 230, 1160, 360, 1140, 480, 1060, 570, 955, 500), opens: 4 },
  ],
  nights: [
    night(135, 13.5, 'clear', sail(0, 'sloop', 3)),
    night(135, 14, 'fog', sail(0, 'sloop', 4)),
    night(135, 16, 'clear', sail(0, 'packet', 4), sail(1, 'sloop', 3)),
    night(135, 16, 'fog', sail(0, 'sloop', 4), sail(1, 'freighter', 4)),
    night(135, 17, 'fog', sail(0, 'packet', 4), sail(1, 'sloop', 3), sail(2, 'sloop', 4)),
  ],
  startOil: 39, stipend: 14, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 3,
  labels: [
    { text: 'West Sound', x: 180, y: 530, kind: 'water', size: 28 },
    { text: 'The Haaf', x: 1440, y: 390, kind: 'water', size: 28 },
    { text: 'Saint Brannoc', x: 768, y: 470, kind: 'land', size: 22 },
    { text: 'Mewstone', x: 650, y: 840, kind: 'land', size: 18 },
    { text: 'Whin Island', x: 1380, y: 650, kind: 'land', size: 20 },
    { text: 'Fetlar Side', x: 250, y: 170, kind: 'land', size: 30 },
    { text: 'The Skerries', x: 520, y: 570, kind: 'water', size: 20 },
    { text: 'Lamb Holm', x: 260, y: 805, kind: 'land', size: 14 },
    { text: 'Selkie', x: 1215, y: 140, kind: 'land', size: 16 },
    { text: 'Selkie Gut', x: 985, y: 130, kind: 'water', size: 20 },
    { text: 'Haar Deeps', x: 1000, y: 770, kind: 'water', size: 34 },
  ],
  hints: [
    { night: 0, when: 'day', text: 'Ships within earshot of a bell buoy keep their course without any light.', at: { x: 660, y: 620 } },
    { night: 1, when: 'today', text: 'Fog tonight. It shortens every beam, but a bell carries just as far.' },
    { night: 1, when: 'day', text: 'The Haaf opens tomorrow. No lamp on this side will reach all of it.', at: { x: 1220, y: 470 } },
    { night: 2, when: 'day', text: 'Packets sail fast, so they need light at different moments.' },
    { night: 3, when: 'today', text: 'Freighters are slow and pay double. They take longer to float free.' },
    { night: 3, when: 'day', text: 'Selkie Gut opens tomorrow, east of the harbour.', at: { x: 1154, y: 340 } },
    { night: 4, when: 'day', text: 'Selkie Gut opens tonight.', at: { x: 1154, y: 340 } },
  ],
};
