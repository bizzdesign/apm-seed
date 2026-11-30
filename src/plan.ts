import captree from './data/captree.json';
import dataset from './data/dataset.json';
import {
  type AttributeUpdate,
  type CapNode,
  type CategoryDef,
  type Dataset,
  type NewObject,
  type NewRelation,
  type Options,
  type SampleObject,
  SEED_TYPES,
  type SeedType,
} from './types';
import { profileFor } from './profile';
import { type Rng, type Source, categoryValues } from './values';

/**
 * Everything one run writes, worked out before the first write: objects with
 * their ids, the attribute values to set on them, and the relations between
 * them. Because ids are made here, relations need no lookups afterwards and
 * the review shows exact numbers. Pure; tested.
 */

export const DATASET = dataset as Dataset;

/** The most writes one run may make: the whole sample, everything ticked, fits. app.json's write limit per click matches. */
export const MAX_WRITES = 5000;
export const CAPABILITY_TREE = captree as CapNode[];

export interface Plan {
  objects: NewObject[];
  updates: AttributeUpdate[];
  relations: NewRelation[];
  counts: {
    applications: number;
    technologies: number;
    capabilities: number;
    attributeUpdates: number;
    hierarchy: number;
    enables: number;
    dependsOn: number;
  };
  /** Attribute values or owners were asked for on applications or technologies. */
  valuesAsked: boolean;
  /**
   * Per type, the attributes that get values: from the source data (for at least one
   * object), from the object's profile (fits, TIME, AI scores), or only made up.
   */
  filled: Record<SeedType, { fromData: string[]; profile: string[]; madeUp: string[] }>;
  /** Every write the run makes: objects, attribute updates and relations (at most MAX_WRITES with the whole sample). */
  writes: number;
  /** Objects to delete before any of that: an earlier sample, when the person chose to (src/clear.ts). */
  deletes?: string[];
}

/** No attribute values for any type: for plans that only update owners. */
export const noValuesFilled = (): Plan['filled'] => ({
  'BDCore.Application': { fromData: [], profile: [], madeUp: [] },
  'BDCore.SoftwareTechnology': { fromData: [], profile: [], madeUp: [] },
  'BDCore.Capability': { fromData: [], profile: [], madeUp: [] },
});

export interface PlanInput {
  options: Options;
  defs: Partial<Record<SeedType, CategoryDef[]>>;
  /** Names for owner attributes: the environment's people or the sample names. */
  people: readonly string[];
  rng: Rng;
  uuid: () => string;
  today: Date;
}

export const DEFAULT_OPTIONS: Options = {
  applications: DATASET.apps.length,
  technologies: DATASET.techs.length,
  portfolio: true,
  attributes: true,
  owners: true,
  realPeople: false,
  capabilities: true,
  appTech: true,
};

/** The sample names this run would create, per type, for the clash check. */
export function plannedNames(o: Options): Record<SeedType, string[]> {
  return {
    'BDCore.Application': o.portfolio ? DATASET.apps.slice(0, o.applications).map((a) => a.name) : [],
    'BDCore.SoftwareTechnology': o.portfolio ? DATASET.techs.slice(0, o.technologies).map((t) => t.name) : [],
    'BDCore.Capability': o.capabilities ? flatten(CAPABILITY_TREE).map((c) => c.node.name) : [],
  };
}

export function flatten(tree: readonly CapNode[]): { node: CapNode; parent?: CapNode }[] {
  const out: { node: CapNode; parent?: CapNode }[] = [];
  const walk = (node: CapNode, parent?: CapNode) => {
    out.push({ node, parent });
    for (const child of node.children ?? []) walk(child, node);
  };
  for (const node of tree) walk(node);
  return out;
}

// ── The plan ──

