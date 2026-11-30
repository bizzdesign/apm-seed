import { describe, expect, it } from 'vitest';
import { ownerFields, ownerReview, planOwners, sampleNames } from './owners';
import { DATASET } from './plan';
import { type CategoryDef, type ExistingObject } from './types';
import { mulberry32 } from './values';

const defs: CategoryDef[] = [
  {
    id: 'business',
    name: 'Business',
    attrs: [
      { id: 'owner', name: 'Business owner', type: 'string' },
      { id: 'contact', name: 'Technical contact', type: 'text' },
      { id: 'crit', name: 'Criticality', type: 'enum' },
      { id: 'ref', name: 'Owner team', type: 'reference' },
    ],
  },
];
/** A built-in category: its definition is read-only, its values are not. */
const builtIn: CategoryDef = { id: 'core', name: 'Core', attrs: [{ id: 'by', name: 'Responsible', type: 'string' }] };

const app = (id: string, name: string, values: ExistingObject['attributes'][number]['values'] = []): ExistingObject => ({
  id,
  type: 'BDCore.Application',
  name,
  attributes: values.length ? [{ id: 'business', values }] : [],
});

describe('ownerFields', () => {
  it('finds string and text attributes that hold a person, built-in categories included', () => {
    expect(ownerFields([...defs, builtIn]).map((f) => f.attrId)).toEqual(['owner', 'contact', 'by']);
  });
});

describe('planOwners', () => {
  const fields = { 'BDCore.Application': ownerFields(defs) };

  it('replaces the owner fields and sends the other values back unchanged', () => {
    const plan = planOwners({
      objects: [app('a', 'CRM', [{ id: 'owner', type: 'string', value: 'Sarah Chen' }, { id: 'crit', type: 'enum', value: 'high' }])],
      fields,
      people: ['Robin'],
      rng: mulberry32(1),
    });
    expect(plan.updates).toEqual([
      {
        id: 'a',
        attributes: [
          {
            id: 'business',
            values: [
              { id: 'crit', type: 'enum', value: 'high' },
              { id: 'owner', type: 'string', value: 'Robin' },
              { id: 'contact', type: 'text', value: 'Robin' },
            ],
          },
        ],
      },
    ]);
    expect(plan.fields).toBe(2);
    expect(plan.writes).toBe(1);
  });

  it('shares the fields out evenly', () => {
    const objects = Array.from({ length: 30 }, (_, i) => app(`id${i}`, `App ${i}`));
    const plan = planOwners({ objects, fields, people: ['A', 'B', 'C', 'D'], rng: mulberry32(7) });
    const counts = new Map<string, number>();
    for (const u of plan.updates) for (const v of u.attributes[0]!.values) counts.set(String(v.value), (counts.get(String(v.value)) ?? 0) + 1);
    expect([...counts.values()].sort()).toEqual([15, 15, 15, 15]);
  });

  it('counts copies from adding the sample twice, and skips types without owner fields', () => {
    const tech: ExistingObject = { id: 't', type: 'BDCore.SoftwareTechnology', name: 'Java', attributes: [] };
    const plan = planOwners({ objects: [app('1', 'CRM'), app('2', 'CRM'), tech], fields, people: ['A'], rng: mulberry32(1) });
    expect(plan.objects).toEqual({ 'BDCore.Application': 2, 'BDCore.SoftwareTechnology': 0, 'BDCore.Capability': 0 });
    expect(plan.copies).toBe(1);
  });

  it('writes nothing without people', () => {
    expect(planOwners({ objects: [app('1', 'CRM')], fields, people: [], rng: mulberry32(1) }).writes).toBe(0);
  });
});

describe('ownerReview', () => {
  it('says what changes and who becomes owner', () => {
    const plan = planOwners({ objects: [app('1', 'CRM'), app('2', 'ERP')], fields: { 'BDCore.Application': ownerFields(defs) }, people: ['A', 'B'], rng: mulberry32(1) });
    const r = ownerReview(plan);
    expect(r.headline).toBe('Replace the owners on 2 objects');
    expect(r.changes[0]).toBe('2 applications with the sample’s names');
    expect(r.changes[1]).toBe('4 owner fields: “Business owner” and “Technical contact”');
    expect(r.people).toMatch(/^Shared out evenly among the 2 people with an account here: /);
  });
});

describe('sampleNames', () => {
  it('covers the whole sample', () => {
    const names = sampleNames();
    expect(names['BDCore.Application']).toHaveLength(DATASET.apps.length);
    expect(names['BDCore.SoftwareTechnology']).toHaveLength(DATASET.techs.length);
    expect(names['BDCore.Capability']).toHaveLength(67);
  });
});
