import { describe, expect, it } from 'vitest';
import { categoryValues, isPersonAttr, mulberry32, valueFor } from './values';

const today = new Date(Date.UTC(2026, 10, 27));
const rng = () => mulberry32(42);

describe('valueFor', () => {
  it('picks a value that fits the attribute’s name and type', () => {
    expect(valueFor({ id: 'v', name: 'Vendor', type: 'string' }, rng(), [], today)).toMatchObject({ type: 'string', value: expect.any(String) });
    expect(valueFor({ id: 'v', name: 'Version', type: 'string' }, rng(), [], today)?.value).toMatch(/^\d+\.\d+\.\d+$/);
    expect(valueFor({ id: 'u', name: 'Number of users', type: 'integer' }, rng(), [], today)).toMatchObject({ type: 'integer' });
    expect(valueFor({ id: 'c', name: 'Annual cost', type: 'money', currency: 'EUR' }, rng(), [], today)).toMatchObject({ type: 'money', currency: 'EUR' });
    expect(valueFor({ id: 'e', name: 'Status', type: 'enum', enumValues: [{ id: 'x', name: 'X' }] }, rng(), [], today)).toEqual({ type: 'enum', value: 'x' });
  });

  it('leaves free text it can’t guess, references, and empty enums alone', () => {
    expect(valueFor({ id: 'n', name: 'Notes', type: 'text' }, rng(), [], today)).toBeUndefined();
    expect(valueFor({ id: 'r', name: 'Replaced by', type: 'reference' }, rng(), [], today)).toBeUndefined();
    expect(valueFor({ id: 'e', name: 'Status', type: 'enum', enumValues: [] }, rng(), [], today)).toBeUndefined();
  });

  it('spreads end-of-life dates around today: some overdue, some ahead', () => {
    const r = mulberry32(1);
    const days = Array.from({ length: 200 }, () => {
      const v = valueFor({ id: 'd', name: 'End of life date', type: 'date' }, r, [], today);
      return ((v!.value as Date).getTime() - today.getTime()) / 864e5;
    });
    expect(Math.min(...days)).toBeGreaterThanOrEqual(-180);
    expect(Math.max(...days)).toBeLessThanOrEqual(1460);
    expect(days.some((d) => d < 0)).toBe(true);
  });

  it('puts a person from the pool in person attributes', () => {
    expect(isPersonAttr('Application owner')).toBe(true);
    expect(isPersonAttr('Lifecycle')).toBe(false);
    expect(valueFor({ id: 'o', name: 'Business owner', type: 'string' }, rng(), ['Ada Lovelace'], today)).toEqual({ type: 'string', value: 'Ada Lovelace' });
  });
});

describe('categoryValues', () => {
  it('skips read-only and empty categories', () => {
    const out = categoryValues(
      [
        { id: 'ro', name: 'Core', readOnly: true, attrs: [{ id: 'a', name: 'Vendor', type: 'string' }] },
        { id: 'empty', name: 'Notes', readOnly: false, attrs: [{ id: 'b', name: 'Notes', type: 'text' }] },
        { id: 'ok', name: 'Cost', readOnly: false, attrs: [{ id: 'c', name: 'Vendor', type: 'string' }] },
      ],
      { attributes: true, owners: true },
      rng(),
      [],
      today,
    );
    expect(out.map((c) => c.id)).toEqual(['ok']);
  });
});
