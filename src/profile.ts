import { type AttrDef, type SampleObject, type SeedType, type Value } from './types';
import { type Rng, hashStr, mulberry32 } from './rng';

/**
 * One consistent picture of an object, so its attributes agree with each
 * other the way APM reads them: Technical and Business Fit land in the
 * quadrant of its TIME recommendation, and the AI ratings, the two AI scores
 * computed from them (with APM's own formulas and gates), AI availability,
 * transformation pattern and AI risk tell one story. Built from the source
 * data where it says something, the object's capabilities, and a generator
 * seeded by the object's name, so the same object always gets the same
 * profile. Pure; tested.
 */

export type Rating = 1 | 2 | 3 | 4 | 5;
export type Time = 'Tolerate' | 'Invest' | 'Migrate' | 'Eliminate';
export type Availability = 'Embedded' | 'Available' | 'Planned';
export type Pattern = 'Reinforce' | 'Replace' | 'Rebuild' | 'Retain';
export type AiRisk = 'Unacceptable risk' | 'High risk' | 'Limited risk' | 'Minimal risk';

export interface AiProfile {
  /** % AI relevance inputs (40/30/30%). */
  task: Rating;
  value: Rating;
  scale: Rating;
  /** % AI readiness inputs (25/20/20/20/15%): 5 is little or no barrier. */
  suitability: Rating;
  data: Rating;
  transition: Rating;
  constraints: Rating;
  adoption: Rating;
  /** 0–100, as APM computes and stores them. */
  relevance: number;
  readiness: number;
  availability: Availability;
  pattern: Pattern;
  risk: AiRisk;
}

export interface Profile {
  /** 0–10, one decimal. */
  technicalFit: number;
  businessFit: number;
  time: Time;
  /** 0–10. */
  strategicAlignment: number;
  costEfficiency: number;
  ai: AiProfile;
}

// ── APM's formulas (libs/apm: computeAiRelevance, computeAiReplaceabilityIndex, aiReplaceabilityDisplayScore) ──

/** ((0.4·task + 0.3·value + 0.3·scale) − 1) / 4 × 100, rounded; any Low or Very Low caps it at 50 (Moderate). */
export function aiRelevance(task: Rating, value: Rating, scale: Rating): number {
  const raw = Math.round((4 * task + 3 * value + 3 * scale - 10) * 2.5);
  return Math.min(task, value, scale) <= 2 ? Math.min(raw, 50) : raw;
}

/**
 * The 25/20/20/20/15% weighted average as 0–100. Very low on solution
 * suitability, data readiness or constraints forces Very low (at most 24);
 * any Low or Very low caps it at Moderate (at most 65).
 */
export function aiReadiness(r: Pick<AiProfile, 'suitability' | 'data' | 'transition' | 'constraints' | 'adoption'>): number {
  const score = Math.max(0, Math.min(100, Math.round((5 * r.suitability + 4 * r.data + 4 * r.transition + 4 * r.constraints + 3 * r.adoption - 20) * 1.25)));
  if (r.suitability === 1 || r.data === 1 || r.constraints === 1) return Math.min(score, 24);
  if (Math.min(r.suitability, r.data, r.transition, r.constraints, r.adoption) <= 2) return Math.min(score, 65);
  return score;
}

// ── How AI-shaped each capability's work is: 1 (hardly) to 5 (very) ──

const AI_AFFINITY: Record<string, Rating> = {
  'AI & Forecasting': 5, 'Business Intelligence': 5, 'Document Processing': 5, 'Case & Ticket Management': 5, 'Customer Messaging': 5,
  'Document & Knowledge Management': 4, 'Marketing Automation': 4, 'Customer Relationship Management': 4, 'Customer Experience & Voice': 4,
  'Talent Acquisition': 4, 'Learning & Development': 4, 'Governance, Risk & Compliance': 4, 'Financial Planning & Analysis': 4,
  'IT Service Management': 4, 'Self-Service Portal': 4, 'Process Mining': 4, 'Customer Success': 4, 'Regulatory Reporting': 3,
  'Accounting & Financial Close': 3, 'Tax & Treasury': 3, 'Billing & Revenue Management': 3, 'Procurement & Sourcing': 3,
  'Data Warehouse & Lake': 3, 'Enterprise Resource Planning': 3, 'Workforce Management': 3, 'Communication & Meetings': 3,
  'Travel & Expense': 3, 'Master Data Management': 3, 'Core HR & Payroll': 2, 'Integration Platform': 2, 'Identity & Access Management': 2,
  'Data Transformation & Integration': 2, 'Network Management': 2, 'Cloud Infrastructure': 2,
};

