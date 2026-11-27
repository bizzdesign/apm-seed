import { describe, expect, it } from 'vitest';
import { CAPABILITY_TREE, DATASET, DEFAULT_OPTIONS, buildPlan, flatten, plannedNames, techNamesFor } from './plan';
import { type CategoryDef, type Options } from './types';
import { mulberry32 } from './values';

const DEFS: CategoryDef[] = [
  { id: 'life', name: 'Lifecycle', readOnly: false, attrs: [{ id: 'status', name: 'Lifecycle status', type: 'enum', enumValues: [{ id: 'a', name: 'Active' }] }] },
  { id: 'biz', name: 'Business', readOnly: false, attrs: [{ id: 'owner', name: 'Business owner', type: 'string' }] },
  { id: 'core', name: 'Core', readOnly: true, attrs: [{ id: 'x', name: 'Vendor', type: 'string' }] },
];

const plan = (options: Partial<Options> = {}) => {
  let i = 0;
  return buildPlan({
    options: { ...DEFAULT_OPTIONS, ...options },
    defs: { 'BDCore.Application': DEFS, 'BDCore.SoftwareTechnology': DEFS },
    people: ['Ada Lovelace'],
    rng: mulberry32(7),
    uuid: () => `id-${i++}`,
    today: new Date(Date.UTC(2026, 10, 27)),
  });
};

describe('buildPlan', () => {
  it('plans the whole sample with everything ticked, under 1,000 writes for one click', () => {
    const p = plan();
    expect(p.counts).toMatchObject({ applications: 110, technologies: 24, capabilities: 67, attributeUpdates: 134, hierarchy: 57 });
    expect(p.counts.enables).toBeGreaterThan(80);
    expect(p.counts.dependsOn).toBeGreaterThan(200);
    expect(p.writes).toBe(p.objects.length + p.updates.length + p.relations.length);
    expect(p.writes).toBeLessThanOrEqual(1000);
  });

  it('only links objects made in the same run, and every relation end is one of them', () => {
    const p = plan();
    const ids = new Set(p.objects.map((o) => o.id));
    for (const r of p.relations) {
      expect(ids.has(r.sourceObjectId)).toBe(true);
      expect(ids.has(r.targetObjectId)).toBe(true);
    }
    const capsOnly = plan({ portfolio: false });
    expect(capsOnly.counts).toMatchObject({ applications: 0, technologies: 0, capabilities: 67, enables: 0, dependsOn: 0, attributeUpdates: 0 });
  });

  it('fills writable categories only, and owners only when asked', () => {
    const withOwners = plan();
    expect(withOwners.updates[0]!.attributes.map((c) => c.id)).toEqual(['life', 'biz']);
    expect(withOwners.updates[0]!.attributes[1]!.values[0]).toEqual({ id: 'owner', type: 'string', value: 'Ada Lovelace' });
    const noOwners = plan({ owners: false });
    expect(noOwners.updates[0]!.attributes.map((c) => c.id)).toEqual(['life']);
    expect(plan({ owners: false, attributes: false }).updates).toEqual([]);
  });

  it('honours the counts, and clamps silly ones', () => {
    expect(plan({ applications: 5, technologies: 0 }).counts).toMatchObject({ applications: 5, technologies: 0, dependsOn: 0 });
    expect(plan({ applications: 999, technologies: -3 }).counts).toMatchObject({ applications: DATASET.apps.length, technologies: 0 });
  });

  it('writes nothing when nothing is ticked', () => {
    expect(plan({ portfolio: false, capabilities: false }).writes).toBe(0);
  });
});

describe('the sample data', () => {
  it('has unique names per type', () => {
    for (const list of [DATASET.apps.map((a) => a.name), DATASET.techs.map((t) => t.name), flatten(CAPABILITY_TREE).map((c) => c.node.name)]) {
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it('gives each application 2 to 5 known technologies, the same every time', () => {
    const techs = new Set(DATASET.techs.map((t) => t.name));
    for (const app of DATASET.apps) {
      const names = techNamesFor(app.name);
      expect(names.length).toBeGreaterThanOrEqual(2);
      for (const n of names) expect(techs.has(n)).toBe(true);
      expect(techNamesFor(app.name)).toEqual(names);
    }
  });

  it('names what each choice would create, for the clash check', () => {
    const names = plannedNames({ ...DEFAULT_OPTIONS, applications: 2, capabilities: false });
    expect(names['BDCore.Application']).toEqual(['SAP S/4HANA ERP', 'Oracle Financials Cloud']);
    expect(names['BDCore.Capability']).toEqual([]);
  });
});
