import { describe, expect, it } from 'vitest';
import { CAPABILITY_TREE, DATASET, DEFAULT_OPTIONS, MAX_WRITES, buildPlan, flatten, plannedNames } from './plan';
import { type CategoryDef, type Options } from './types';
import { mulberry32 } from './values';

const DEFS: CategoryDef[] = [
  { id: 'life', name: 'Lifecycle', attrs: [{ id: 'status', name: 'Lifecycle status', type: 'enum', enumValues: [{ id: 'a', name: 'Active' }] }] },
  { id: 'biz', name: 'Business', attrs: [{ id: 'owner', name: 'Business owner', type: 'string' }] },
  { id: 'core', name: 'Core', attrs: [{ id: 'x', name: 'Vendor', type: 'string' }] },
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
  it('plans the whole sample with everything ticked, within one run’s writes', () => {
    const p = plan();
    expect(p.counts).toMatchObject({
      applications: DATASET.apps.length,
      technologies: DATASET.techs.length,
      capabilities: 67,
      attributeUpdates: DATASET.apps.length + DATASET.techs.length,
      hierarchy: 57,
    });
    // Every link in the data is made: application → technology, and application or technology → capability.
    expect(p.counts.dependsOn).toBe(DATASET.apps.reduce((s, a) => s + (a.techs?.length ?? 0), 0));
    expect(p.counts.enables).toBe([...DATASET.apps, ...DATASET.techs].reduce((s, x) => s + (x.capabilities?.length ?? 0), 0));
    expect(p.writes).toBe(p.objects.length + p.updates.length + p.relations.length);
    expect(p.writes).toBeLessThanOrEqual(MAX_WRITES);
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

  it('fills every category, built-in ones included, and owners only when asked', () => {
    const withOwners = plan();
    expect(withOwners.updates[0]!.attributes.map((c) => c.id)).toEqual(['life', 'biz', 'core']);
    expect(withOwners.updates[0]!.attributes[1]!.values[0]).toEqual({ id: 'owner', type: 'string', value: 'Ada Lovelace' });
    const noOwners = plan({ owners: false });
    expect(noOwners.updates[0]!.attributes.map((c) => c.id)).toEqual(['life', 'core']);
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
  it('has unique names per type, ignoring case as Unify does', () => {
    for (const list of [DATASET.apps.map((a) => a.name), DATASET.techs.map((t) => t.name), flatten(CAPABILITY_TREE).map((c) => c.node.name)]) {
      expect(new Set(list.map((n) => n.toLowerCase())).size).toBe(list.length);
    }
  });

  it('only links to technologies and capabilities that are in the sample', () => {
    const techs = new Set(DATASET.techs.map((t) => t.name));
    const caps = new Set(flatten(CAPABILITY_TREE).filter(({ node }) => !node.children?.length).map(({ node }) => node.name));
    for (const app of DATASET.apps) for (const t of app.techs ?? []) expect(techs.has(t), `${app.name} → ${t}`).toBe(true);
    for (const x of [...DATASET.apps, ...DATASET.techs]) {
      expect(x.capabilities?.length, x.name).toBeGreaterThan(0);
      for (const c of x.capabilities ?? []) expect(caps.has(c), `${x.name} → ${c}`).toBe(true);
    }
  });

  it('keeps descriptions within what Unify accepts', () => {
    for (const x of [...DATASET.apps, ...DATASET.techs]) {
      expect(x.description.length, x.name).toBeGreaterThan(0);
      expect(x.description.length, x.name).toBeLessThanOrEqual(1000);
    }
  });

  it('names what each choice would create, for the clash check', () => {
    const names = plannedNames({ ...DEFAULT_OPTIONS, applications: 2, capabilities: false });
    expect(names['BDCore.Application']).toEqual(DATASET.apps.slice(0, 2).map((a) => a.name));
    expect(names['BDCore.Capability']).toEqual([]);
  });
});
