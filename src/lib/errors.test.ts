import { describe, expect, it } from 'vitest';
import { mapAppError } from '@/lib/errors';

describe('mapAppError', () => {
  it('maps network errors', () => {
    expect(mapAppError(new TypeError('Failed to fetch'))).toEqual({
      category: 'network',
      messageKey: 'errors.network',
      code: undefined,
    });
  });

  it('maps auth errors', () => {
    expect(mapAppError({ status: 401, message: 'Invalid login credentials' })).toEqual({
      category: 'auth',
      messageKey: 'errors.auth',
      code: undefined,
    });
  });

  it('maps specific Supabase auth error codes clearly', () => {
    expect(mapAppError({ status: 400, code: 'email_not_confirmed' })).toEqual({
      category: 'auth',
      messageKey: 'errors.emailNotConfirmed',
      code: 'email_not_confirmed',
    });
    expect(mapAppError({ status: 400, code: 'invalid_credentials' })).toEqual({
      category: 'auth',
      messageKey: 'errors.invalidCredentials',
      code: 'invalid_credentials',
    });
    expect(mapAppError({ status: 429, code: 'over_email_send_rate_limit' })).toEqual({
      category: 'external',
      messageKey: 'errors.rateLimit',
      code: 'over_email_send_rate_limit',
    });
    expect(mapAppError({ status: 400, code: 'email_address_invalid' })).toEqual({
      category: 'validation',
      messageKey: 'errors.invalidEmail',
      code: 'email_address_invalid',
    });
    expect(mapAppError({ status: 403, code: 'otp_expired' })).toEqual({
      category: 'auth',
      messageKey: 'errors.linkExpired',
      code: 'otp_expired',
    });
  });

  it('maps permission errors', () => {
    expect(mapAppError({ code: '42501', message: 'permission_denied' })).toEqual({
      category: 'permission',
      messageKey: 'errors.permission',
      code: '42501',
    });
  });

  it('maps validation errors', () => {
    expect(mapAppError({ code: '22023', message: 'validation_error: bad input' })).toEqual({
      category: 'validation',
      messageKey: 'errors.validation',
      code: '22023',
    });
  });

  it('maps external service errors', () => {
    expect(mapAppError({ status: 503, message: 'Service unavailable' })).toEqual({
      category: 'external',
      messageKey: 'errors.external',
      code: undefined,
    });
  });

  it('falls back to database error without leaking SQL details', () => {
    const mapped = mapAppError({ message: 'SELECT * FROM secret_table failed' });
    expect(mapped.category).toBe('database');
    expect(mapped.messageKey).toBe('errors.database');
  });
});
