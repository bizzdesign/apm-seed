import { CAPABILITY_TREE, DATASET, flatten } from './plan';
import { n } from './review';
import { type AttributeUpdate, type CategoryDef, type ExistingObject, SEED_TYPES, type SeedType, TYPE_LABEL } from './types';
import { type Rng, isPersonAttr } from './values';

/**
 * Updating owners after the fact: once more people have an account in the
 * environment, give every owner field on the sample's objects one of them,
 * shared out evenly. It changes existing objects, so it is its own action with
 * its own review; seeding never does this. Pure; tested.
 */

/** The most objects one update may change: the certified tier's writes per confirmed action. */
export const MAX_OWNER_WRITES = 1000;

/** An attribute that holds a person, in a category this app may write. */
export interface OwnerField {
  categoryId: string;
  attrId: string;
  name: string;
  type: 'string' | 'text';
}

/** Every writable string or text attribute whose name says it holds a person. */
export function ownerFields(defs: readonly CategoryDef[]): OwnerField[] {
  const out: OwnerField[] = [];
  for (const cat of defs) {
    if (cat.readOnly) continue;
    for (const a of cat.attrs) {
      const type = a.type.toLowerCase();
      if ((type === 'string' || type === 'text') && isPersonAttr(a.name)) out.push({ categoryId: cat.id, attrId: a.id, name: a.name, type });
    }
  }
  return out;
}

/** The sample's names, per type: the objects an owner update may touch. */
export function sampleNames(): Record<SeedType, string[]> {
  return {
    'BDCore.Application': DATASET.apps.map((a) => a.name),
    'BDCore.SoftwareTechnology': DATASET.techs.map((t) => t.name),
    'BDCore.Capability': flatten(CAPABILITY_TREE).map((c) => c.node.name),
  };
}

export interface OwnerPlan {
  updates: AttributeUpdate[];
  /** Objects changed, per type. */
  objects: Record<SeedType, number>;
  /** Objects whose name appears more than once (the sample was added more than once). */
  copies: number;
  /** Owner fields set in all. */
  fields: number;
  /** The distinct owner attributes, by name. */
  fieldNames: string[];
  people: string[];
  writes: number;
}

const shuffle = <T>(list: readonly T[], rng: Rng): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/**
 * One update per object: every owner field gets the next person in a shuffled
 * round, so everyone owns about as much. The other values in those categories
 * are sent back as they were read, so only the owner fields change whether the
 * environment merges or replaces a category's values.
 */
export function planOwners(input: {
  objects: readonly ExistingObject[];
  fields: Partial<Record<SeedType, OwnerField[]>>;
  people: readonly string[];
  rng: Rng;
}): OwnerPlan {
  const people = shuffle([...new Set(input.people)], input.rng);
  const objects = Object.fromEntries(SEED_TYPES.map((t) => [t, 0])) as Record<SeedType, number>;
  const updates: AttributeUpdate[] = [];
  const fieldNames = new Set<string>();
  let fields = 0;
  let next = 0;
  if (!people.length) return { updates, objects, copies: 0, fields, fieldNames: [], people, writes: 0 };

  const seen = new Map<string, number>();
  const sorted = [...input.objects].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  for (const o of sorted) {
    const own = input.fields[o.type] ?? [];
    if (!own.length) continue;
    const attributes: AttributeUpdate['attributes'] = [];
    for (const categoryId of [...new Set(own.map((f) => f.categoryId))]) {
      const inCategory = own.filter((f) => f.categoryId === categoryId);
      const ids = new Set(inCategory.map((f) => f.attrId));
      const current = o.attributes.find((c) => c.id === categoryId)?.values ?? [];
      const values: AttributeUpdate['attributes'][number]['values'] = current.filter((v) => !ids.has(v.id));
      for (const f of inCategory) {
        values.push({ id: f.attrId, type: f.type, value: people[next++ % people.length]! });
        fieldNames.add(f.name);
        fields++;
      }
      attributes.push({ id: categoryId, values });
    }
    updates.push({ id: o.id, attributes });
    objects[o.type]++;
    seen.set(`${o.type}|${o.name}`, (seen.get(`${o.type}|${o.name}`) ?? 0) + 1);
  }
  const copies = [...seen.values()].reduce((s, c) => s + (c - 1), 0);
  return { updates, objects, copies, fields, fieldNames: [...fieldNames].sort(), people, writes: updates.length };
}

/** What the owner review says. */
export function ownerReview(plan: OwnerPlan): { headline: string; changes: string[]; people: string } {
  const total = SEED_TYPES.reduce((s, t) => s + plan.objects[t], 0);
  const parts = SEED_TYPES.filter((t) => plan.objects[t]).map((t) => `${n(plan.objects[t])} ${plan.objects[t] === 1 ? TYPE_LABEL[t].one : TYPE_LABEL[t].many}`);
  const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
  const shown = plan.people.slice(0, 6);
  return {
    headline: `Replace the owners on ${n(total)} ${total === 1 ? 'object' : 'objects'}`,
    changes: [
      `${list(parts)} with the sample’s names${plan.copies ? `, including ${n(plan.copies)} ${plan.copies === 1 ? 'copy' : 'copies'} from adding the sample more than once` : ''}`,
      `${n(plan.fields)} owner ${plan.fields === 1 ? 'field' : 'fields'}: ${list(plan.fieldNames.map((f) => `“${f}”`))}`,
    ],
    people: `Shared out evenly among the ${n(plan.people.length)} ${plan.people.length === 1 ? 'person' : 'people'} with an account here: ${shown.join(', ')}${plan.people.length > shown.length ? `, and ${n(plan.people.length - shown.length)} more` : ''}.`,
  };
}
