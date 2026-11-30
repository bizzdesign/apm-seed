import { describe, expect, it } from 'vitest';
import { type AttrDef, type Facts } from './types';
import { categoryValues, isPersonAttr, mulberry32, valueFor, valueFromFacts } from './values';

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
  it('fills built-in categories too, and skips empty ones', () => {
    const out = categoryValues(
      [
        { id: 'builtin', name: 'Core', attrs: [{ id: 'a', name: 'Vendor', type: 'string' }] },
        { id: 'empty', name: 'Notes', attrs: [{ id: 'b', name: 'Notes', type: 'text' }] },
        { id: 'ok', name: 'Cost', attrs: [{ id: 'c', name: 'Vendor', type: 'string' }] },
      ],
      { attributes: true, owners: true },
      rng(),
      [],
      today,
    );
    expect(out.map((c) => c.id)).toEqual(['builtin', 'ok']);
  });
});

describe('valueFromFacts', () => {
  const values = (names: string[]) => names.map((name, i) => ({ id: `v${i}`, name }));
  const retired: Facts = {
    version: '4.7',
    vendor: 'SAP',
    start: '2009-07-06',
    end: '2027-01-10',
    strategic: false,
    enums: {
      lifecycle: ['Retiring', 'Sunset', 'Phase out'],
      status: ['Sunset', 'Hold'],
      time: ['Eliminate'],
      deployment: ['On-Premise'],
    },
  };
  const id = (attr: AttrDef) => valueFromFacts(attr, retired)?.value;

  it('picks enum values by name, the meaning the attribute’s name points to first', () => {
    expect(id({ id: 'a', name: 'Lifecycle', type: 'enum', enumValues: values(['Planned', 'Active', 'Sunset', 'Retiring', 'Decommission Planned']) })).toBe('v3');
    // Sunset is a lifecycle value too, but “status” points to the technology status.
    expect(id({ id: 'b', name: 'Status', type: 'enum', enumValues: values(['Adopt', 'Trial', 'Assess', 'Hold', 'Sunset']) })).toBe('v4');
    expect(id({ id: 'c', name: 'TIME classification', type: 'enum', enumValues: values(['Tolerate', 'Invest', 'Migrate', 'Eliminate', 'Not rated']) })).toBe('v3');
    expect(id({ id: 'd', name: 'Hosting model', type: 'enum', enumValues: values(['Cloud', 'On-Premise', 'Hybrid']) })).toBe('v1');
    // Shared value names don't leak across meanings: “Planned” isn't AI Availability's lifecycle.
    const planned: Facts = { enums: { lifecycle: ['Planned'], deployment: ['Hybrid'] } };
    expect(valueFromFacts({ id: 'av', name: 'AI Availability', type: 'enum', enumValues: values(['Embedded', 'Available', 'Planned']) }, planned)).toBeUndefined();
    expect(valueFromFacts({ id: 'lm', name: 'License Model', type: 'enum', enumValues: values(['Subscription', 'Hybrid']) }, planned)).toBeUndefined();
    expect(id({ id: 'e', name: 'Criticality', type: 'enum', enumValues: values(['Low', 'High']) })).toBeUndefined();
  });

  it('fills dates, text and yes/no by the attribute’s name, and leaves the rest to be made up', () => {
    expect(id({ id: 'f', name: 'Go-live date', type: 'date' })).toEqual(new Date('2009-07-06T12:00:00Z'));
    expect(id({ id: 'g', name: 'End of life date', type: 'date' })).toEqual(new Date('2027-01-10T12:00:00Z'));
    expect(id({ id: 'h', name: 'Contract renewal date', type: 'date' })).toBeUndefined();
    // “end date”, but a contract's: the source's dates are its lifecycle.
    expect(id({ id: 'h2', name: 'Contract End Date', type: 'date' })).toBeUndefined();
    expect(id({ id: 'h3', name: 'Support Expiration Date', type: 'date' })).toBeUndefined();
    expect(id({ id: 'h4', name: 'Lifecycle End Month', type: 'date' })).toEqual(new Date('2027-01-10T12:00:00Z'));
    expect(id({ id: 'h5', name: 'Vendor End-of-Life Date', type: 'date' })).toBeUndefined();
    expect(id({ id: 'i', name: 'Version', type: 'string' })).toBe('4.7');
    expect(id({ id: 'j', name: 'Vendor', type: 'text' })).toBe('SAP');
    expect(id({ id: 'k', name: 'Strategic application', type: 'boolean' })).toBe(false);
    expect(id({ id: 'l', name: 'Number of users', type: 'integer' })).toBeUndefined();
  });

  it('is what valueFor uses, except for people', () => {
    expect(valueFor({ id: 'i', name: 'Version', type: 'string' }, rng(), [], today, retired)).toEqual({ type: 'string', value: '4.7' });
    expect(valueFor({ id: 'o', name: 'Vendor contact', type: 'string' }, rng(), ['Ada Lovelace'], today, retired)).toEqual({ type: 'string', value: 'Ada Lovelace' });
  });
});
