import { type AttributeCategoryDefinitionType, type AttributeCategoryValuesPayload, BDCore, type UUID, assertIsUUID } from '@bizzdesign/sdk-bundle/browser';
import { type SignedIn } from './sdk';
import { type AttributeUpdate, type CategoryDef, type ExistingObject, type Inventory, type NewObject, type NewRelation, SEED_TYPES, type SeedType, type StoredValue, type Target } from './types';

/**
 * The signed-in environment as a seeding target. Every SDK call APM Seed makes
 * is in this file: reads of counts, names and the attribute model, three
 * writes (create objects, set their attributes, create relations) and one
 * delete. A seeding run never updates, hides or deletes anything it didn't
 * create in that run, with two exceptions, each its own confirmed choice:
 * deleting an earlier sample first (objects with the sample's names,
 * src/clear.ts), and the owner update, which rewrites the owner fields of
 * those objects (src/owners.ts).
 */

const PAGE = 100;

/**
 * The category types whose attributes get values: Unify's built-in (core), the
 * tenant's own (user), and APM's (apm: APM Application, Technology and Capability
 * Properties, typed `APM` since backend changeset zz-106, NGH-10814). The SDK
 * reads only core and user unless asked, so without `apm` APM's attributes stay
 * empty. SDK 8.2.2 doesn't list `apm` among its types yet (9.1.11 does); it
 * lower-cases the type the server returns and keeps what's in this list, so it
 * reads them all the same. Styling categories are left out on purpose.
 */
const CATEGORY_TYPES = ['core', 'user', 'apm'] as unknown as AttributeCategoryDefinitionType[];

/** Ids are made by the plan (crypto.randomUUID), so this only checks them. */
const uuid = (s: string): UUID => {
  assertIsUUID(s);
  return s;
};

const chunks = <T>(list: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/**
 * A value as read, in the shape a write takes: a reference becomes its object's
 * id. Sent back as it was, so an owner update keeps the other values in a category.
 */
function stored(a: { id: string; type: string; value?: unknown; currency?: string }): StoredValue {
  const value = a.type === 'reference' && a.value && typeof a.value === 'object' && 'id' in a.value ? a.value.id : a.value;
  return { id: a.id, type: a.type, value, ...(a.type === 'money' && a.currency ? { currency: a.currency as StoredValue['currency'] } : {}) };
}

/** The SDK's typed errors, as one sentence. */
function failure(what: string, errors: unknown): Error {
  const list = Array.isArray(errors) ? errors : [errors];
  const text = list
    .slice(0, 3)
    .map((e) => (e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : JSON.stringify(e)))
    .join(' · ');
  return new Error(`${what} failed: ${text}${list.length > 3 ? ` (and ${list.length - 3} more)` : ''}`);
}

/**
 * Runs one write. The SDK returns most refusals, but throws some (InvalidInputError
 * as a bare “Invalid Input”) with the server's own reason in `error`: that goes
 * into the message too, so a stop says what was wrong.
 */
async function writing<T>(what: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const detail = error && typeof error === 'object' && 'error' in error ? (error as { error?: unknown }).error : undefined;
    throw detail ? failure(what, detail) : error;
  }
}

