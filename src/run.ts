import { type Plan } from './plan';
import { type Progress, type Target } from './types';

/**
 * Writes a plan in small calls: an earlier sample's objects are deleted first
 * when asked, and only once that has finished come the new objects, then their
 * attribute values, then the relations between them, so every relation's ends
 * exist when it's made. Stops at the first failure and says how far it got;
 * what was written stays. Tested with a fake target.
 */

export const OBJECTS_PER_CALL = 20;
export const RELATIONS_PER_CALL = 50;
export const DELETES_PER_CALL = 100;

export class SeedError extends Error {
  constructor(
    message: string,
    readonly written: number,
  ) {
    super(message);
  }
}

export async function runPlan(target: Target, plan: Plan, onProgress: (p: Progress) => void): Promise<void> {
  const deletes = plan.deletes ?? [];
  const total = deletes.length + plan.writes;
  let done = 0;
  const steps: [string, unknown[], number, (part: never[]) => Promise<void>][] = [
    ['Deleting the earlier sample', deletes, DELETES_PER_CALL, (p) => target.deleteObjects(p)],
    ['Creating applications, technologies and capabilities', plan.objects, OBJECTS_PER_CALL, (p) => target.createObjects(p)],
    ['Setting attribute values and owners', plan.updates, OBJECTS_PER_CALL, (p) => target.updateObjects(p)],
    ['Linking them up', plan.relations, RELATIONS_PER_CALL, (p) => target.createRelations(p)],
  ];
  for (const [step, items, size, write] of steps) {
    for (let i = 0; i < items.length; i += size) {
      onProgress({ done, total, step });
      const part = items.slice(i, i + size);
      try {
        await write(part as never[]);
      } catch (error) {
        throw new SeedError(error instanceof Error ? error.message : String(error), done);
      }
      done += part.length;
    }
  }
  onProgress({ done, total, step: 'Done' });
}
