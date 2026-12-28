// The Sea Chart: the second print, earned by finishing the campaign.
import roman from '@fontsource/alegreya-sans/latin-400.css?inline';
import italic from '@fontsource/alegreya-sans/latin-400-italic.css?inline';
import medium from '@fontsource/alegreya-sans/latin-500.css?inline';
import mediumItalic from '@fontsource/alegreya-sans/latin-500-italic.css?inline';
import heavy from '@fontsource/alegreya-sans/latin-800.css?inline';
import { loadFaces, scoped, type Theme } from '../theme';
import { FACE } from './dial';
import { ICONS, LANTERN } from './icons';
import { LEAVES } from './leaves';
import { SCENES } from './scenes';
import { STAMPS } from './stamps';
import compact from '../compact.css?inline';
import panel from './panel.css?inline';
import { chartPrint } from './print';

/** Lettered along a curve, the way a chart names a stretch of water. */
const NAME = '<path id="lc-swell" d="M70 300C420 200 640 262 860 246S1220 170 1400 178" fill="none"/>'
  + '<text textLength="1290" lengthAdjust="spacing"><textPath href="#lc-swell">Lighthouse Coast</textPath></text>';

export const theme: Theme = {
  id: 'chart',
  ground: '#123440',
  css: [roman, italic, medium, mediumItalic, heavy, scoped('chart', panel), scoped('chart', compact)].join('\n'),
  ready: () => loadFaces('400', 'italic 400', '500', 'italic 500', '800'),
  print: chartPrint,
  dress: {
    icons: ICONS,
    lantern: LANTERN,
    dial: { face: FACE, lamp: { end: 62, step: 10, length: 14, marked: 22 }, arrival: [67.5, 74.5] },
    title: { box: '0 0 1440 420', fit: 'xMidYMid meet', draw: () => NAME },
    sketchSea: '',
    stamps: STAMPS,
    leaves: LEAVES,
    scenes: SCENES,
  },
};
