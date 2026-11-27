import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, buildPlan } from './plan';
import { DELETES_PER_CALL, OBJECTS_PER_CALL, RELATIONS_PER_CALL, SeedError, runPlan } from './run';
import { type Progress, type Target } from './types';
import { mulberry32 } from './values';

let i = 0;
const plan = buildPlan({
  options: DEFAULT_OPTIONS,
  defs: { 'BDCore.Application': [{ id: 'c', name: 'C', attrs: [{ id: 'v', name: 'Vendor', type: 'string' }] }] },
  people: [],
  rng: mulberry32(3),
  uuid: () => `id-${i++}`,
  today: new Date(),
});

function fake(failOn?: string) {
  const calls: { op: string; size: number }[] = [];
  const write = (op: string) => async (items: unknown[]) => {
    if (op === failOn) throw new Error('Forbidden');
    calls.push({ op, size: items.length });
  };
  const target: Target = {
    label: 'fake',
    inventory: async () => {
      throw new Error('not used');
    },
    definitions: async () => [],
    people: async () => [],
    objectsNamed: async () => [],
    createObjects: write('objects'),
    updateObjects: write('updates'),
    createRelations: write('relations'),
    deleteObjects: write('deletes'),
  };
  return { target, calls };
}

describe('runPlan', () => {
  it('writes objects, then attributes, then relations, in small calls', async () => {
    const { target, calls } = fake();
    const seen: Progress[] = [];
    await runPlan(target, plan, (p) => seen.push(p));
    const order = calls.map((c) => c.op).filter((op, k, a) => a[k - 1] !== op);
    expect(order).toEqual(['objects', 'updates', 'relations']);
    expect(Math.max(...calls.filter((c) => c.op !== 'relations').map((c) => c.size))).toBeLessThanOrEqual(OBJECTS_PER_CALL);
    expect(Math.max(...calls.filter((c) => c.op === 'relations').map((c) => c.size))).toBeLessThanOrEqual(RELATIONS_PER_CALL);
    expect(calls.reduce((s, c) => s + c.size, 0)).toBe(plan.writes);
    expect(seen.at(-1)).toEqual({ done: plan.writes, total: plan.writes, step: 'Done' });
  });

  it('deletes an earlier sample first, and adds nothing until that has finished', async () => {
    const { target, calls } = fake();
    const deletes = Array.from({ length: 250 }, (_, k) => `old-${k}`);
    const seen: Progress[] = [];
    await runPlan(target, { ...plan, deletes }, (p) => seen.push(p));
    const order = calls.map((c) => c.op).filter((op, k, a) => a[k - 1] !== op);
    expect(order).toEqual(['deletes', 'objects', 'updates', 'relations']);
    expect(calls.filter((c) => c.op === 'deletes').map((c) => c.size)).toEqual([DELETES_PER_CALL, DELETES_PER_CALL, 50]);
    expect(seen.at(-1)).toEqual({ done: 250 + plan.writes, total: 250 + plan.writes, step: 'Done' });
  });

  it('adds nothing when deleting fails', async () => {
    const { target, calls } = fake('deletes');
    const error = await runPlan(target, { ...plan, deletes: ['old-1'] }, () => {}).catch((e: unknown) => e);
    expect((error as SeedError).written).toBe(0);
    expect(calls).toEqual([]);
  });

  it('stops at the first failure and says how much was written', async () => {
    const { target } = fake('updates');
    const error = await runPlan(target, plan, () => {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SeedError);
    expect((error as SeedError).written).toBe(plan.objects.length);
  });
});
