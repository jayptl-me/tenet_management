import ky, { HTTPError } from 'ky';
import { useAuthStore } from '@/store/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';
const AUTH_STORAGE_KEY = 'pg-auth-storage';

/** Default buffer before JWT expiry to trigger proactive refresh (60 seconds). */
export const DEFAULT_REFRESH_BUFFER_MS = 60_000;

let inFlightRefresh: Promise<string | null> | null = null;

function readPersistedAuthState(): { accessToken?: string | null; refreshToken?: string | null } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      state?: { accessToken?: string | null; refreshToken?: string | null };
    };
    return parsed?.state ?? {};
  } catch {
    return {};
  }
}

export function getStoredAccessToken(): string | null {
  const fromStore = useAuthStore.getState().accessToken;
  if (fromStore) return fromStore;
  return readPersistedAuthState().accessToken ?? null;
}

export function getStoredRefreshToken(): string | null {
  const fromStore = useAuthStore.getState().refreshToken;
  if (fromStore) return fromStore;
  return readPersistedAuthState().refreshToken ?? null;
}

/**
 * Decode the `exp` claim (in epoch milliseconds) from a JWT without verifying signature.
 * Returns `null` for non-JWT / opaque tokens or tokens without a numeric `exp`.
 */
export function getTokenExpiryMs(token: string | null): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded =
      typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('utf-8');
    const payload = JSON.parse(decoded) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the token has a JWT `exp` claim that is already expired or within `bufferMs`.
 * Returns false if the token has no decodable `exp` claim.
 */
export function isTokenExpiringSoon(
  token: string | null,
  bufferMs = DEFAULT_REFRESH_BUFFER_MS,
  nowMs = Date.now(),
): boolean {
  const expiryMs = getTokenExpiryMs(token);
  if (expiryMs === null) return false;
  return nowMs + bufferMs >= expiryMs;
}

/**
 * Computes milliseconds until proactive refresh should fire (`exp - bufferMs - now`).
 * Returns `null` if the token has no decodable `exp` claim.
 */
export function getMsUntilRefresh(
  token: string | null,
  bufferMs = DEFAULT_REFRESH_BUFFER_MS,
  nowMs = Date.now(),
): number | null {
  const expiryMs = getTokenExpiryMs(token);
  if (expiryMs === null) return null;
  return Math.max(0, expiryMs - bufferMs - nowMs);
}

function handleAuthRevocation(): void {
  useAuthStore.getState().logout();
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // localStorage not available
    }
    if (window.location && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
}

/**
 * Single-flight access token refresh shared between REST 401 retries and SSE reconnects.
 * Ensures at most one `POST /auth/refresh` request is in flight per tab so refresh token
 * rotation never triggers `TOKEN_REUSE_DETECTED`.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) {
      return null;
    }

    try {
      const refreshResponse = await ky
        .post(`${API_BASE_URL}/auth/refresh`, {
          json: { refreshToken },
          retry: 0,
        })
        .json<{
          success: boolean;
          data: { accessToken: string; refreshToken: string };
        }>();

      const { accessToken, refreshToken: newRefreshToken } = refreshResponse.data;
      useAuthStore.getState().setTokens(accessToken, newRefreshToken);
      return accessToken;
    } catch (err: unknown) {
      if (
        err instanceof HTTPError &&
        (err.response.status === 401 || err.response.status === 403)
      ) {
        handleAuthRevocation();
      }
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

/** Test-only helper to clear the in-flight lock between unit tests. */
export function resetRefreshStateForTests(): void {
  inFlightRefresh = null;
}
