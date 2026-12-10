import ky from 'ky';
import { useApiLoadingStore } from '@/store/apiLoading';
import { useAuthStore } from '@/store/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

export interface RefreshedTokens {
  accessToken: string;
  refreshToken: string;
}

let refreshPromise: Promise<RefreshedTokens> | null = null;
let didFallbackHydrationRead = false;

function readPersistedTokensOnce(): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  if (didFallbackHydrationRead || typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null };
  }
  didFallbackHydrationRead = true;
  try {
    const raw = localStorage.getItem('pg-auth-storage');
    if (!raw) return { accessToken: null, refreshToken: null };
    const parsed = JSON.parse(raw) as {
      state?: { accessToken?: string | null; refreshToken?: string | null };
    };
    const accessToken = parsed?.state?.accessToken ?? null;
    const refreshToken = parsed?.state?.refreshToken ?? null;
    const current = useAuthStore.getState();
    if (!current.accessToken && !current.refreshToken && accessToken && refreshToken) {
      current.setTokens(accessToken, refreshToken);
    }
    return { accessToken, refreshToken };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

function getAccessTokenFromMemory(): string | null {
  const token = useAuthStore.getState().accessToken;
  if (token) return token;
  if (!useAuthStore.persist?.hasHydrated?.()) {
    return readPersistedTokensOnce().accessToken;
  }
  return null;
}

function getRefreshTokenFromMemory(): string | null {
  const token = useAuthStore.getState().refreshToken;
  if (token) return token;
  if (!useAuthStore.persist?.hasHydrated?.()) {
    return readPersistedTokensOnce().refreshToken;
  }
  return null;
}

/**
 * Single-flight token refresh helper shared by the HTTP interceptor and AdminLayout.
 * Deduplicates concurrent 401 refresh calls so only one /auth/refresh request is sent.
 */
export function refreshAccessToken(explicitRefreshToken?: string | null): Promise<RefreshedTokens> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = explicitRefreshToken ?? getRefreshTokenFromMemory();
  if (!refreshToken) {
    return Promise.reject(new Error('No refresh token available'));
  }

  refreshPromise = ky
    .post(`${API_BASE_URL}/auth/refresh`, {
      json: { refreshToken },
      retry: 0,
    })
    .json<{
      success: boolean;
      data: RefreshedTokens;
    }>()
    .then((refreshResponse) => {
      const { accessToken, refreshToken: newRefreshToken } = refreshResponse.data;
      if (!accessToken || !newRefreshToken) {
        throw new Error('Invalid refresh response');
      }
      // Update Zustand store in memory (also persists to localStorage via middleware)
      useAuthStore.getState().setTokens(accessToken, newRefreshToken);
      return { accessToken, refreshToken: newRefreshToken };
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

/** Reset internal module state between unit tests. */
export function resetApiAuthStateForTests(): void {
  refreshPromise = null;
  didFallbackHydrationRead = false;
}

const rawApi = ky.create({
  prefixUrl: API_BASE_URL,
  hooks: {
    beforeRequest: [
      (request) => {
        if (typeof window !== 'undefined') {
          const token = getAccessTokenFromMemory();
          if (token) {
            request.headers.set('Authorization', `Bearer ${token}`);
          }
        }
      },
    ],
    afterResponse: [
      async (_request, _options, response) => {
        if (response.status === 401 && typeof window !== 'undefined') {
          // Avoid infinite loop on auth endpoints or already-retried requests
          if (_request.url.includes('/auth/')) return response;
          if ((_options as { _authRetried?: boolean })._authRetried) return response;

          const refreshToken = getRefreshTokenFromMemory();
          if (!refreshToken) return response;

          let refreshed: RefreshedTokens;
          try {
            refreshed = await refreshAccessToken(refreshToken);
          } catch {
            useAuthStore.getState().logout();
            if (window.location) {
              window.location.href = '/login';
            }
            return response;
          }

          // Retry original request once with new token via vanilla ky (does not re-enter rawApi hooks)
          const newRequest = new Request(_request);
          newRequest.headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
          return ky(newRequest, { retry: 0, throwHttpErrors: false });
        }
        return response;
      },
    ],
  },
});

// Track active requests for loading state
const wrapResponsePromise = <T>(promise: Promise<T>): Promise<T> => {
  let decremented = false;
  const decrement = () => {
    if (typeof window !== 'undefined' && !decremented) {
      decremented = true;
      useApiLoadingStore.getState().decrementRequests();
    }
  };

  return new Proxy(promise, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          if (prop === 'then') {
            const [onfulfilled, onrejected] = args as [
              ((res: T) => unknown) | undefined,
              ((err: unknown) => unknown) | undefined,
            ];
            return value.call(
              target,
              onfulfilled
                ? (res: T) => {
                    decrement();
                    return onfulfilled(res);
                  }
                : undefined,
              onrejected
                ? (err: unknown) => {
                    decrement();
                    return onrejected(err);
                  }
                : (err: unknown) => {
                    decrement();
                    throw err;
                  },
            );
          }
          if (prop === 'catch') {
            const [onrejected] = args as [((err: unknown) => unknown) | undefined];
            return value.call(target, (err: unknown) => {
              decrement();
              return onrejected ? onrejected(err) : undefined;
            });
          }
          if (prop === 'finally') {
            const [onfinally] = args as [(() => void) | undefined];
            return value.call(target, () => {
              decrement();
              if (onfinally) onfinally();
            });
          }

          const result = value.apply(target, args);
          if (result instanceof Promise) {
            return result.then(
              (val: unknown) => {
                decrement();
                return val;
              },
              (err: unknown) => {
                decrement();
                throw err;
              },
            );
          }
          return result;
        };
      }
      return value;
    },
  }) as Promise<T>;
};

const wrapKy = (instance: typeof rawApi) => {
  const handler: ProxyHandler<typeof rawApi> = {
    apply(target, thisArg, argArray) {
      if (typeof window !== 'undefined') {
        useApiLoadingStore.getState().incrementRequests();
      }
      return wrapResponsePromise(
        (target as (...args: unknown[]) => unknown).apply(thisArg, argArray) as Promise<unknown>,
      );
    },
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (
        typeof value === 'function' &&
        ['get', 'post', 'put', 'delete', 'patch', 'head'].includes(String(prop))
      ) {
        return (...args: unknown[]) => {
          if (typeof window !== 'undefined') {
            useApiLoadingStore.getState().incrementRequests();
          }
          return wrapResponsePromise(
            (value as (...args: unknown[]) => unknown).apply(target, args) as Promise<unknown>,
          );
        };
      }
      return value;
    },
  };
  return new Proxy(instance, handler);
};

export const api = wrapKy(rawApi) as typeof rawApi;
