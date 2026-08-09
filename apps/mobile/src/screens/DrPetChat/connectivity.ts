import { ApiRequestError } from '@/lib/api';

export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof ApiRequestError) return false;
  return error instanceof TypeError;
}
