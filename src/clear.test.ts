import { describe, expect, it } from 'vitest';
import { describeEarlier, earlierSample } from './clear';

describe('earlierSample', () => {
  it('counts each object once per type, copies included', () => {
    const e = earlierSample([
      { id: '1', type: 'BDCore.Application' },
      { id: '2', type: 'BDCore.Application' },
      { id: '2', type: 'BDCore.Application' },
      { id: '3', type: 'BDCore.Capability' },
    ]);
    expect(e.ids).toEqual(['1', '2', '3']);
    expect(e.counts).toEqual({ 'BDCore.Application': 2, 'BDCore.SoftwareTechnology': 0, 'BDCore.Capability': 1 });
    expect(describeEarlier(e)).toBe('2 applications and 1 capability');
  });

  it('is empty when none of the sample is here', () => {
    const e = earlierSample([]);
    expect(e.ids).toEqual([]);
    expect(describeEarlier(e)).toBe('');
  });
});
