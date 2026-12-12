import type { MiddlewareHandler } from 'hono';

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
