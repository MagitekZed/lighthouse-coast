import { CAMPAIGN } from '../game/maps';
import { letterFor, pageFor, PAPERS, papersRead } from './story';

describe('the story', () => {
  it('has a letter before every coast of the campaign and a page after it, in playing order', () => {
    expect(PAPERS).toEqual(CAMPAIGN.flatMap((m) => [letterFor(m.id), pageFor(m.id)]));
  });

  it('is come by one paper at a time', () => {
    expect(papersRead([])).toEqual([]);
    const [a, b, c] = PAPERS;
    expect(papersRead([c!.id, 'behind', a!.id])).toEqual([a, c]);
    expect(papersRead([b!.id])).toEqual([b]);
  });

  it('names places that are on the chart it goes with', () => {
    const named: Readonly<Record<string, readonly string[]>> = {
      'first-light': ['Ferrow', 'Gull Head', 'the Kettle'], 'two-clocks': ['Marrow', 'the Tines', 'the Orrin Gate'],
      'blind-side': ['Hollin', 'Gaunt Head', 'the Throat'], 'yellow-fields': ['Colza Vale', 'the Threshers'],
      'stepping-stones': ['Garsby', 'Back Sound'],
      haar: ['Saint Brannoc', 'the Skerries'], 'old-station': ['Thornwick', 'the Old Deep', 'the New Deep', 'Long Neb'],
      'shifting-bar': ['Skelby', 'Long Dun'], equinox: ['Lantern Haven'],
    };
    const told = PAPERS.flatMap((p) => [p.from, ...p.text]).join(' ');
    for (const m of CAMPAIGN) {
      for (const place of named[m.id]!) {
        expect(m.labels.map((l) => l.text.toLowerCase().replace(/^the /, ''))).toContain(place.toLowerCase().replace(/^the /, ''));
        expect(told).toContain(place);
      }
    }
  });
});
