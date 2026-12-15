export type ErrorCategory =
  | 'validation'
  | 'auth'
  | 'permission'
  | 'database'
  | 'network'
  | 'external';

export interface AppError {
  category: ErrorCategory;
  messageKey: string;
  code?: string;
}

interface ErrorLike {
  code?: unknown;
  status?: unknown;
  message?: unknown;
  name?: unknown;
}

export function mapAppError(error: unknown): AppError {
  if (!error || typeof error !== 'object') {
    return { category: 'database', messageKey: 'errors.database' };
  }

  const err = error as ErrorLike;
  const code = typeof err.code === 'string' ? err.code : undefined;
  const status = typeof err.status === 'number' ? err.status : undefined;
  const message = typeof err.message === 'string' ? err.message.toLowerCase() : '';

  if (
    err.name === 'TypeError' ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return { category: 'network', messageKey: 'errors.network', code };
  }

  if (
    status === 401 ||
    code === 'invalid_credentials' ||
    code === 'session_expired' ||
    message.includes('auth_required') ||
    message.includes('invalid login credentials') ||
    message.includes('jwt')
  ) {
    return { category: 'auth', messageKey: 'errors.auth', code };
  }

  if (
    status === 403 ||
    code === '42501' ||
    message.includes('permission_denied') ||
    message.includes('row-level security')
  ) {
    return { category: 'permission', messageKey: 'errors.permission', code };
  }

  if (
    status === 400 ||
    status === 422 ||
    code === '22023' ||
    code === '23505' ||
    code === '23514' ||
    message.includes('validation_error')
  ) {
    return { category: 'validation', messageKey: 'errors.validation', code };
  }

  if (status === 502 || status === 503 || status === 504 || message.includes('external')) {
    return { category: 'external', messageKey: 'errors.external', code };
  }

  return { category: 'database', messageKey: 'errors.database', code };
}
