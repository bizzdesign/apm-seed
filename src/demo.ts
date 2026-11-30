import { type AttributeUpdate, type CategoryDef, type ExistingObject, type NewObject, type NewRelation, SEED_TYPES, type SeedType, type Target } from './types';

/**
 * An environment in memory, for `?demo` (one that already holds data) and
 * `?demo=empty`: the whole flow, check, review and seed, without signing in
 * or writing anywhere. Its attribute model is APM's own (or, for `?demo=noapm`,
 * a tenant without APM: only Unify's built-in attributes).
 */

const options = (prefix: string, names: string[]) => names.map((name, i) => ({ id: `${prefix}${i}`, name }));

// APM's own categories, as the backend migration zz-81 creates them when APM is enabled
// (ids, names and value names; attributes APM has since retired are left out).
const APM_APP = '43b90635-02d1-4c34-8748-b58e2f7bcf7c';
const APM_TECH = 'a0ce1709-8c42-4e0f-96c2-ec8dc6a44609';
const APP_OWNER = 'aa37667a-a973-4177-9411-1e7081eb54ea';
const TECH_OWNER = 'e9c2bdfb-9c1e-4a08-b156-ea89472bef6d';
const LIFECYCLE = ['Planned', 'Active', 'Sunset', 'Retiring', 'Decommission Planned'];
const VERIFICATION = ['Unreviewed', 'Verified'];
const READINESS = ['Very low', 'Low', 'Neutral', 'High', 'Very high'];
const RELEVANCE = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
const AI_RISK = ['Unacceptable risk', 'High risk', 'Limited risk', 'Minimal risk'];

/** Unify's built-in category on every application: there whether APM is enabled or not. */
const CORE_APP: CategoryDef = {
  id: '0de733ca-b68e-430c-b2db-f6a79e2d6cfb',
  name: 'Core attributes',
  attrs: [
    { id: 'risk', name: 'Risk profile', type: 'enum', enumValues: options('rp', ['Very low', 'Low', 'Medium', 'High', 'Very high']) },
    { id: 'tfit', name: 'Technical Fit', type: 'real' },
    { id: 'cfit', name: 'Cost fitness', type: 'enum', enumValues: options('cf', ['Low', 'Below average', 'Moderate', 'Above average', 'High']) },
    { id: 'bfit', name: 'Business Fit', type: 'real' },
    { id: 'ownership', name: 'Ownership', type: 'reference' },
  ],
};

