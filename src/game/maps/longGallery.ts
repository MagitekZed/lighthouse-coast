import type { MapDef } from '../types';
import { night, pts, sail } from './draw';

export const longGallery: MapDef = {
  id: 'long-gallery',
  name: 'The Long Gallery',
  blurb: 'Three dark reaches between cliffs. Pass the light along.',
  land: [
    pts(
      -10, -10, 1610, -10, 1610, 112, 1520, 128, 1440, 150, 1370, 190, 1310, 250, 1250, 330, 1205, 420, 1165, 500, 1125, 570, 1088, 602, 1040, 610, 998, 598,
      990, 540, 960, 506, 928, 474, 898, 443, 868, 412, 844, 384, 834, 336, 800, 322, 740, 326, 690, 320, 640, 326, 590, 346, 540, 390, 500, 450, 470, 516, 450, 556, 452, 606, 458, 650, 441, 675, 402, 684, 352, 680, 332, 696,
      330, 756, 336, 788, 372, 798, 415, 800, 460, 792, 492, 768, 530, 735, 570, 665, 610, 590, 650, 526, 690, 480, 722, 476, 744, 522, 782, 557, 812, 590, 842, 622, 872, 650, 902, 682, 932, 712, 962, 742, 992, 772, 1024, 795, 1060, 801, 1140, 801,
      1230, 799, 1330, 797, 1430, 792, 1520, 790, 1610, 788, 1610, 1010, -10, 1010,
    ),
    pts(1610, 300, 1540, 308, 1470, 340, 1400, 400, 1350, 470, 1310, 545, 1300, 590, 1282, 636, 1290, 664, 1310, 665, 1400, 650, 1500, 646, 1610, 640),
  ],
  ridges: [
    // The Lectern, with a ledge under its point where there is no room for a tower.
    pts(960, 120, 1180, 110, 1240, 180, 1222, 300, 1180, 420, 1140, 500, 1116, 548, 1060, 558, 1012, 555, 978, 508, 946, 476, 914, 444, 884, 414, 853, 380, 860, 330, 880, 220),
    // Over the second bend, and down round the outside of it to the water, but for a ledge.
    pts(400, 200, 560, 150, 860, 160, 862, 300, 838, 318, 812, 280, 690, 280, 684, 306, 630, 316, 580, 336, 530, 376, 492, 438, 462, 470, 390, 462, 372, 330),
    // Between the town and the third reach, and at the head of the water.
    pts(214, 600, 232, 530, 300, 512, 350, 522, 366, 562, 436, 560, 440, 608, 446, 646, 430, 664, 396, 672, 340, 667, 250, 645),
    pts(316, 806, 404, 813, 466, 803, 500, 776, 528, 750, 556, 752, 580, 800, 560, 880, 470, 900, 350, 880),
    // The Pulpit, and on along the outside of the first bend.
    pts(690, 488, 720, 486, 733, 530, 770, 562, 800, 593, 830, 625, 860, 653, 890, 685, 920, 715, 950, 745, 980, 775, 1012, 805, 1060, 812, 1140, 812, 1230, 811, 1330, 809, 1420, 806, 1430, 880, 1180, 900, 1040, 960, 770, 960, 712, 870, 684, 760, 646, 640, 638, 574, 650, 532, 670, 508),
    // Between the first reach and the Back Stair, down to the point where they meet.
    pts(1580, 330, 1490, 356, 1440, 420, 1390, 500, 1330, 556, 1318, 604, 1294, 652, 1320, 650, 1420, 636, 1580, 622),
  ],
  meadows: [pts(60, 420, 262, 400, 280, 600, 60, 620)],
  // On both sides of the way, like ushers.
  reefs: [
    { x: 1318, y: 482, r: 14 }, { x: 1206, y: 502, r: 13 }, { x: 604, y: 550, r: 14 }, { x: 524, y: 680, r: 13 }, { x: 536, y: 486, r: 12 }, { x: 478, y: 588, r: 12 },
  ],
  // Deep right up to the cliffs, as a drowned valley is.
  shelf: 0,
  // A sill across the second reach, which no one lamp can light; and one just inside the mouth, where crews still know their course from the open sea.
  banks: [
    { x: 832, y: 590, r: 19 }, { x: 848, y: 580, r: 24 }, { x: 864, y: 571, r: 27 }, { x: 881, y: 562, r: 26 }, { x: 898, y: 552, r: 23 }, { x: 914, y: 542, r: 20 },
    { x: 1388, y: 252, r: 16 }, { x: 1402, y: 242, r: 21 }, { x: 1417, y: 232, r: 25 }, { x: 1433, y: 222, r: 25 }, { x: 1449, y: 214, r: 22 }, { x: 1465, y: 207, r: 18 },
  ],
  harbour: { col: 7, row: 17 },
  lanes: [
    { name: 'The Gallery', points: pts(1600, 205, 1490, 235, 1400, 295, 1325, 385, 1270, 480, 1205, 580, 1130, 680, 1040, 715, 965, 665, 910, 607, 864, 550, 806, 466, 725, 398, 640, 412, 580, 490, 530, 575, 502, 628, 474, 680, 430, 712, 374, 716) },
    { name: 'The Back Stair', points: pts(1600, 712, 1480, 717, 1350, 731, 1230, 737, 1130, 734, 1040, 717, 965, 665, 910, 607, 864, 550, 806, 466, 725, 398, 640, 412, 580, 490, 530, 575, 502, 628, 474, 680, 430, 712, 374, 716), opens: 3 },
  ],
  nights: [
    night(180, 13, 'clear', sail(0, 'sloop', 2)),
    night(180, 14, 'clear', sail(0, 'sloop', 4)),
    night(200, 17, 'clear', sail(0, 'sloop', 4), sail(0, 'packet', 4)),
    night(180, 17, 'clear', sail(0, 'sloop', 5), sail(1, 'sloop', 4)),
    night(205, 17, 'fog', sail(0, 'packet', 4), sail(0, 'freighter', 3), sail(1, 'sloop', 5)),
  ],
  startOil: 72, stipend: 17, lives: 5, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], steadyLamps: 2,
  rules: { chain: true },
  labels: [
    { text: 'The Long Gallery', x: 1290, y: 430, kind: 'water', size: 24, angle: -1.02 },
    { text: 'The Back Stair', x: 1470, y: 690, kind: 'water', size: 20 },
    { text: 'The Ushers', x: 560, y: 610, kind: 'water', size: 16, angle: -0.95 },
    { text: 'Ulgarth', x: 170, y: 690, kind: 'land', size: 26 },
    { text: 'The Glebe', x: 160, y: 440, kind: 'land', size: 18 },
    { text: 'The Lectern', x: 1060, y: 86, kind: 'land', size: 20 },
    { text: 'The Organ Loft', x: 700, y: 124, kind: 'land', size: 18 },
    { text: 'The Pulpit', x: 622, y: 720, kind: 'land', size: 17 },
    { text: 'Ulgarth Fell', x: 210, y: 230, kind: 'land', size: 24 },
  ],
  hints: [
    // Few squares see that ledge at all, so the lamp's place is shown before the mirrors'.
    { night: 0, when: 'today', until: 'lamp', text: 'A lamp on this low ground can strike the ledge at the first bend.', at: { x: 1300, y: 620 } },
    { night: 0, when: 'today', until: 'mirror', text: 'No tower fits on this ledge, but a mirror does. Let the lamp strike it, and aim it onward.', at: { x: 1020, y: 580 } },
    { night: 0, when: 'today', text: 'Mirrors light mirrors here. Hand the light on to this ledge, and one lamp serves it all.', at: { x: 740, y: 300 } },
    { night: 1, when: 'day', text: 'Bells need shallow water. It is deep up to the cliffs here, except over sand like this.', at: { x: 860, y: 580 } },
    { night: 1, when: 'night', text: 'Hold a lamp on a mirror, and every mirror after it stays lit as well.', at: { x: 1020, y: 580 } },
    { night: 2, when: 'day', text: 'The Back Stair opens tomorrow. It comes in from the east and meets the first at this bend.', at: { x: 1130, y: 740 } },
    { night: 2, when: 'today', text: 'A twin lens strikes the first mirror twice a turn, and so it goes on down the line.', at: { x: 1020, y: 580 } },
    { night: 3, when: 'day', text: 'The Back Stair opens tonight. One more mirror on this ledge could throw light along it.', at: { x: 1100, y: 580 } },
    { night: 3, when: 'today', text: 'Fog comes tomorrow, and mirrors will throw less far in it. Keep some oil back.' },
    { night: 4, when: 'day', text: 'In this fog one bend cannot light the other. A lamp on this shore can reach the second.', at: { x: 620, y: 580 } },
  ],
};
