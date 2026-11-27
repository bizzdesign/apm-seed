import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, buildPlan } from './plan';
import { review } from './review';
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
    expect(r.adds[0]).toBe('110 applications and 24 technologies');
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
    expect(r.clashes).toEqual(['2 of the 110 applications have names that exist here already (“Workday HCM”, “Jira Software”).']);
    expect(r.existing[0]).toEqual({ label: 'Applications', count: 50 });
  });
});
