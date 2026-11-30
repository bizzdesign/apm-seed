import { type Profile, profileValue } from './profile';
import { type AttrDef, type CategoryDef, type CategoryValues, type Facts, type SampleObject, type Value } from './types';

/**
 * Attribute values that look right for what an attribute is called and its
 * type. It reads the environment's own attribute model, so it fills whatever
 * that environment defines and never drifts from it. Pure; tested.
 */

export { type Rng, hashStr, mulberry32 } from './rng';
import { type Rng, hashStr } from './rng';

export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
export const between = (rng: Rng, min: number, max: number) => Math.floor(min + rng() * (max - min + 1));
/** Log-uniform: as many small numbers as big ones, the way user counts and costs are spread. */
const spread = (rng: Rng, min: number, max: number) => Math.exp(Math.log(min) + rng() * (Math.log(max) - Math.log(min)));

// Midday UTC: the SDK writes dates in local time, so midnight would land on the day before west of UTC.
const utcDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));
const inYears = (rng: Rng, from: number, to: number) => utcDate(between(rng, from, to), between(rng, 1, 12), between(rng, 1, 28));
const daysFrom = (rng: Rng, today: Date, min: number, max: number) => {
  const d = utcDate(today.getUTCFullYear(), today.getUTCMonth() + 1, today.getUTCDate());
  d.setUTCDate(d.getUTCDate() + between(rng, min, max));
  return d;
};

export const SAMPLE_PEOPLE = [
  'Sarah Chen', 'Marcus Webb', 'Priya Sharma', 'Tom Hendriks', 'Lisa Janssen', 'David Okafor', 'Emma de Vries', 'James Mitchell',
  'Anouk Bakker', 'Carlos Mendez', 'Nina Kowalski', 'Ahmed Hassan', 'Sofia Rossi', 'Daniel Park', 'Hannah Müller', 'Oliver Brennan',
];
const VENDORS = ['SAP', 'Salesforce', 'Microsoft', 'Oracle', 'Workday', 'ServiceNow', 'Atlassian', 'IBM', 'Adobe', 'In-house', 'Open Source'];
const DOMAINS = ['Finance', 'HR', 'Sales', 'Marketing', 'Operations', 'IT', 'Supply Chain', 'Analytics', 'Legal'];
const REGIONS = ['EU-West', 'EU-Central', 'US-East', 'US-West', 'UK-South', 'APAC', 'Global'];
const LICENSES = ['Per-seat', 'Enterprise', 'Subscription', 'Perpetual', 'Usage-based', 'Open Source'];

/** Attributes that hold a person: filled only when owners are asked for. */
export const isPersonAttr = (name: string) => /owner|responsible|verified by|contact|steward|person/i.test(name);

