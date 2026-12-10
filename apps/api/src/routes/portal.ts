import { Hono } from 'hono';
import { authGuard } from '../middleware/auth.js';
import { getPortalAlerts } from '../services/portal-alerts.service.js';
import { AppError } from '../lib/routeUtils.js';

const portalRoutes = new Hono();

portalRoutes.use('*', authGuard);

/**
 * GET /api/v1/portal/alerts
 *
 * Returns prioritized active alerts and unread notification count for
 * authenticated tenant or guardian portal users.
 */
portalRoutes.get('/alerts', async (c) => {
  const user = c.get('user');

  if (user.role !== 'tenant' && user.role !== 'guardian') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Tenant or guardian access required for portal alerts',
        },
      },
      403,
    );
  }

  try {
    const summary = await getPortalAlerts(user.sub, user.role);
    return c.json({
      success: true,
      data: summary,
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        {
          success: false,
          error: {
            code: err.code,
            message: err.message,
          },
        },
        err.status as 400 | 403 | 404,
      );
    }
    throw err;
  }
});

export default portalRoutes;
