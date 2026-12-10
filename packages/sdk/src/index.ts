import createClient from 'openapi-fetch';
import type { Client, ClientOptions, Middleware } from 'openapi-fetch';
import type { components, operations, paths } from './generated/schema.js';

export type { Client, ClientOptions, Middleware, components, operations, paths };
export { createClient };

export interface PgClientOptions extends Omit<ClientOptions, 'baseUrl'> {
  /**
   * API server origin (e.g. "http://localhost:8000") or base URL ending in "/api/v1".
   * A trailing "/api/v1" is automatically normalized because OpenAPI paths already include "/api/v1".
   */
  baseUrl?: string;
  /** Optional provider returning the current Bearer JWT access token. */
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
}

export function normalizeBaseUrl(rawBaseUrl?: string): string {
  if (!rawBaseUrl) return '';
  return rawBaseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
}

/**
 * Create a strongly typed openapi-fetch client for the Tenet PG Management API.
 */
export function createPgClient(options: PgClientOptions = {}): Client<paths> {
  const { baseUrl, getAccessToken, ...rest } = options;
  const client = createClient<paths>({
    ...rest,
    baseUrl: normalizeBaseUrl(baseUrl),
  });

  if (getAccessToken) {
    client.use({
      async onRequest({ request }) {
        const token = await getAccessToken();
        if (token && !request.headers.has('Authorization')) {
          request.headers.set('Authorization', `Bearer ${token}`);
        }
        return request;
      },
    });
  }

  return client;
}
