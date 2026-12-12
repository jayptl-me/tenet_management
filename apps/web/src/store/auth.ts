'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { IUser } from '@pg/types';

interface AuthState {
  user: IUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  /**
   * True until the persisted session has been restored from storage.
   *
   * The restore is asynchronous, so on the first render of a page the store is
   * still empty. Anything that decides "this person is not signed in" from an
   * empty store would send a signed-in admin to the login page on every full
   * page load. Wait for this flag to go false before deciding.
   */
  isHydrating: boolean;

  login: (user: IUser, accessToken: string, refreshToken: string) => void;
  logout: () => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: IUser) => void;
  setHydrated: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isHydrating: true,

      login: (user, accessToken, refreshToken) =>
        set({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
        }),

      logout: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
        }),

      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),

      setUser: (user) =>
        set((state) => (state.accessToken ? { user, isAuthenticated: true } : state)),

      setHydrated: () => set({ isHydrating: false }),
    }),
    {
      name: 'pg-auth-storage',
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
