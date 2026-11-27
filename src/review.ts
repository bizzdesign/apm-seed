import { type Plan } from './plan';
import { type Inventory, SEED_TYPES, TYPE_LABEL } from './types';

/**
 * What the review says before anything is written: what the environment holds
 * already, which sample names exist there, and what this run adds. Pure; tested.
 */

export const n = (x: number) => x.toLocaleString('en-GB');
/** “a”, “a and b”, “a, b and c”. */
export const andList = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

export interface Review {
  /** Anything there at all: then the person must say they know the sample is added alongside. */
  hasData: boolean;
  headline: string;
  existing: { label: string; count: number }[];
  /** One sentence per type whose sample names exist already. */
  clashes: string[];
  adds: string[];
  writes: number;
}

export function review(inv: Inventory, plan: Plan, owners: string | undefined): Review {
  const hasData = inv.objects > 0 || inv.relations > 0;
  const c = plan.counts;
  const adds = [
    c.applications || c.technologies ? `${plural(c.applications, 'application', 'applications')} and ${plural(c.technologies, 'technology', 'technologies')}` : '',
    c.attributeUpdates
      ? `Attribute values on ${n(c.attributeUpdates)} of them${owners ? `, with owners ${owners}` : ''}`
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
    writes: plan.writes,
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
