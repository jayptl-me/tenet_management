import type { MiddlewareHandler } from 'hono';
import type { ApiKeyScope } from '@pg/types';

export const adminOnly: MiddlewareHandler = async (c, next) => {
  const user = c.get('user');
  if (user?.role !== 'admin') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Admin access required.',
        },
      },
      403,
    );
  }
  await next();
};

export const tenantOnly: MiddlewareHandler = async (c, next) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Tenant access required.',
        },
      },
      403,
    );
  }
  await next();
};

export const adminOrTenant: MiddlewareHandler = async (c, next) => {
  const user = c.get('user');
  if (user?.role !== 'admin' && user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied.',
        },
      },
      403,
    );
  }
  await next();
};

/**
 * Allows either a human admin JWT or an authenticated API key holding
 * the required scope. Rejects insufficient scopes and non-admin human roles
 * with 403 FORBIDDEN.
 */
export function requireScope(scope: ApiKeyScope): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');
    if (user?.role === 'admin') {
      await next();
      return;
    }

    const apiKey = c.get('apiKey');
    if (apiKey && apiKey.scopes.includes(scope)) {
      await next();
      return;
    }

    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: apiKey
            ? `API key lacks required scope: ${scope}`
            : 'Admin access or scoped API key required.',
        },
      },
      403,
    );
  };
}

/**
 * Allows either a human admin JWT or an authenticated API key holding
 * at least one of the specified scopes.
 */
export function requireAnyScope(scopes: readonly ApiKeyScope[]): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');
    if (user?.role === 'admin') {
      await next();
      return;
    }

    const apiKey = c.get('apiKey');
    if (apiKey && scopes.some((scope) => apiKey.scopes.includes(scope))) {
      await next();
      return;
    }

    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: apiKey
            ? `API key lacks any required scope: ${scopes.join(', ')}`
            : 'Admin access or scoped API key required.',
        },
      },
      403,
    );
  };
}
