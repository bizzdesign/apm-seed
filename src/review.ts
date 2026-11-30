import { type Plan } from './plan';
import { type CategoryDef, type Inventory, SEED_TYPES, type SeedType, TYPE_LABEL } from './types';

/**
 * What the review says before anything is written: what the environment holds
 * already, which sample names exist there, and what this run adds. Pure; tested.
 */

export const n = (x: number) => x.toLocaleString('en-GB');
/** “a”, “a and b”, “a, b and c”. */
export const andList = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

/**
 * APM's own attribute categories, created per tenant by the backend migration
 * zz-81-apm-create-attribute-categories when APM is enabled. Matched by id or
 * name, as APM's later migrations do.
 */
export const APM_CATEGORIES: Record<'BDCore.Application' | 'BDCore.SoftwareTechnology', { id: string; name: string }> = {
  'BDCore.Application': { id: '43b90635-02d1-4c34-8748-b58e2f7bcf7c', name: 'APM Application Properties' },
  'BDCore.SoftwareTechnology': { id: 'a0ce1709-8c42-4e0f-96c2-ec8dc6a44609', name: 'APM Technology Properties' },
};

/** The types whose APM attribute category is missing, of those whose attribute model was read. */
export function apmMissing(defs: Partial<Record<SeedType, CategoryDef[]>>): SeedType[] {
  return (Object.keys(APM_CATEGORIES) as (keyof typeof APM_CATEGORIES)[]).filter((t) => {
    const list = defs[t];
    return list !== undefined && !list.some((c) => c.id === APM_CATEGORIES[t].id || c.name === APM_CATEGORIES[t].name);
  });
}

export interface Review {
  /** Anything there at all: then the person must say they know the sample is added alongside. */
  hasData: boolean;
  headline: string;
  existing: { label: string; count: number }[];
  /** One sentence per type whose sample names exist already. */
  clashes: string[];
  adds: string[];
  /** Per type, which attributes get values from the source data and which get made-up ones. */
  values: { label: string; fromData: string[]; profile: string[]; madeUp: string[] }[];
  /** Set when APM's own attributes are missing: what to tell the person. */
  apmWarning?: string;
  writes: number;
}

export function review(inv: Inventory, plan: Plan, owners: string | undefined, missing: readonly SeedType[] = []): Review {
  const hasData = inv.objects > 0 || inv.relations > 0;
  const c = plan.counts;
  const adds = [
    c.applications || c.technologies ? `${plural(c.applications, 'application', 'applications')} and ${plural(c.technologies, 'technology', 'technologies')}` : '',
    c.attributeUpdates
      ? `Attribute values on ${n(c.attributeUpdates)} ${c.attributeUpdates === 1 ? 'object' : 'objects'}${owners ? `, with owners ${owners}` : ''}`
      : plan.valuesAsked
        ? 'No attribute values: this environment’s applications and technologies have no attributes APM Seed knows how to fill'
        : '',
    c.capabilities ? `A capability model of ${plural(c.capabilities, 'capability', 'capabilities')} (${n(c.hierarchy)} parent–child links)` : '',
    c.enables ? `${plural(c.enables, 'link', 'links')} from applications and technologies to the capabilities they enable` : '',
    c.dependsOn ? `${plural(c.dependsOn, 'link', 'links')} from applications to the technologies they depend on` : '',
  ].filter(Boolean);

  return {
    hasData,
    headline: hasData ? 'This environment already contains data' : 'This environment is empty',
    existing: [
      ...SEED_TYPES.map((t) => ({ label: cap(TYPE_LABEL[t].many), count: inv.counts[t] })),
      { label: 'Elements of every type', count: inv.objects },
      { label: 'Relations', count: inv.relations },
    ],
    clashes: SEED_TYPES.filter((t) => inv.clashes[t].count > 0).map((t) => {
      const { count, examples } = inv.clashes[t];
      const planned = t === 'BDCore.Application' ? c.applications : t === 'BDCore.SoftwareTechnology' ? c.technologies : c.capabilities;
      const shown = examples.slice(0, 4).map((e) => `“${e}”`).join(', ');
      return `${n(Math.min(count, planned))} of the ${plural(planned, TYPE_LABEL[t].one, TYPE_LABEL[t].many)} ${count === 1 ? 'has a name that exists' : 'have names that exist'} here already (${shown}${count > 4 ? ', …' : ''}).`;
    }),
    adds,
    values: c.attributeUpdates
      ? SEED_TYPES.map((t) => ({ label: cap(TYPE_LABEL[t].many), ...plan.filled[t] })).filter((v) => v.fromData.length + v.profile.length + v.madeUp.length > 0)
      : [],
    apmWarning:
      plan.valuesAsked && missing.length
        ? `${cap(andList(missing.map((t) => TYPE_LABEL[t].many)))} here don’t have APM’s own attributes (lifecycle, rationalization, deployment, dates, version, vendor and so on): APM isn’t enabled for this environment, so its attribute categories were never created. Only the attributes listed below get values. Ask for APM to be enabled first, then add the sample.`
        : undefined,
    writes: plan.writes,
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