/** APM's application category as it stands after migrations zz-81 to zz-95 (renames, retirements and the AI attributes). */
const APP_DEFS: CategoryDef[] = [
  {
    id: APM_APP,
    name: 'APM Application Properties',
    attrs: [
      { id: '7e950662-befa-49f5-846a-c2b54a943493', name: 'Lifecycle', type: 'enum', enumValues: options('lc', LIFECYCLE) },
      { id: 'bec5a7ff-e9da-43bc-8aee-90f3556d4253', name: 'Deployment Type', type: 'enum', enumValues: options('dt', ['Cloud', 'On-Premise', 'Hybrid', 'SaaS', 'PaaS']) },
      { id: '005f425a-2d45-4fd2-9943-0668b8b7c6a2', name: 'Average Annual TCO', type: 'money', currency: 'EUR' },
      { id: 'cc797dad-bf7c-4824-9af2-efdbbe2db47a', name: 'User Count', type: 'integer' },
      { id: APP_OWNER, name: 'Application Owner', type: 'string' },
      { id: 'a4429292-d9c8-4b4a-8fd2-ca17beff4f5d', name: 'Vendor', type: 'string' },
      { id: '9206e1aa-de28-441c-8d72-432cb6cffb63', name: 'Strategic Alignment Score', type: 'integer' },
      { id: 'adf36030-fadc-4d98-94a3-f6cc469e9115', name: 'Cost Efficiency Score', type: 'integer' },
      { id: '33b9d108-03c1-4b51-84c6-865ee75c08c1', name: 'Version', type: 'string' },
      { id: 'cf6748d2-5e44-41e0-b9cd-b139bab54cfa', name: 'Contract End Date', type: 'date' },
      { id: 'b2156949-a50a-46b4-b919-bd8c6240a01c', name: 'License Model', type: 'enum', enumValues: options('lm', ['Subscription', 'Perpetual', 'Term license', 'Usage-based', 'Open source', 'Freeware', 'Freemium', 'Hybrid', 'Custom', 'Unknown']) },
      { id: '4cbf8777-83fb-448e-a53c-ff6c9670bde9', name: 'Go-Live Date', type: 'date' },
      { id: '556d04cd-303c-4ddc-a02d-39d3b9d41e6d', name: 'Lifecycle Start Month', type: 'date' },
      { id: '580db9a6-cd27-42ab-9ced-b813e9f2aad3', name: 'Lifecycle End Month', type: 'date' },
      { id: 'ccd18a44-f96f-45c9-b850-2cae0d10250b', name: 'TIME Recommendation', type: 'enum', enumValues: options('rt', ['Tolerate', 'Invest', 'Migrate', 'Eliminate', 'Not rated']) },
      { id: 'e3cd6848-38d4-42ab-81f5-00316a60c57e', name: 'Verification Status', type: 'enum', enumValues: options('rs', VERIFICATION) },
      { id: 'aff0455e-12b5-4662-9234-d58fdbd81c94', name: 'Location', type: 'string' },
      { id: '65cff2f9-61ae-48e3-94ce-9f524149251f', name: 'Business Owner', type: 'string' },
      { id: 'af7de292-f72f-43e0-85e4-197342ed4b48', name: 'Support Expiration Date', type: 'date' },
      { id: 'd7685433-7be3-4289-aaf9-86570aac3111', name: 'Verification Date', type: 'date' },
      { id: '02eb9aa4-ce40-4f83-961b-da743d093dc2', name: 'Verified By', type: 'string' },
      { id: '26eb9c5b-7161-4456-9533-28735f8d854b', name: 'Vendor End-of-Life Date', type: 'date' },
      { id: '0a071caf-3565-4c6d-8e62-7042e393941d', name: 'AI Solution Suitability', type: 'enum', enumValues: options('ai', READINESS) },
      { id: 'bb379c06-7575-4d8c-87ce-480417514b21', name: 'Data Readiness', type: 'enum', enumValues: options('dr', READINESS) },
      { id: 'f0fce40f-799c-4fb0-bc69-b46d63294c48', name: 'Technology Transition Complexity', type: 'enum', enumValues: options('tt', READINESS) },
      { id: 'ced4d82b-1fdd-430c-af29-d9b6c778051f', name: 'Risk, Security and Contractual Constraints', type: 'enum', enumValues: options('rc', READINESS) },
      { id: '00e17d1f-090b-4307-a9ca-a2a5f0a4e094', name: 'Organisational Adoption Readiness', type: 'enum', enumValues: options('oa', READINESS) },
      { id: 'd0ace8fa-dc18-47a8-8c7c-532db06f33ed', name: 'AI Task Suitability', type: 'enum', enumValues: options('ts', RELEVANCE) },
      { id: '752b39b1-bfb1-4919-8d99-31de251fd9b4', name: 'AI Business Value Potential', type: 'enum', enumValues: options('bv', RELEVANCE) },
      { id: '5060c3bb-1f1d-48a4-9774-ad4e0164c805', name: 'AI Opportunity Scale', type: 'enum', enumValues: options('os', RELEVANCE) },
      { id: '0f8717ae-e5f1-495d-b26c-6699d9eec60c', name: 'AI Relevance (%)', type: 'integer' },
      { id: 'cb1a97c3-9690-42be-ba6f-449c35ebfea6', name: 'AI Readiness (%)', type: 'integer' },
      { id: 'ea021da4-a80d-47e4-a41b-e6ba69f76d72', name: 'AI Risk', type: 'enum', enumValues: options('ar', AI_RISK) },
      { id: 'c8b385af-39c9-401e-bd77-0f9c99d2e9aa', name: 'AI Availability', type: 'enum', enumValues: options('av', ['Embedded', 'Available', 'Planned']) },
      { id: '4a8b2710-b2df-466f-90e5-1c08f5e8347e', name: 'AI Transformation Pattern', type: 'enum', enumValues: options('tp', ['Reinforce', 'Replace', 'Rebuild', 'Retain']) },
    ],
  },
  CORE_APP,
];