export function tenantTarget(session: SignedIn, label: string): Target {
  const { kg } = session;
  const objectCount = (types: SeedType[] | typeof BDCore.objectTypes) =>
    kg.getObjects({ filter: { types: [...types] }, selector: {} }).getCount();

  async function clashes(type: SeedType, names: string[]): Promise<{ count: number; examples: string[] }> {
    let count = 0;
    const examples: string[] = [];
    for (const part of chunks(names, PAGE)) {
      const filter = { types: [type], names: part };
      count += await kg.getObjects({ filter, selector: {} }).getCount();
      const page = await kg.getObjects({ filter, selector: {} }).asPages({ pageSize: PAGE }).getPage(0);
      for (const o of page) if (examples.length < 8 && !examples.includes(o.name)) examples.push(o.name);
    }
    return { count, examples };
  }

  return {
    label,

    async inventory(names) {
      const [apps, techs, caps, objects, dependencies, hierarchy] = await Promise.all([
        objectCount(['BDCore.Application']),
        objectCount(['BDCore.SoftwareTechnology']),
        objectCount(['BDCore.Capability']),
        objectCount(BDCore.objectTypes),
        kg.getRelations({ filter: { type: 'BDCore.DependencyRelation' } }).getCount(),
        kg.getRelations({ filter: { type: 'BDCore.HierarchyRelation' } }).getCount(),
      ]);
      const found = {} as Inventory['clashes'];
      for (const type of SEED_TYPES) found[type] = names[type].length ? await clashes(type, names[type]) : { count: 0, examples: [] };
      return {
        counts: { 'BDCore.Application': apps, 'BDCore.SoftwareTechnology': techs, 'BDCore.Capability': caps },
        objects,
        relations: dependencies + hierarchy,
        clashes: found,
      };
    },

    async definitions(type) {
      const out: CategoryDef[] = [];
      for await (const c of kg.getAttributeCategoryDefinitions({ types: [type], attributeCategoryDefinitionTypes: CATEGORY_TYPES }).stream()) {
        out.push({
          id: c.id,
          name: c.name,
          attrs: c.attributeDefinitions.map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            ...(a.type === 'money' ? { currency: a.currency } : {}),
            ...(a.type === 'enum' ? { enumValues: a.enumValues.map((v) => ({ id: v.id, name: v.name })) } : {}),
          })),
        });
      }
      return out;
    },

    people: () => session.people(),

    async objectsNamed(type, names, categoryIds) {
      const out: ExistingObject[] = [];
      for (const part of chunks(names, PAGE)) {
        const filter = { types: [type], names: part };
        if (!categoryIds.length) {
          for await (const o of kg.getObjects({ filter, selector: {} }).stream()) out.push({ id: o.id, type, name: o.name, attributes: [] });
          continue;
        }
        const objects = kg.getObjects({ filter, selector: { attributeCategories: { ids: categoryIds } } });
        for await (const o of objects.stream()) {
          out.push({
            id: o.id,
            type,
            name: o.name,
            attributes: (o.attributeCategories ?? []).map((c) => ({
              id: c.id,
              values: c.attributes.filter((a) => a.value !== null && a.value !== undefined).map((a) => stored(a as Parameters<typeof stored>[0])),
            })),
          });
        }
      }
      return out;
    },

    async createObjects(objects: NewObject[]) {
      const result = await writing('Creating objects', () => kg.createObjects(objects.map((o) => ({ id: uuid(o.id), type: o.type, name: o.name, description: o.description }))));
      if (!result.ok) throw failure('Creating objects', result.val);
    },

    // Attributes are set after creating: values sent with a create are dropped.
    async updateObjects(updates: AttributeUpdate[]) {
      // Values are generated from, or read back from, this environment's own attribute model.
      const result = await writing('Setting attribute values', () => kg.updateObjects(updates.map((u) => ({ id: uuid(u.id), attributes: u.attributes as AttributeCategoryValuesPayload<'BDCore'>[] }))));
      if (!result.ok) throw failure('Setting attribute values', result.val);
    },

    async createRelations(relations: NewRelation[]) {
      const result = await writing('Creating relations', () => kg.createRelations(relations.map((r) => ({ id: uuid(r.id), roleName: r.roleName, sourceObjectId: uuid(r.sourceObjectId), targetObjectId: uuid(r.targetObjectId), name: '' }))));
      if (!result.ok) throw failure('Creating relations', result.val);
    },

    // Deleting an object deletes its relations and attribute values with it.
    async deleteObjects(ids: string[]) {
      const result = await writing('Deleting the earlier sample', () => kg.deleteObjects({ ids: ids.map(uuid) }));
      if (!result.ok) throw failure('Deleting the earlier sample', result.val);
    },
  };
}
