import type { MapDef } from '../types';
import { RULES } from '../rules';
import { firstLight } from './firstLight';
import { twoClocks } from './twoClocks';
import { blindSide } from './blindSide';
import { yellowFields } from './yellowFields';
import { steppingStones } from './steppingStones';
import { haar } from './haar';
import { oldStation } from './oldStation';
import { shiftingBar } from './shiftingBar';
import { equinox } from './equinox';
import { longGallery } from './longGallery';
import { oxbow } from './oxbow';
import { longWatch } from './longWatch';

/**
 * In playing order. Here a lane is uncharted on the first night ships use it, and a field cannot be sold again, or a
 * square of them would pay for itself overnight. That is said here and not on the charts themselves, for a run sails
 * some of those too.
 */
export const CAMPAIGN: readonly MapDef[] = [
  firstLight, twoClocks, blindSide, yellowFields, steppingStones, haar, oldStation, shiftingBar, equinox, longGallery, oxbow,
].map((map) => ({ ...map, rules: { ...map.rules, uncharted: 'new', field: { ...RULES.field, sells: false } } }));
export const LONG_WATCH: MapDef = longWatch;
export const mapById = (id: string): MapDef | undefined => [...CAMPAIGN, LONG_WATCH].find((m) => m.id === id);