export function buildPlan({ options: o, defs, people, rng, uuid, today }: PlanInput): Plan {
  const objects: NewObject[] = [];
  const updates: AttributeUpdate[] = [];
  const relations: NewRelation[] = [];
  const fill = { attributes: o.attributes, owners: o.owners };
  const appIds = new Map<string, string>();
  const techIds = new Map<string, string>();

  const sources = Object.fromEntries(SEED_TYPES.map((t) => [t, { data: new Set<string>(), profile: new Set<string>(), madeUp: new Set<string>() }])) as Record<
    SeedType,
    Record<Source, Set<string>>
  >;
  const add = (type: SeedType, item: SampleObject, withAttributes: boolean) => {
    const id = uuid();
    objects.push({ id, type, name: item.name, description: item.description });
    if (withAttributes) {
      const seen = (attr: { name: string }, source: Source) => sources[type][source].add(attr.name);
      const attributes = categoryValues(defs[type] ?? [], fill, rng, people, today, { item, profile: profileFor(item, type), seen });
      if (attributes.length) updates.push({ id, attributes });
    }
    return id;
  };
  const relate = (roleName: NewRelation['roleName'], sourceObjectId: string, targetObjectId: string) =>
    relations.push({ id: uuid(), roleName, sourceObjectId, targetObjectId });

  if (o.portfolio) {
    const withAttributes = o.attributes || o.owners;
    for (const a of DATASET.apps.slice(0, clamp(o.applications, DATASET.apps.length))) appIds.set(a.name, add('BDCore.Application', a, withAttributes));
    for (const t of DATASET.techs.slice(0, clamp(o.technologies, DATASET.techs.length))) techIds.set(t.name, add('BDCore.SoftwareTechnology', t, withAttributes));
  }

  let hierarchy = 0;
  let enables = 0;
  if (o.capabilities) {
    const capIds = new Map<CapNode, string>();
    const flat = flatten(CAPABILITY_TREE);
    for (const { node } of flat) capIds.set(node, add('BDCore.Capability', node, o.attributes || o.owners));
    for (const { node, parent } of flat) {
      if (!parent) continue;
      relate('isParentOf', capIds.get(parent)!, capIds.get(node)!);
      hierarchy++;
    }
    // Links only reach applications and technologies made in this run.
    const capByName = new Map(flat.map(({ node }) => [node.name, capIds.get(node)!]));
    for (const [items, ids] of [[DATASET.apps, appIds], [DATASET.techs, techIds]] as const) {
      for (const item of items) {
        const id = ids.get(item.name);
        if (!id) continue;
        for (const capability of item.capabilities ?? []) {
          const capId = capByName.get(capability);
          if (!capId) continue;
          relate('enables', id, capId);
          enables++;
        }
      }
    }
  }

  let dependsOn = 0;
  if (o.appTech) {
    for (const app of DATASET.apps) {
      const appId = appIds.get(app.name);
      if (!appId) continue;
      for (const techName of app.techs ?? []) {
        const techId = techIds.get(techName);
        if (!techId) continue;
        relate('dependsOn', appId, techId);
        dependsOn++;
      }
    }
  }

  const count = (type: SeedType) => objects.filter((x) => x.type === type).length;
  return {
    objects,
    updates,
    relations,
    counts: {
      applications: count('BDCore.Application'),
      technologies: count('BDCore.SoftwareTechnology'),
      capabilities: count('BDCore.Capability'),
      attributeUpdates: updates.length,
      hierarchy,
      enables,
      dependsOn,
    },
    filled: Object.fromEntries(
      SEED_TYPES.map((t) => {
        const s = sources[t];
        const fromData = [...s.data].sort();
        const profile = [...s.profile].filter((n) => !s.data.has(n)).sort();
        return [t, { fromData, profile, madeUp: [...s.madeUp].filter((n) => !s.data.has(n) && !s.profile.has(n)).sort() }];
      }),
    ) as Plan['filled'],
    valuesAsked: o.portfolio && (o.attributes || o.owners) && count('BDCore.Application') + count('BDCore.SoftwareTechnology') > 0,
    writes: objects.length + updates.length + relations.length,
  };
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number.isFinite(n) ? n : 0)));
