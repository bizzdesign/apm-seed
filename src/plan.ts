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
  type SeedType,
} from './types';
import { type Rng, categoryValues, hashStr, mulberry32 } from './values';

/**
 * Everything one run writes, worked out before the first write: objects with
 * their ids, the attribute values to set on them, and the relations between
 * them. Because ids are made here, relations need no lookups afterwards and
 * the review shows exact numbers. Pure; tested.
 */

export const DATASET = dataset as Dataset;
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
  /** Every write the run makes: objects, attribute updates and relations. */
  writes: number;
  /** Objects to delete before any of that: an earlier sample, when the person chose to (src/clear.ts). */
  deletes?: string[];
}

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

// ── Application → technology links: keyword rules plus a weighted baseline, 2–5 per application, the same every run ──

const RULES: [RegExp, string[]][] = [
  [/sap|s\/4hana|fieldglass|ariba|fiori/i, ['ABAP', 'Oracle Database', 'Java']],
  [/oracle/i, ['Oracle Database', 'Java']],
  [/microsoft|azure|sharepoint|365|dynamics|power bi/i, ['.NET / C#', 'Microsoft SQL Server', 'Microsoft Entra ID']],
  [/tableau|looker|cognos|power bi|snowflake|databricks|\bdbt\b|celonis|signavio|fivetran|analytics|forecasting|amplitude|pendo/i, ['Databricks', 'Power BI', 'Python']],
  [/kafka|mulesoft|integration|workato|api|twilio/i, ['Apache Kafka', 'MuleSoft Anypoint', 'Azure API Management']],
  [/okta|crowdstrike|splunk|qualys|zscaler|proofpoint|vault|identity|security|entra/i, ['Microsoft Entra ID', 'HashiCorp Vault']],
  [/github|jira|sonarqube|postman|launchdarkly|sentry|datadog|dynatrace|pagerduty/i, ['Docker', 'GraphQL', 'OpenTelemetry']],
  [/aws|terraform|cloudflare|kubernetes|meraki|solarwinds|nexthink/i, ['Terraform', 'Azure Kubernetes Service', 'Docker']],
  [/legacy|in-house|portal|billing|websphere/i, ['Java', 'IBM WebSphere', 'Oracle Database']],
  [/next-gen|customer portal|shopify|contentful|commerce/i, ['React', 'GraphQL', 'Redis']],
];

const BASELINE: [string, number][] = [
  ['Docker', 10], ['PostgreSQL', 9], ['Microsoft Entra ID', 8], ['Python', 7], ['React', 6], ['Angular', 6], ['Terraform', 5],
  ['OpenTelemetry', 5], ['Redis', 4], ['Azure Kubernetes Service', 4], ['Java', 4], ['.NET / C#', 3], ['GraphQL', 3], ['Vue.js', 2],
];

function baseline(rng: Rng): string {
  const total = BASELINE.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [name, w] of BASELINE) if ((r -= w) <= 0) return name;
  return BASELINE[BASELINE.length - 1]![0];
}

/** The technologies an application depends on, by name. Seeded by the name, so a run never reshuffles them. */
export function techNamesFor(appName: string): string[] {
  const rng = mulberry32(hashStr(appName));
  const chosen = new Set<string>();
  for (const [re, names] of RULES) if (re.test(appName)) names.forEach((n) => chosen.add(n));
  const target = 2 + Math.floor(rng() * 4);
  for (let guard = 0; chosen.size < target && guard < 50; guard++) chosen.add(baseline(rng));
  return [...chosen];
}

// ── The plan ──

export function buildPlan({ options: o, defs, people, rng, uuid, today }: PlanInput): Plan {
  const objects: NewObject[] = [];
  const updates: AttributeUpdate[] = [];
  const relations: NewRelation[] = [];
  const fill = { attributes: o.attributes, owners: o.owners };
  const appIds = new Map<string, string>();
  const techIds = new Map<string, string>();

  const add = (type: SeedType, name: string, description: string, withAttributes: boolean) => {
    const id = uuid();
    objects.push({ id, type, name, description });
    if (withAttributes) {
      const attributes = categoryValues(defs[type] ?? [], fill, rng, people, today);
      if (attributes.length) updates.push({ id, attributes });
    }
    return id;
  };
  const relate = (roleName: NewRelation['roleName'], sourceObjectId: string, targetObjectId: string) =>
    relations.push({ id: uuid(), roleName, sourceObjectId, targetObjectId });

  if (o.portfolio) {
    const withAttributes = o.attributes || o.owners;
    for (const a of DATASET.apps.slice(0, clamp(o.applications, DATASET.apps.length))) appIds.set(a.name, add('BDCore.Application', a.name, a.description, withAttributes));
    for (const t of DATASET.techs.slice(0, clamp(o.technologies, DATASET.techs.length))) techIds.set(t.name, add('BDCore.SoftwareTechnology', t.name, t.description, withAttributes));
  }

  let hierarchy = 0;
  let enables = 0;
  if (o.capabilities) {
    const capIds = new Map<CapNode, string>();
    const flat = flatten(CAPABILITY_TREE);
    for (const { node } of flat) capIds.set(node, add('BDCore.Capability', node.name, node.description, false));
    for (const { node, parent } of flat) {
      if (!parent) continue;
      relate('isParentOf', capIds.get(parent)!, capIds.get(node)!);
      hierarchy++;
    }
    // Links only reach applications and technologies made in this run.
    for (const { node } of flat) {
      const capId = capIds.get(node)!;
      for (const [pattern, ids] of [[node.appMatch, appIds], [node.techMatch, techIds]] as const) {
        if (!pattern) continue;
        const re = new RegExp(pattern, 'i');
        for (const [name, id] of ids) {
          if (!re.test(name)) continue;
          relate('enables', id, capId);
          enables++;
        }
      }
    }
  }

  let dependsOn = 0;
  if (o.appTech) {
    for (const [appName, appId] of appIds) {
      for (const techName of techNamesFor(appName)) {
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
    valuesAsked: o.portfolio && (o.attributes || o.owners) && count('BDCore.Application') + count('BDCore.SoftwareTechnology') > 0,
    writes: objects.length + updates.length + relations.length,
  };
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number.isFinite(n) ? n : 0)));