/** Which enum meaning an attribute's name points to, so e.g. a “Technology status” prefers Adopt/Hold over lifecycle values. */
const ENUM_MEANING: [string, RegExp][] = [
  ['lifecycle', /life ?cycle|phase/],
  ['time', /\btime\b|rationali[sz]|disposition|recommend/],
  ['deployment', /deploy|hosting/],
  ['verification', /verif|review|confidence/],
  ['sourcing', /sourc|development|build/],
  ['category', /categor|layer|\btype\b/],
  ['status', /status|radar|standard/],
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

/**
 * The value the source data gives this attribute, if any. An enum takes a
 * value only for a meaning its name points to (“Lifecycle State” → lifecycle,
 * “Technology Status” → status), matched by value name; matching on values
 * alone would put a lifecycle's “Planned” into AI Availability. Dates, text
 * and yes/no match on the attribute's name too.
 */
export function valueFromFacts(attr: AttrDef, facts: Facts | undefined): Value | undefined {
  if (!facts) return undefined;
  const nm = attr.name.toLowerCase();
  switch (attr.type.toLowerCase()) {
    case 'enum': {
      if (!attr.enumValues?.length || !facts.enums) return undefined;
      const byName = new Map(attr.enumValues.map((v) => [norm(v.name), v.id]));
      const meanings = ENUM_MEANING.filter(([, re]) => re.test(nm)).map(([m]) => m);
      for (const m of meanings) {
        for (const want of facts.enums[m] ?? []) {
          const id = byName.get(norm(want));
          if (id) return { type: 'enum', value: id };
        }
      }
      return undefined;
    }
    case 'date':
      // The source's dates are its lifecycle: not contract, support, certification or verification dates.
      if (/contract|support|expir|certif|verif|renewal|vendor/.test(nm)) return undefined;
      if (facts.start && /go.?live|start|install|introduc|in service|launch|acquir/.test(nm)) return { type: 'date', value: asDate(facts.start) };
      if (facts.end && /\beol\b|end of life|end date|lifecycle end|retire|sunset|decommission|phase.?out/.test(nm)) return { type: 'date', value: asDate(facts.end) };
      return undefined;
    case 'string':
    case 'text': {
      const type = attr.type.toLowerCase() as 'string' | 'text';
      const found =
        (/version/.test(nm) && facts.version) ||
        (/vendor|publisher|manufacturer|supplier/.test(nm) && facts.vendor) ||
        (/short ?name|abbrev|alias|acronym/.test(nm) && facts.shortName) ||
        (/auth/.test(nm) && facts.text?.authentication) ||
        (/development|sourcing|build/.test(nm) && facts.text?.development) ||
        (/architecture/.test(nm) && facts.text?.architecture) ||
        (/cloud/.test(nm) && facts.text?.cloud) ||
        undefined;
      return found ? { type, value: found } : undefined;
    }
    case 'boolean':
      return /strateg/.test(nm) && facts.strategic !== undefined ? { type: 'boolean', value: facts.strategic } : undefined;
    default:
      return undefined;
  }
}

/**
 * A value for one attribute: the source data's when it has one, else made up;
 * undefined to leave it empty (an unknown text, a reference, an enum without values).
 */
export function valueFor(attr: AttrDef, rng: Rng, people: readonly string[], today: Date, facts?: Facts): Value | undefined {
  if (!isPersonAttr(attr.name)) {
    const known = valueFromFacts(attr, facts);
    if (known) return known;
  }
  const nm = attr.name.toLowerCase();
  switch (attr.type.toLowerCase()) {
    case 'enum':
      return attr.enumValues?.length ? { type: 'enum', value: pick(rng, attr.enumValues).id } : undefined;
    case 'string':
    case 'text': {
      const type = attr.type.toLowerCase() as 'string' | 'text';
      const text = (value: string): Value => ({ type, value });
      if (isPersonAttr(nm)) return people.length ? text(pick(rng, people)) : undefined;
      if (/vendor|publisher|manufacturer/.test(nm)) return text(pick(rng, VENDORS));
      if (/version/.test(nm)) return text(`${between(rng, 1, 14)}.${between(rng, 0, 9)}.${between(rng, 0, 20)}`);
      if (/domain|business area/.test(nm)) return text(pick(rng, DOMAINS));
      if (/location|region/.test(nm)) return text(pick(rng, REGIONS));
      if (/licen[cs]e/.test(nm)) return text(pick(rng, LICENSES));
      return undefined;
    }
    case 'integer':
      if (/%|percent|relevance|readiness|score|fit|align|efficien|maturit/.test(nm)) return { type: 'integer', value: between(rng, 10, 95) };
      if (/count|users|seats/.test(nm)) return { type: 'integer', value: Math.round(spread(rng, 5, 25000)) };
      return { type: 'integer', value: between(rng, 1, 10) };
    case 'money':
      return { type: 'money', value: Math.round(spread(rng, 5000, 2000000) / 1000) * 1000, ...(attr.currency ? { currency: attr.currency } : {}) };
    case 'real':
      return { type: 'real', value: between(rng, 2, 10) };
    case 'boolean':
      return { type: 'boolean', value: rng() < 0.5 };
    case 'date':
      // Renewals and end-of-life spread from half a year ago to four years out, so some are overdue and some are due soon.
      if (/eol|end.?of.?life|expir|contract end|sunset|renewal/.test(nm)) return { type: 'date', value: daysFrom(rng, today, -180, 1460) };
      if (/go.?live|start|install|acquir|created/.test(nm)) return { type: 'date', value: inYears(rng, 2012, today.getUTCFullYear() - 1) };
      return { type: 'date', value: inYears(rng, today.getUTCFullYear() - 2, today.getUTCFullYear() + 3) };
    default:
      return undefined;
  }
}

export interface Fill {
  attributes: boolean;
  owners: boolean;
}

/**
 * Values for every category of one object; categories that end up empty are left out.
 * Built-in categories count too: their definitions are read-only, their values are not.
 */
/** Where a value came from: the source data, the object's profile (fits, TIME, AI scores), or made up. */
export type Source = 'data' | 'profile' | 'madeUp';

/**
 * A text attribute nothing else knows: still a value that reads as one, from
 * what its name suggests (a code, a link, an address, a note) or, failing
 * that, naming what it describes.
 */
export function fallbackText(attr: AttrDef, objectName: string): string {
  const nm = attr.name.toLowerCase();
  const slug = objectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (/\b(code|id|key|number|reference|ref)\b/.test(nm)) return `${slug.slice(0, 3).toUpperCase()}-${String(hashStr(objectName) % 9000 + 1000)}`;
  if (/url|link|website|site/.test(nm)) return `https://intranet.example.com/portfolio/${slug}`;
  if (/e-?mail/.test(nm)) return `${slug}@example.com`;
  if (/note|comment|remark|description|summary/.test(nm)) return `Sample ${attr.name.toLowerCase()} for ${objectName}.`;
  return `${objectName} ${attr.name.toLowerCase()}`;
}

export interface ObjectContext {
  /** The object the values are for: its name and what the source data says about it. */
  item?: Pick<SampleObject, 'name' | 'facts'>;
  /** Its profile (src/profile.ts): fits, TIME and AI scores that agree with each other. */
  profile?: Profile;
  /** Told about every value and where it came from. */
  seen?: (attr: AttrDef, source: Source) => void;
}

/**
 * Values for every attribute of one object that can hold one: the source
 * data's where it has a value, the profile's for fits, TIME and AI, else made
 * up. Only references stay empty (they'd need objects to point at).
 */
export function categoryValues(defs: readonly CategoryDef[], fill: Fill, rng: Rng, people: readonly string[], today: Date, context: ObjectContext = {}): CategoryValues[] {
  const out: CategoryValues[] = [];
  const { item, profile, seen } = context;
  for (const cat of defs) {
    const values: CategoryValues['values'] = [];
    for (const attr of cat.attrs) {
      if (!(isPersonAttr(attr.name) ? fill.owners : fill.attributes)) continue;
      let source: Source = 'madeUp';
      let v: Value | undefined;
      if (!isPersonAttr(attr.name)) {
        v = valueFromFacts(attr, item?.facts);
        if (v) source = 'data';
        else if (profile && (v = profileValue(attr, profile))) source = 'profile';
      }
      v ??= valueFor(attr, rng, people, today);
      const type = attr.type.toLowerCase();
      if (!v && (type === 'string' || type === 'text') && item && !isPersonAttr(attr.name)) v = { type, value: fallbackText(attr, item.name) };
      if (!v) continue;
      values.push({ id: attr.id, ...v });
      seen?.(attr, source);
    }
    if (values.length) out.push({ id: cat.id, values });
  }
  return out;
}
