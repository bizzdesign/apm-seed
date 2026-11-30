import { describe, expect, it } from 'vitest';
import { ENV_KEYS, envFromFrame } from './envjs';

describe('envFromFrame', () => {
  it('hands back every value the frame picks, Unify Management included', () => {
    const sent = Object.fromEntries(ENV_KEYS.map((k) => [k, `value of ${k}`]));
    expect(envFromFrame(sent)).toEqual(sent);
    expect(envFromFrame({ unifyManagementUrl: 'https://acme.user.unify.cloud' }).unifyManagementUrl).toBe('https://acme.user.unify.cloud');
  });

  it('drops anything that is not a short string, and keys it did not ask for', () => {
    expect(envFromFrame({ appSyncUrl: 42, cognitoDomain: 'x'.repeat(400), cognitoUserPoolId: { a: 1 }, other: 'nope' })).toEqual({});
  });
});