const TECH_DEFS: CategoryDef[] = [
  {
    id: APM_TECH,
    name: 'APM Technology Properties',
    attrs: [
      { id: 'eef0c853-f5dd-4c44-9757-166b26520f2f', name: 'Technology Status', type: 'enum', enumValues: options('ts', ['Adopt', 'Trial', 'Assess', 'Hold', 'Sunset']) },
      { id: '311d98b8-a948-4e33-9afd-36349a315a81', name: 'Vendor', type: 'string' },
      { id: 'af760f00-ed13-46d7-9a0e-cf698ceec98c', name: 'Version', type: 'string' },
      { id: '9ba8d52f-bd12-4c76-b7d4-14d977bb8d1e', name: 'Technology Category', type: 'enum', enumValues: options('tc', ['Frontend', 'Backend', 'Database', 'Infrastructure', 'Security', 'Integration', 'Analytics']) },
      { id: TECH_OWNER, name: 'Responsible Person', type: 'string' },
      { id: '9377c80d-dd77-4bca-b348-4f7cb5b8b925', name: 'Start Date', type: 'date' },
      { id: '10b37882-67ce-434d-bbc1-ac4e45eb1041', name: 'End Date', type: 'date' },
      { id: '39280850-2db9-4025-a23b-a5a096d1f7b4', name: 'Support Expiration Date', type: 'date' },
      { id: 'd5bf3df0-231a-43f4-8574-ce5218fbd4ae', name: 'Contract Expiry Date', type: 'date' },
      { id: '3a96efea-d460-4574-b800-0e00d5f30b1d', name: 'Lifecycle State', type: 'enum', enumValues: options('tl', LIFECYCLE) },
      { id: 'a337e708-ede8-4310-bef2-ad66865e72a6', name: 'Verification Status', type: 'enum', enumValues: options('trs', VERIFICATION) },
      { id: '96fa1bf2-cd4b-457b-9a70-e5b5fb947106', name: 'Verification Date', type: 'date' },
      { id: '14188bb7-eb34-4bb1-8836-4167409f6e7e', name: 'Verified By', type: 'string' },
      { id: 'af0e8e78-a6ed-44d9-8d78-5ad6c81391c1', name: 'TCO', type: 'money', currency: 'EUR' },
      { id: '0070655a-b33f-420a-8d3c-a5f8395dfbcc', name: 'AI Risk', type: 'enum', enumValues: options('tar', AI_RISK) },
      { id: '713000d6-fe60-40b2-9189-0dfefd26c6c6', name: 'Vendor End-of-Life Date', type: 'date' },
    ],
  },
];

const CAP_DEFS: CategoryDef[] = [
  {
    id: '8c3ff4c3-2cfe-48a4-9045-ec9530aea9dd',
    name: 'APM Capability Properties',
    attrs: [
      { id: '5e96606a-a760-4d0e-bed7-255e0ff9a3b1', name: 'Owner Organization', type: 'reference' },
      { id: '3af34df7-eacb-493f-bd16-030d4b2de6b8', name: 'Business Owner', type: 'string' },
    ],
  },
  {
    id: 'core-capability',
    name: 'Core attributes',
    attrs: [
      { id: 'maturity', name: 'Maturity', type: 'enum', enumValues: options('mt', ['Very low', 'Low', 'Medium', 'High', 'Very high']) },
      { id: 'stratification', name: 'Stratification', type: 'enum', enumValues: options('st', ['Strategic', 'Core', 'Supporting']) },
    ],
  },
];

