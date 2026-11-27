import { describe, expect, it } from 'vitest';
import { peopleNames } from './people';

describe('peopleNames', () => {
  it('keeps real people once each, and drops system accounts and nameless ones', () => {
    expect(
      peopleNames([
        { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', origin: 'NATIVE' },
        { firstName: 'Ada', lastName: 'Lovelace', email: 'ada2@example.com', origin: 'EXTERNAL' },
        { firstName: 'Unify', lastName: 'Service', email: 'unify@bizzdesign.com', origin: 'NATIVE' },
        { firstName: 'Import', lastName: 'Bot', email: 'bot@example.com', origin: 'SYSTEM' },
        { firstName: '', lastName: '', email: 'x@example.com' },
        { firstName: 'Grace ', lastName: ' Hopper', email: 'grace@example.com' },
      ]),
    ).toEqual(['Ada Lovelace', 'Grace Hopper']);
  });
});
