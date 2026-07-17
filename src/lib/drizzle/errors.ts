/**
 * RepoError — semantic error class for repository functions.
 *
 * Spec §7.2 rule 3: never throw raw DB errors. Repos map DB errors to
 * RepoError with semantic codes; API routes translate codes to HTTP.
 *
 * Codes are kebab-case strings, not numbers, so they survive log
 * aggregation / Sentry / grep without losing meaning.
 */

export type RepoErrorCode =
  // generic
  | 'not_found'
  | 'conflict'
  | 'validation_failed'
  // user
  | 'user_not_found'
  | 'email_taken'
  // auth
  | 'invalid_credentials'
  | 'session_invalid'
  // subscription
  | 'quota_exceeded'
  | 'plan_required'
  // permission
  | 'forbidden'
  // infrastructure
  | 'connection_error'
  | 'timeout'
  | 'unknown';

const HTTP_STATUS: Record<RepoErrorCode, number> = {
  not_found: 404,
  conflict: 409,
  validation_failed: 400,
  user_not_found: 404,
  email_taken: 409,
  invalid_credentials: 401,
  session_invalid: 401,
  quota_exceeded: 402,
  plan_required: 402,
  forbidden: 403,
  connection_error: 503,
  timeout: 504,
  unknown: 500,
};

export class RepoError extends Error {
  readonly code: RepoErrorCode;
  readonly httpStatus: number;
  readonly cause?: unknown;

  constructor(code: RepoErrorCode, message?: string, cause?: unknown) {
    super(message ?? code);
    this.name = 'RepoError';
    this.code = code;
    this.httpStatus = HTTP_STATUS[code];
    if (cause !== undefined) this.cause = cause;
  }
}

/**
 * Map a generic error to a RepoError. Used by the repo layer's catch-all
 * for unexpected DB errors.
 */
export function asRepoError(err: unknown, fallback: RepoErrorCode = 'unknown'): RepoError {
  if (err instanceof RepoError) return err;
  if (err instanceof Error) {
    if (/UNIQUE constraint failed/i.test(err.message)) {
      return new RepoError('conflict', 'unique constraint violation', err);
    }
    if (/FOREIGN KEY constraint failed/i.test(err.message)) {
      return new RepoError('conflict', 'foreign key violation', err);
    }
    if (/SQLITE_BUSY|database is locked|connection terminated/i.test(err.message)) {
      return new RepoError('connection_error', 'db connection issue', err);
    }
    if (/timeout|timed out/i.test(err.message)) {
      return new RepoError('timeout', 'db operation timed out', err);
    }
    return new RepoError(fallback, err.message, err);
  }
  return new RepoError(fallback, String(err));
}