/** Capabilities where AI decides about people or money: high risk under the EU AI Act. */
const HIGH_RISK = /Core HR & Payroll|Talent Acquisition|Performance & Engagement|Compensation & Benefits|Billing & Revenue Management|Identity & Access Management/;
const HIGH_RISK_NAME = /credit|loan|mortgage|rating|recruit|payroll|identi|callsign|hooyu|socure|scor/i;
const CUSTOMER_FACING = /Customer Messaging|Case & Ticket Management|Self-Service Portal|Customer Experience & Voice|Marketing Automation/;

const clamp = (n: number): Rating => Math.max(1, Math.min(5, Math.round(n))) as Rating;
const nudge = (rng: Rng) => (rng() < 0.25 ? -1 : rng() < 0.67 ? 0 : 1);
const fit = (rng: Rng, high: boolean) => Math.round((high ? 5 + rng() * 4.5 : 1 + rng() * 3.8) * 10) / 10;

export function profileFor(item: Pick<SampleObject, 'name' | 'capabilities' | 'facts'>, type: SeedType): Profile {
  const rng = mulberry32(hashStr(`${type}|${item.name}`));
  const facts = item.facts ?? {};
  const enums = facts.enums ?? {};
  const caps = item.capabilities ?? [];
  const has = (meaning: string, value: string) => (enums[meaning] ?? []).includes(value);
  const retiring = has('lifecycle', 'Retiring');
  const planned = has('lifecycle', 'Planned');
  const cloud = has('deployment', 'SaaS') || has('deployment', 'Cloud');
  const onPremise = has('deployment', 'On-Premise');
  const hybrid = has('deployment', 'Hybrid');
  const bespoke = has('sourcing', 'Custom');
  const cots = has('sourcing', 'COTS');
  const architecture = facts.text?.architecture ?? '';

  // TIME: the source's recommendation if it has one, else what lifecycle and strategy suggest.
  const known = (enums.time ?? []).find((t): t is Time => ['Tolerate', 'Invest', 'Migrate', 'Eliminate'].includes(t));
  const time: Time =
    known ??
    (retiring ? (rng() < 0.6 ? 'Eliminate' : 'Migrate') : facts.strategic ? 'Invest' : (['Tolerate', 'Invest', 'Tolerate', 'Migrate'] as const)[Math.floor(rng() * 4)]!);
  const technicalFit = fit(rng, time === 'Invest' || time === 'Tolerate');
  const businessFit = fit(rng, time === 'Invest' || time === 'Migrate');

  // AI relevance: how AI-shaped the work is, and how much it matters.
  const affinity = caps.length ? Math.max(...caps.map((c) => AI_AFFINITY[c] ?? 3)) : 3;
  const task = clamp(affinity + nudge(rng));
  const value = clamp(affinity - 1 + (facts.strategic ? 1 : 0) + (time === 'Invest' ? 1 : time === 'Eliminate' ? -1 : 0) + nudge(rng));
  const scale = clamp(affinity - 1 + (caps.length > 1 ? 1 : 0) + nudge(rng));

  // AI readiness: 5 means little or no barrier.
  const suitability = clamp(3 + (cloud ? 1 : 0) + (cots ? 1 : 0) - (/mainframe|stand-alone/i.test(architecture) ? 1 : 0) - (retiring ? 1 : 0) + nudge(rng));
  const data = clamp(3 + (caps.some((c) => /Intelligence|Warehouse|Analytics|Master Data/.test(c)) ? 1 : 0) - (/mainframe/i.test(architecture) ? 1 : 0) + nudge(rng));
  const transition = clamp(3 + (cots && cloud ? 1 : 0) - (bespoke ? 1 : 0) - (onPremise && !hybrid ? 1 : 0) + (planned ? 1 : 0) + nudge(rng));
  const regulated = caps.some((c) => HIGH_RISK.test(c) || /Regulatory|Governance/.test(c)) || HIGH_RISK_NAME.test(item.name);
  const constraints = clamp(4 - (regulated ? 2 : 0) + nudge(rng));
  const adoption = clamp(3 + (facts.strategic ? 1 : 0) - (retiring ? 1 : 0) + nudge(rng));

  const relevance = aiRelevance(task, value, scale);
  const readiness = aiReadiness({ suitability, data, transition, constraints, adoption });

  // Embedded when the platform ships AI already, Planned when it's only on a roadmap, Available otherwise.
  const availability: Availability = bespoke ? 'Planned' : cloud && cots && suitability >= 4 ? 'Embedded' : suitability <= 2 ? 'Planned' : 'Available';

  // Retain what AI hardly helps or what's on its way out; replace what's being moved on and could be;
  // rebuild in-house systems that would gain a lot; otherwise strengthen what's there.
  const pattern: Pattern =
    relevance < 40 || (time === 'Eliminate' && readiness < 50)
      ? 'Retain'
      : (time === 'Migrate' || time === 'Eliminate') && readiness >= 50
        ? 'Replace'
        : bespoke && relevance >= 60
          ? 'Rebuild'
          : 'Reinforce';

  const risk: AiRisk = caps.some((c) => HIGH_RISK.test(c)) || HIGH_RISK_NAME.test(item.name) ? 'High risk' : caps.some((c) => CUSTOMER_FACING.test(c)) ? 'Limited risk' : 'Minimal risk';

  const strategicAlignment = facts.strategic === true ? 7 + Math.floor(rng() * 4) : facts.strategic === false ? 2 + Math.floor(rng() * 4) : Math.max(0, Math.min(10, Math.round(businessFit + (rng() * 2 - 1))));
  const costEfficiency = Math.max(0, Math.min(10, Math.round(technicalFit + (rng() * 3 - 1.5))));

  return {
    technicalFit,
    businessFit,
    time,
    strategicAlignment,
    costEfficiency,
    ai: { task, value, scale, suitability, data, transition, constraints, adoption, relevance, readiness, availability, pattern, risk },
  };
}

