import { api, refreshAccessToken } from '@/lib/api';
import type { IUser } from '@pg/types';

export interface AdminBootstrapCallbacks {
  accessToken: string;
  refreshToken: string | null;
  login: (user: IUser, accessToken: string, refreshToken: string) => void;
  logout: () => void;
  onRedirectToLogin: () => void;
}

/**
 * Validates the current admin session via /auth/me.
 * On failure, refreshes tokens via the single-flight helper (persisting them
 * into useAuthStore before retrying /auth/me), verifies the admin role, and
 * finalizes login or logs out and redirects.
 */
export async function bootstrapAdminSession({
  accessToken,
  refreshToken,
  login,
  logout,
  onRedirectToLogin,
}: AdminBootstrapCallbacks): Promise<void> {
  try {
    const res = await api.get('auth/me').json<{ success: boolean; data: IUser }>();
    if (res.data.role !== 'admin') {
      logout();
      onRedirectToLogin();
      return;
    }
    login(res.data, accessToken, refreshToken ?? '');
  } catch {
    try {
      const { accessToken: newAt, refreshToken: newRt } = await refreshAccessToken(refreshToken);
      const meRes = await api.get('auth/me').json<{
        success: boolean;
        data: IUser;
      }>();
      if (meRes.data.role !== 'admin') {
        logout();
        onRedirectToLogin();
        return;
      }
      login(meRes.data, newAt, newRt);
    } catch {
      logout();
      onRedirectToLogin();
    }
  }
}