/** What a tenant without APM's categories has: only Unify's built-in ones. */
const NO_APM_APP_DEFS: CategoryDef[] = [CORE_APP];
const NO_APM_TECH_DEFS: CategoryDef[] = [];
const NO_APM_CAP_DEFS: CategoryDef[] = [CAP_DEFS[1]!];

const PEOPLE = ['Robin de Groot', 'Femke Visser', 'Sam Jansen', 'Noor El Amrani', 'Alex Smit', 'Jesse Bos', 'Lotte Mulder', 'Yusuf Demir'];

/** Names that are already "there" in the demo with data, to show the clash warning. */
const EXISTING: Record<SeedType, string[]> = {
  'BDCore.Application': ['salesforce.com 4.0', 'Workday', 'Zendesk', 'SAP ERP', 'Hubspot', 'Exchange Online'],
  'BDCore.SoftwareTechnology': ['PostgreSQL', 'Microsoft Windows 10', 'Apache Web Server 2.4'],
  'BDCore.Capability': ['Human Resources', 'Finance & Accounting'],
};

/** Owners the demo's objects have now: the sample names a first run used, before people had accounts. */
const OLD_OWNERS = ['Sarah Chen', 'Marcus Webb', 'Priya Sharma'];

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `data`: an environment that holds data, `empty`: an empty one with APM, `noapm`: an empty one without APM's attributes. */
export type DemoMode = 'data' | 'empty' | 'noapm';

export function demoTarget(mode: DemoMode): Target {
  const empty = mode !== 'data';
  const apm = mode !== 'noapm';
  const start: Record<SeedType, string[]> = empty
    ? { 'BDCore.Application': [], 'BDCore.SoftwareTechnology': [], 'BDCore.Capability': [] }
    : { 'BDCore.Application': [...EXISTING['BDCore.Application'], ...Array.from({ length: 36 }, (_, i) => `Line-of-business app ${i + 1}`)], 'BDCore.SoftwareTechnology': [...EXISTING['BDCore.SoftwareTechnology'], 'Kotlin', 'Elasticsearch'], 'BDCore.Capability': [...EXISTING['BDCore.Capability'], 'Customer Management', 'Product Development'] };
  const items = Object.fromEntries(SEED_TYPES.map((t) => [t, start[t].map((name, i) => ({ id: `demo-${t}-${i}`, name }))])) as Record<SeedType, { id: string; name: string }[]>;
  const otherObjects = empty ? 0 : 118;
  let relations = empty ? 0 : 236;

  return {
    label: mode === 'noapm' ? 'Demo (empty, without APM)' : empty ? 'Demo (empty environment)' : 'Demo (environment with data)',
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
      if (type === 'BDCore.Application') return apm ? APP_DEFS : NO_APM_APP_DEFS;
      if (type === 'BDCore.SoftwareTechnology') return apm ? TECH_DEFS : NO_APM_TECH_DEFS;
      return apm ? CAP_DEFS : NO_APM_CAP_DEFS;
    },

    async people() {
      return PEOPLE;
    },

    async objectsNamed(type, wanted, categoryIds) {
      await pause(300);
      const out: ExistingObject[] = [];
      items[type].forEach(({ id, name }, i) => {
        if (!wanted.includes(name)) return;
        const owner = { id: type === 'BDCore.Application' ? APP_OWNER : TECH_OWNER, type: 'string', value: OLD_OWNERS[i % OLD_OWNERS.length] };
        const other = type === 'BDCore.Application' ? [{ id: '7e950662-befa-49f5-846a-c2b54a943493', type: 'enum', value: `lc${i % 4}` }] : [];
        const category = type === 'BDCore.Application' ? APM_APP : APM_TECH;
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
