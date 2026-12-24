import type { MapDef } from '../types';
import { firstLight } from './firstLight';
import { twoClocks } from './twoClocks';
import { blindSide } from './blindSide';
import { yellowFields } from './yellowFields';
import { haar } from './haar';
import { equinox } from './equinox';
import { longWatch } from './longWatch';

/** In playing order. */
export const CAMPAIGN: readonly MapDef[] = [firstLight, twoClocks, blindSide, yellowFields, haar, equinox];
export const LONG_WATCH: MapDef = longWatch;
export const mapById = (id: string): MapDef | undefined => [...CAMPAIGN, LONG_WATCH].find((m) => m.id === id);
