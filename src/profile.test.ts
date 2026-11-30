import { describe, expect, it } from 'vitest';
import { demoTarget } from './demo';
import { CAPABILITY_TREE, DATASET, DEFAULT_OPTIONS, buildPlan, flatten } from './plan';
import { aiReadiness, aiRelevance, profileFor, profileValue } from './profile';
import { SEED_TYPES, type SeedType } from './types';
import { mulberry32 } from './values';

describe('the AI scoring guide', () => {
  it('weights % AI relevance 40/30/30 on a 0–100 scale, capped at 50 by any Low or Very Low', () => {
    expect(aiRelevance(5, 5, 5)).toBe(100);
    expect(aiRelevance(1, 1, 1)).toBe(0);
    expect(aiRelevance(4, 4, 4)).toBe(75);
    // 0.4·5 + 0.3·3 + 0.3·4 = 4.1 → (4.1 − 1) / 4 = 77.5% → 78
    expect(aiRelevance(5, 3, 4)).toBe(78);
    expect(aiRelevance(5, 5, 2)).toBe(50);
  });

  it('weights % AI readiness 25/20/20/20/15, with the guide’s overrides', () => {
    const all = (r: 1 | 2 | 3 | 4 | 5) => ({ suitability: r, data: r, transition: r, constraints: r, adoption: r });
    expect(aiReadiness(all(5))).toBe(100);
    expect(aiReadiness(all(1))).toBe(0);
    expect(aiReadiness(all(3))).toBe(50);
    // Very low on solution suitability, data readiness or constraints forces Very low (0–24).
    expect(aiReadiness({ ...all(5), suitability: 1 })).toBe(24);
    expect(aiReadiness({ ...all(5), constraints: 1 })).toBe(24);
    // Very low on transition complexity is only a Low rating: capped at Moderate (65).
    expect(aiReadiness({ ...all(5), transition: 1 })).toBe(65);
    expect(aiReadiness({ ...all(5), adoption: 2 })).toBe(65);
    // Rounded like APM's clampScore: 4/3/3/3/3 → (20 + 12 + 12 + 12 + 9 − 20) × 1.25 = 56.25 → 56.
    expect(aiReadiness({ suitability: 4, data: 3, transition: 3, constraints: 3, adoption: 3 })).toBe(56);
  });
});

describe('profiles', () => {
  const quadrant = (tech: number, biz: number) => (tech >= 5 && biz >= 5 ? 'Invest' : biz >= 5 ? 'Migrate' : tech >= 5 ? 'Tolerate' : 'Eliminate');

  it('put every application’s fits in the quadrant of its TIME recommendation, the source’s where it has one', () => {
    for (const app of DATASET.apps) {
      const p = profileFor(app, 'BDCore.Application');
      expect(quadrant(p.technicalFit, p.businessFit), app.name).toBe(p.time);
      const known = app.facts?.enums?.time?.[0];
      if (known && known !== 'Not rated') expect(p.time, app.name).toBe(known);
    }
  });

  it('compute the two AI scores from their own ratings, and pick a pattern that fits them', () => {
    for (const app of DATASET.apps) {
      const { ai, time } = profileFor(app, 'BDCore.Application');
      expect(ai.relevance).toBe(aiRelevance(ai.task, ai.value, ai.scale));
      expect(ai.readiness).toBe(aiReadiness(ai));
      if (ai.pattern === 'Replace') expect(['Migrate', 'Eliminate']).toContain(time);
      if (ai.relevance < 40) expect(ai.pattern).toBe('Retain');
    }
  });

  it('are the same every time for the same object, and differ between objects', () => {
    const [a, b] = DATASET.apps;
    expect(profileFor(a!, 'BDCore.Application')).toEqual(profileFor(a!, 'BDCore.Application'));
    expect(profileFor(a!, 'BDCore.Application')).not.toEqual(profileFor(b!, 'BDCore.Application'));
  });

  it('spread the portfolio: every pattern and availability occurs, and payroll is high risk', () => {
    const all = DATASET.apps.map((a) => profileFor(a, 'BDCore.Application').ai);
    expect(new Set(all.map((a) => a.pattern))).toEqual(new Set(['Reinforce', 'Replace', 'Rebuild', 'Retain']));
    expect(new Set(all.map((a) => a.availability))).toEqual(new Set(['Embedded', 'Available', 'Planned']));
    expect(profileFor(DATASET.apps.find((a) => /payroll/i.test(a.name))!, 'BDCore.Application').ai.risk).toBe('High risk');
  });
});

describe('profile values', () => {
  it('give Technical Health the colour of Technical Fit', () => {
    const health = { id: 'h', name: 'Technical Health', type: 'enum', enumValues: ['Green', 'Amber', 'Red'].map((name, i) => ({ id: `h${i}`, name })) };
    for (const app of DATASET.apps.slice(0, 50)) {
      const p = profileFor(app, 'BDCore.Application');
      const v = profileValue(health, p)?.value;
      expect(v, app.name).toBe(p.technicalFit >= 6.5 ? 'h0' : p.technicalFit >= 4 ? 'h1' : 'h2');
    }
  });
});

describe('every attribute gets a value', () => {
  it('on every application, technology and capability, references excepted', async () => {
    const t = demoTarget('empty');
    const defs = Object.fromEntries(await Promise.all(SEED_TYPES.map(async (type) => [type, await t.definitions(type)] as const))) as Record<SeedType, Awaited<ReturnType<typeof t.definitions>>>;
    let k = 0;
    const plan = buildPlan({ options: DEFAULT_OPTIONS, defs, people: ['Ada Lovelace'], rng: mulberry32(9), uuid: () => `id-${k++}`, today: new Date(Date.UTC(2026, 10, 30)) });
    expect(plan.updates).toHaveLength(DATASET.apps.length + DATASET.techs.length + flatten(CAPABILITY_TREE).length);
    const typeOf = new Map(plan.objects.map((o) => [o.id, o.type]));
    for (const u of plan.updates) {
      const set = new Set(u.attributes.flatMap((c) => c.values.map((v) => v.id)));
      for (const cat of defs[typeOf.get(u.id)!]) {
        for (const attr of cat.attrs) if (attr.type !== 'reference') expect(set.has(attr.id), `${u.id} ${attr.name}`).toBe(true);
      }
    }
  });
});
