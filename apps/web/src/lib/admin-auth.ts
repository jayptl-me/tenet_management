import type { IUser } from '@pg/types';

type TokenPair = { accessToken: string; refreshToken: string };

export interface ConfirmAdminIdentityOptions {
  storedUser: IUser | null;
  accessToken: string;
  refreshToken: string | null;
  fetchMe: () => Promise<IUser>;
  refreshTokens: (refreshToken: string) => Promise<TokenPair>;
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

  try {
    serverUser = await fetchMe();
  } catch {
    try {
      if (!refreshToken) throw new Error('Missing refresh token');
      tokens = await refreshTokens(refreshToken);
      serverUser = await fetchMe();
    } catch {
      logout();
      goLogin();
      return false;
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
