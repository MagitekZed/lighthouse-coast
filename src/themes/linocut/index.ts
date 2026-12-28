// Linocut: the look of the game.
import medium from '@fontsource/alegreya-sans/latin-500.css?inline';
import mediumItalic from '@fontsource/alegreya-sans/latin-500-italic.css?inline';
import heavy from '@fontsource/alegreya-sans/latin-800.css?inline';
import { loadFaces, scoped, type Theme } from '../theme';
import { FACE } from './dial';
import { loadGouge } from './gouge';
import { ICONS, LANTERN } from './icons';
import { LEAVES } from './leaves';
import { SCENES } from './scenes';
import { STAMPS } from './stamps';
import compact from '../compact.css?inline';
import panel from './panel.css?inline';
import { poster, WAVES } from './poster';
import { linocutPrint } from './print';

export const theme: Theme = {
  id: 'linocut',
  ground: '#07090b',
  css: [medium, mediumItalic, heavy, scoped('linocut', panel), scoped('linocut', compact)].join('\n'),
  ready: () => Promise.all([loadGouge(), loadFaces('500', 'italic 500', '800')]),
  print: linocutPrint,
  dress: {
    icons: ICONS,
    lantern: LANTERN,
    dial: { face: FACE, lamp: { end: 64, step: 12, length: 16, marked: 24 }, arrival: [65, 77] },
    title: { box: '0 0 1440 900', fit: 'xMaxYMin meet', draw: poster },
    sketchSea: WAVES,
    stamps: STAMPS,
    leaves: LEAVES,
    scenes: SCENES,
  },
};
