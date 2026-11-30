import { describe, expect, it } from 'vitest';
import { DATASET, DEFAULT_OPTIONS, buildPlan } from './plan';
import { demoTarget } from './demo';
import { APM_CATEGORIES, apmMissing, n, review } from './review';
import { type Inventory } from './types';
import { mulberry32 } from './values';

let i = 0;
const plan = buildPlan({ options: DEFAULT_OPTIONS, defs: {}, people: [], rng: mulberry32(1), uuid: () => `id-${i++}`, today: new Date() });
const none = { count: 0, examples: [] };
const empty: Inventory = {
  counts: { 'BDCore.Application': 0, 'BDCore.SoftwareTechnology': 0, 'BDCore.Capability': 0 },
  objects: 0,
  relations: 0,
  clashes: { 'BDCore.Application': none, 'BDCore.SoftwareTechnology': none, 'BDCore.Capability': none },
};

describe('review', () => {
  it('says an empty environment is empty, and needs no acknowledgement', () => {
    const r = review(empty, plan, 'from sample names');
    expect(r.hasData).toBe(false);
    expect(r.headline).toBe('This environment is empty');
    expect(r.clashes).toEqual([]);
    expect(r.adds[0]).toBe(`${n(DATASET.apps.length)} applications and ${n(DATASET.techs.length)} technologies`);
  });

  it('says when no attribute values can be filled', () => {
    expect(plan.valuesAsked).toBe(true);
    expect(review(empty, plan, undefined).adds[1]).toBe('No attribute values: this environment’s applications and technologies have no attributes APM Seed knows how to fill');
  });

  it('warns when there is data of any kind, even only of other types or only relations', () => {
    expect(review({ ...empty, objects: 3 }, plan, undefined).hasData).toBe(true);
    expect(review({ ...empty, relations: 1 }, plan, undefined).hasData).toBe(true);
    expect(review({ ...empty, objects: 3 }, plan, undefined).headline).toBe('This environment already contains data');
  });

  it('names the sample names that exist already', () => {
    const r = review(
      { ...empty, objects: 50, counts: { ...empty.counts, 'BDCore.Application': 50 }, clashes: { ...empty.clashes, 'BDCore.Application': { count: 2, examples: ['Workday HCM', 'Jira Software'] } } },
      plan,
      undefined,
    );
    expect(r.clashes).toEqual([`2 of the ${n(DATASET.apps.length)} applications have names that exist here already (“Workday HCM”, “Jira Software”).`]);
    expect(r.existing[0]).toEqual({ label: 'Applications', count: 50 });
  });
});

describe('attribute values in the review', () => {
  const planFor = async (mode: 'empty' | 'noapm') => {
    const t = demoTarget(mode);
    const defs = { 'BDCore.Application': await t.definitions('BDCore.Application'), 'BDCore.SoftwareTechnology': await t.definitions('BDCore.SoftwareTechnology'), 'BDCore.Capability': await t.definitions('BDCore.Capability') };
    let k = 0;
    return { defs, plan: buildPlan({ options: DEFAULT_OPTIONS, defs, people: ['Ada Lovelace'], rng: mulberry32(3), uuid: () => `id-${k++}`, today: new Date(Date.UTC(2026, 10, 30)) }) };
  };

  it('with APM, fills its attributes from the source data where it has them', async () => {
    const { defs, plan: p } = await planFor('empty');
    expect(apmMissing(defs)).toEqual([]);
    const r = review(empty, p, undefined, apmMissing(defs));
    expect(r.apmWarning).toBeUndefined();
    const apps = r.values.find((v) => v.label === 'Applications')!;
    for (const a of ['Lifecycle', 'TIME Recommendation', 'Deployment Type', 'Verification Status', 'Version', 'Vendor', 'Go-Live Date', 'Lifecycle End Month']) expect(apps.fromData).toContain(a);
    for (const a of ['Technical Fit', 'Business Fit', 'AI Relevance (%)', 'AI Readiness (%)', 'AI Transformation Pattern']) expect(apps.profile).toContain(a);
    expect(apps.madeUp).toContain('Contract End Date');
    const techs = r.values.find((v) => v.label === 'Technologies')!;
    for (const a of ['Technology Status', 'Technology Category', 'Lifecycle State', 'Start Date', 'End Date', 'Version', 'Vendor']) expect(techs.fromData).toContain(a);
    expect(techs.madeUp).toContain('TCO');
  });

  it('without APM, says so and lists the few attributes there are', async () => {
    const { defs, plan: p } = await planFor('noapm');
    expect(apmMissing(defs)).toEqual(['BDCore.Application', 'BDCore.SoftwareTechnology']);
    const r = review(empty, p, undefined, apmMissing(defs));
    expect(r.apmWarning).toMatch(/^Applications and technologies here don’t have APM’s own attributes/);
    expect(r.values).toEqual([
      { label: 'Applications', fromData: [], profile: ['Business Fit', 'Technical Fit'], madeUp: ['Cost fitness', 'Risk profile'] },
      { label: 'Capabilities', fromData: [], profile: [], madeUp: ['Maturity', 'Stratification'] },
    ]);
  });

  it('recognises APM’s categories by id or by name', () => {
    const named = (id: string, name: string) => [{ id, name, attrs: [] }];
    expect(apmMissing({ 'BDCore.Application': named('other-id', APM_CATEGORIES['BDCore.Application'].name) })).toEqual([]);
    expect(apmMissing({ 'BDCore.Application': named(APM_CATEGORIES['BDCore.Application'].id, 'Renamed') })).toEqual([]);
    expect(apmMissing({ 'BDCore.Application': named('x', 'Core attributes') })).toEqual(['BDCore.Application']);
    expect(apmMissing({})).toEqual([]);
  });
});