// ── Profile → attributes, by APM's attribute names ──

const RELEVANCE_SCALE = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
const READINESS_SCALE = ['Very low', 'Low', 'Neutral', 'High', 'Very high'];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The enum value with one of these names, or by position on a five-point scale. */
function ratingValue(attr: AttrDef, rating: Rating): Value | undefined {
  const wanted = new Set([RELEVANCE_SCALE[rating - 1]!, READINESS_SCALE[rating - 1]!, ...(rating === 3 ? ['Medium'] : [])].map(norm));
  const hit = attr.enumValues?.find((v) => wanted.has(norm(v.name))) ?? (attr.enumValues?.length === 5 ? attr.enumValues[rating - 1] : undefined);
  return hit ? { type: 'enum', value: hit.id } : undefined;
}

function named(attr: AttrDef, name: string): Value | undefined {
  const hit = attr.enumValues?.find((v) => norm(v.name) === norm(name));
  return hit ? { type: 'enum', value: hit.id } : undefined;
}

const number = (attr: AttrDef, n: number): Value | undefined => {
  const type = attr.type.toLowerCase();
  if (type === 'integer') return { type: 'integer', value: Math.round(n) };
  if (type === 'real') return { type: 'real', value: n };
  return undefined;
};

/** The profile's value for this attribute, if it's one the profile covers. */
export function profileValue(attr: AttrDef, p: Profile): Value | undefined {
  const nm = attr.name.toLowerCase();
  const type = attr.type.toLowerCase();
  if (type === 'enum') {
    if (/task suitab/.test(nm)) return ratingValue(attr, p.ai.task);
    if (/business value/.test(nm)) return ratingValue(attr, p.ai.value);
    if (/opportunity scale/.test(nm)) return ratingValue(attr, p.ai.scale);
    if (/solution suitab/.test(nm)) return ratingValue(attr, p.ai.suitability);
    if (/data readiness/.test(nm)) return ratingValue(attr, p.ai.data);
    if (/transition complexity/.test(nm)) return ratingValue(attr, p.ai.transition);
    if (/security|contractual/.test(nm)) return ratingValue(attr, p.ai.constraints);
    if (/adoption readiness/.test(nm)) return ratingValue(attr, p.ai.adoption);
    if (/ai availability/.test(nm)) return named(attr, p.ai.availability);
    if (/transformation pattern/.test(nm)) return named(attr, p.ai.pattern);
    if (/\bai risk\b/.test(nm)) return named(attr, p.ai.risk);
    if (/\btime\b|rationali[sz]/.test(nm)) return named(attr, p.time);
    // A traffic light on technical fit: green from 6.5, red under 4.
    if (/technical health/.test(nm)) return named(attr, p.technicalFit >= 6.5 ? 'Green' : p.technicalFit >= 4 ? 'Amber' : 'Red');
    return undefined;
  }
  if (/ai relevance/.test(nm)) return number(attr, p.ai.relevance);
  if (/ai readiness/.test(nm)) return number(attr, p.ai.readiness);
  if (/technical fit/.test(nm)) return number(attr, p.technicalFit);
  if (/business fit/.test(nm)) return number(attr, p.businessFit);
  if (/strategic alignment/.test(nm)) return number(attr, p.strategicAlignment);
  if (/cost efficiency/.test(nm)) return number(attr, p.costEfficiency);
  return undefined;
}
