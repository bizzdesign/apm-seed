import { type AttributeUpdate, type CategoryDef, type ExistingObject, type NewObject, type NewRelation, SEED_TYPES, type SeedType, type Target } from './types';

/**
 * An environment in memory, for `?demo` (one that already holds data) and
 * `?demo=empty`: the whole flow, check, review and seed, without signing in
 * or writing anywhere. Its attribute model is a typical APM one.
 */

const APP_DEFS: CategoryDef[] = [
  {
    id: 'apm-lifecycle',
    name: 'Lifecycle',
    attrs: [
      { id: 'lifecycle', name: 'Lifecycle status', type: 'enum', enumValues: ['Plan', 'Phase in', 'Active', 'Phase out', 'End of life'].map((name, i) => ({ id: `lc${i}`, name })) },
      { id: 'golive', name: 'Go-live date', type: 'date' },
      { id: 'eol', name: 'End of life date', type: 'date' },
    ],
  },
  {
    id: 'apm-business',
    name: 'Business',
    attrs: [
      { id: 'criticality', name: 'Business criticality', type: 'enum', enumValues: ['Low', 'Medium', 'High', 'Mission critical'].map((name, i) => ({ id: `bc${i}`, name })) },
      { id: 'owner', name: 'Business owner', type: 'string' },
      { id: 'users', name: 'Number of users', type: 'integer' },
      { id: 'fit', name: 'Functional fit', type: 'integer' },
    ],
  },
  {
    id: 'apm-cost',
    name: 'Cost',
    attrs: [
      { id: 'cost', name: 'Annual cost', type: 'money', currency: 'EUR' },
      { id: 'vendor', name: 'Vendor', type: 'string' },
      { id: 'renewal', name: 'Contract renewal date', type: 'date' },
    ],
  },
  { id: 'core', name: 'Core', attrs: [{ id: 'core-id', name: 'Identifier', type: 'string' }] },
];

const TECH_DEFS: CategoryDef[] = [
  {
    id: 'tech-lifecycle',
    name: 'Technology lifecycle',
    attrs: [
      { id: 'tlc', name: 'Standard', type: 'enum', enumValues: ['Assess', 'Trial', 'Adopt', 'Hold'].map((name, i) => ({ id: `t${i}`, name })) },
      { id: 'version', name: 'Version in use', type: 'string' },
      { id: 'tvendor', name: 'Vendor', type: 'string' },
      { id: 'teol', name: 'End of support', type: 'date' },
      { id: 'tech-owner', name: 'Technology owner', type: 'string' },
    ],
  },
];

const PEOPLE = ['Robin de Groot', 'Femke Visser', 'Sam Jansen', 'Noor El Amrani', 'Alex Smit', 'Jesse Bos', 'Lotte Mulder', 'Yusuf Demir'];

/** Names that are already "there" in the demo with data, to show the clash warning. */
const EXISTING: Record<SeedType, string[]> = {
  'BDCore.Application': ['Salesforce CRM', 'Workday HCM', 'ServiceNow ITSM', 'Microsoft 365', 'Jira Software', 'SAP S/4HANA ERP'],
  'BDCore.SoftwareTechnology': ['Java', 'PostgreSQL', 'Docker'],
  'BDCore.Capability': ['Human Resources', 'Finance & Accounting'],
};

/** Owners the demo's objects have now: the sample names a first run used, before people had accounts. */
const OLD_OWNERS = ['Sarah Chen', 'Marcus Webb', 'Priya Sharma'];

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function demoTarget(empty: boolean): Target {
  const start: Record<SeedType, string[]> = empty
    ? { 'BDCore.Application': [], 'BDCore.SoftwareTechnology': [], 'BDCore.Capability': [] }
    : { 'BDCore.Application': [...EXISTING['BDCore.Application'], ...Array.from({ length: 36 }, (_, i) => `Line-of-business app ${i + 1}`)], 'BDCore.SoftwareTechnology': [...EXISTING['BDCore.SoftwareTechnology'], 'Kotlin', 'Elasticsearch'], 'BDCore.Capability': [...EXISTING['BDCore.Capability'], 'Customer Management', 'Product Development'] };
  const items = Object.fromEntries(SEED_TYPES.map((t) => [t, start[t].map((name, i) => ({ id: `demo-${t}-${i}`, name }))])) as Record<SeedType, { id: string; name: string }[]>;
  const otherObjects = empty ? 0 : 118;
  let relations = empty ? 0 : 236;

  return {
    label: empty ? 'Demo (empty environment)' : 'Demo (environment with data)',
    demo: true,

    async inventory(wanted) {
      await pause(500);
      const counts = Object.fromEntries(SEED_TYPES.map((t) => [t, items[t].length])) as Record<SeedType, number>;
      const clashes = Object.fromEntries(
        SEED_TYPES.map((t) => {
          const hits = items[t].map((o) => o.name).filter((n) => wanted[t].includes(n));
          return [t, { count: hits.length, examples: hits.slice(0, 8) }];
        }),
      ) as Record<SeedType, { count: number; examples: string[] }>;
      return { counts, objects: SEED_TYPES.reduce((s, t) => s + counts[t], otherObjects), relations, clashes };
    },

    async definitions(type) {
      return type === 'BDCore.Application' ? APP_DEFS : type === 'BDCore.SoftwareTechnology' ? TECH_DEFS : [];
    },

    async people() {
      return PEOPLE;
    },

    async objectsNamed(type, wanted, categoryIds) {
      await pause(300);
      const out: ExistingObject[] = [];
      items[type].forEach(({ id, name }, i) => {
        if (!wanted.includes(name)) return;
        const owner = { id: type === 'BDCore.Application' ? 'owner' : 'tech-owner', type: 'string', value: OLD_OWNERS[i % OLD_OWNERS.length] };
        const other = type === 'BDCore.Application' ? [{ id: 'criticality', type: 'enum', value: `bc${i % 4}` }] : [];
        const category = type === 'BDCore.Application' ? 'apm-business' : 'tech-lifecycle';
        out.push({ id, type, name, attributes: categoryIds.includes(category) ? [{ id: category, values: [owner, ...other] }] : [] });
      });
      return out;
    },

    async createObjects(objects: NewObject[]) {
      await pause(60);
      for (const o of objects) items[o.type].push({ id: o.id, name: o.name });
    },

    async updateObjects(_updates: AttributeUpdate[]) {
      await pause(40);
    },

    async createRelations(list: NewRelation[]) {
      await pause(40);
      relations += list.length;
    },

    async deleteObjects(ids: string[]) {
      await pause(80);
      const gone = new Set(ids);
      for (const t of SEED_TYPES) items[t] = items[t].filter((o) => !gone.has(o.id));
      // Their relations go with them; the demo only keeps a count, so it takes about three per object.
      relations = Math.max(0, relations - ids.length * 3);
    },
  };
}
