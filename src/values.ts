import { type AttrDef, type CategoryDef, type CategoryValues, type Value } from './types';

/**
 * Attribute values that look right for what an attribute is called and its
 * type. It reads the environment's own attribute model, so it fills whatever
 * that environment defines and never drifts from it. Pure; tested.
 */

export type Rng = () => number;

/** A small seeded generator (mulberry32): the same seed gives the same portfolio. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + (s.codePointAt(i) ?? 0)) >>> 0;
  return h;
}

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

/** A value for one attribute, or undefined to leave it empty (an unknown text, a reference, an enum without values). */
export function valueFor(attr: AttrDef, rng: Rng, people: readonly string[], today: Date): Value | undefined {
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
      if (/eol|end of life|expir|contract end|sunset|renewal/.test(nm)) return { type: 'date', value: daysFrom(rng, today, -180, 1460) };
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
export function categoryValues(defs: readonly CategoryDef[], fill: Fill, rng: Rng, people: readonly string[], today: Date): CategoryValues[] {
  const out: CategoryValues[] = [];
  for (const cat of defs) {
    const values: CategoryValues['values'] = [];
    for (const attr of cat.attrs) {
      if (!(isPersonAttr(attr.name) ? fill.owners : fill.attributes)) continue;
      const v = valueFor(attr, rng, people, today);
      if (v) values.push({ id: attr.id, ...v });
    }
    if (values.length) out.push({ id: cat.id, values });
  }
  return out;
}
