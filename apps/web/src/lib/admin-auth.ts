import type { IUser } from '@pg/types';

export type RefreshResult = {
  accessToken: string;
  refreshToken: string;
  user?: IUser;
};

export interface ConfirmAdminIdentityOptions {
  storedUser: IUser | null;
  accessToken: string;
  refreshToken: string | null;
  fetchMe: () => Promise<IUser>;
  refreshTokens: (refreshToken: string) => Promise<RefreshResult>;
  login?: (user: IUser, accessToken: string, refreshToken: string) => void;
  setUser?: (user: IUser) => void;
  logout: () => void;
  goLogin: () => void;
  log?: (message: string, details: Record<string, unknown>) => void;
}

export interface AdminShellGateState {
  authHydrated: boolean;
  isAuthenticated: boolean;
  hasAccessToken: boolean;
  userRole: IUser['role'] | null;
  identityConfirmed: boolean;
}

export function canMountAdminShellOptimistically({
  authHydrated,
  isAuthenticated,
  hasAccessToken,
  userRole,
}: Omit<AdminShellGateState, 'identityConfirmed'>): boolean {
  return authHydrated && isAuthenticated && hasAccessToken && userRole === 'admin';
}

export function shouldRenderAdminShell(state: AdminShellGateState): boolean {
  if (!state.authHydrated || !state.hasAccessToken) return false;
  return state.identityConfirmed || canMountAdminShellOptimistically(state);
}

/**
 * Checks whether a JWT access token's `exp` claim is in the past.
 * Non-JWT / opaque tokens or malformed payloads return `false` so the caller
 * falls through to server verification via `fetchMe`.
 */
export function isAccessTokenExpired(token: string, nowMs = Date.now()): boolean {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return false;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return false;
    }
    return payload.exp * 1000 <= nowMs;
  } catch {
    return false;
  }
}

function disagreementFields(storedUser: IUser | null, serverUser: IUser): string[] {
  if (!storedUser) return [];
  const fields: string[] = [];
  if (storedUser.id !== serverUser.id) fields.push('id');
  if (storedUser.role !== serverUser.role) fields.push('role');
  return fields;
}

export async function confirmAdminIdentity({
  storedUser,
  accessToken,
  refreshToken,
  fetchMe,
  refreshTokens,
  login,
  setUser,
  logout,
  goLogin,
  log = (message, details) => console.warn(message, details),
}: ConfirmAdminIdentityOptions): Promise<boolean> {
  let serverUser: IUser;
  let tokens = { accessToken, refreshToken: refreshToken ?? '' };

  const resolveViaRefresh = async (): Promise<IUser> => {
    if (!refreshToken) throw new Error('Missing refresh token');
    const refreshed = await refreshTokens(refreshToken);
    tokens = { accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken };
    return refreshed.user ?? (await fetchMe());
  };

  if (isAccessTokenExpired(accessToken)) {
    try {
      serverUser = await resolveViaRefresh();
    } catch {
      logout();
      goLogin();
      return false;
    }
  } else {
    try {
      serverUser = await fetchMe();
    } catch {
      try {
        serverUser = await resolveViaRefresh();
      } catch {
        logout();
        goLogin();
        return false;
      }
    }
  }

  const disagreements = disagreementFields(storedUser, serverUser);
  if (disagreements.length > 0) {
    log('Stored admin identity disagrees with auth/me', {
      fields: disagreements,
      storedId: storedUser?.id,
      serverId: serverUser.id,
      storedRole: storedUser?.role,
      serverRole: serverUser.role,
    });
    logout();
    goLogin();
    return false;
  }

  if (serverUser.role !== 'admin') {
    logout();
    goLogin();
    return false;
  }

  if (setUser) {
    setUser(serverUser);
  } else {
    login?.(serverUser, tokens.accessToken, tokens.refreshToken);
  }
  return true;
}
