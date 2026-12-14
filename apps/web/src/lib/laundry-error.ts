import { parseApiError } from './errorParser';

/**
 * The office's own words for a refusal.
 *
 * The shared parser maps every 400 to one generic sentence, and the laundry
 * route puts the reason in the message of the response (a date in the past, a
 * full slot time, a duplicate booking, or a slot that cannot be closed). The
 * office has to read the reason, so the message of the body is read first and
 * the shared parser is the fallback.
 */
export async function serverMessage(err: unknown): Promise<string> {
  if (err && typeof err === 'object' && 'response' in err) {
    const res = (err as { response?: unknown }).response;
    if (res instanceof Response) {
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        const message = body?.error?.message;
        if (typeof message === 'string' && message.trim() !== '') return message;
      } catch {
        // The body was not a JSON envelope: the shared parser takes over.
      }
    }
  }
  return (await parseApiError(err)).message;
}
