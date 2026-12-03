import { ApiQueryError } from '@/lib/query';

/** Access decisions use the machine error code, never person-facing copy. */
export function isForbiddenQueryError(error: unknown): error is ApiQueryError {
  return error instanceof ApiQueryError && error.code === 'FORBIDDEN';
}
