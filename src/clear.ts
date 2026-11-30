import { andList, n } from './review';
import { type ExistingObject, SEED_TYPES, type SeedType, TYPE_LABEL } from './types';

/**
 * Deleting an earlier sample before adding a new one: only objects of the
 * three sample types whose name is one of the sample's, copies included.
 * Deleting an object deletes its relations and attribute values with it, so
 * relations aren't listed separately. Anything else in the environment stays.
 * Pure; tested.
 */

/** The most objects one run may delete (app.json's deletes per click): two copies of the whole sample. */
export const MAX_DELETES = 2000;

export interface EarlierSample {
  ids: string[];
  counts: Record<SeedType, number>;
}

export function earlierSample(objects: readonly Pick<ExistingObject, 'id' | 'type'>[]): EarlierSample {
  const counts = Object.fromEntries(SEED_TYPES.map((t) => [t, 0])) as Record<SeedType, number>;
  const ids = [...new Set(objects.map((o) => o.id))];
  const seen = new Set<string>();
  for (const o of objects) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    counts[o.type]++;
  }
  return { ids, counts };
}

/** E.g. “439 applications, 322 technologies and 67 capabilities”. */
export function describeEarlier(e: EarlierSample): string {
  return andList(SEED_TYPES.filter((t) => e.counts[t]).map((t) => `${n(e.counts[t])} ${e.counts[t] === 1 ? TYPE_LABEL[t].one : TYPE_LABEL[t].many}`));
}
