'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { api, refreshAuthTokens } from '@/lib/api';
import { Sidebar } from '@/components/admin/Sidebar';
import { NotificationBell } from '@/components/admin/NotificationBell';
import { DarkModeToggle } from '@/components/admin/DarkModeToggle';
import { Breadcrumbs } from '@/components/admin/Breadcrumbs';
import { CommandPalette } from '@/components/admin/CommandPalette';
import { QuickCreate } from '@/components/admin/QuickCreate';
import { GlobalLoadingBar } from '@/components/admin/GlobalLoadingBar';
import { ContentFrame } from '@/components/ui/ContentFrame';
import { useTheme } from '@/hooks/useTheme';
import { motion } from 'motion/react';
import { pageReveal } from '@/lib/animations';
import { confirmAdminIdentity, shouldRenderAdminShell } from '@/lib/admin-auth';
import { Search } from 'lucide-react';
import type { IUser } from '@pg/types';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const hasAccessToken = useAuthStore((s) => Boolean(s.accessToken));
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isSessionConfirmed = useAuthStore((s) => s.isSessionConfirmed);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);
  const isHydrating = useAuthStore((s) => s.isHydrating);
  const { theme, toggleMode } = useTheme();

  const [commandOpen, setCommandOpen] = useState(false);
  const authHydrated = !isHydrating;

  // Auth guard — admin web shell only (tenant/guardian/visitor live in Flutter).
  // Decoupled from raw token strings so routine 15-minute token rotations via
  // setTokens keep the shell mounted without re-running GET auth/me.
  useEffect(() => {
    // The persisted session is restored asynchronously. Until it is, the store
    // is empty, and an empty store is not evidence that nobody is signed in:
    // deciding here sent a signed-in admin to the login page on every full
    // page load (a refresh, a shared link, a bookmark).
    if (!authHydrated) return;

    if (!hasAccessToken) {
      router.replace('/login');
      return;
    }

    if (isSessionConfirmed) return;
    const { user: storedUser, accessToken, refreshToken } = useAuthStore.getState();
    if (!accessToken) {
      router.replace('/login');
      return;
    }

    let active = true;

    void confirmAdminIdentity({
      storedUser,
      accessToken,
      refreshToken,
      fetchMe: () =>
        api
          .get('auth/me')
          .json<{ success: boolean; data: IUser }>()
          .then((res) => res.data),
      refreshTokens: refreshAuthTokens,
      setUser: (confirmedUser) => {
        if (active) setUser(confirmedUser);
      },
      logout: () => {
        if (active) logout();
      },
      goLogin: () => {
        if (active) router.replace('/login');
      },
    });

    return () => {
      active = false;
    };
  }, [authHydrated, hasAccessToken, isSessionConfirmed, logout, router, setUser]);

  // Global Cmd+K listener
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleToggleTheme = useCallback(() => {
    toggleMode();
    setCommandOpen(false);
  }, [toggleMode]);

  const handleLogout = useCallback(() => {
    api
      .post('auth/logout')
      .json()
      .catch(() => {});
    logout();
    setCommandOpen(false);
    router.replace('/login');
  }, [logout, router]);

  const canRenderShell = shouldRenderAdminShell({
    authHydrated,
    isAuthenticated,
    hasAccessToken,
    userRole,
    identityConfirmed: isSessionConfirmed,
  });

  if (!canRenderShell) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-(--color-page-bg) px-6">
        <div className="w-full max-w-sm rounded-2xl border border-(--border-color) bg-(--color-card-bg) p-6 text-center shadow-(--shadow-card)">
          <div className="mx-auto mb-4 h-11 w-11 rounded-xl bg-(--color-brand-100)" />
          <p className="font-display text-base font-bold text-(--color-text-primary)">
            Restoring your admin session
          </p>
          <p className="mt-1 text-xs font-medium text-(--color-text-muted)">
            Securing the workspace before loading the panel.
          </p>
          <div className="mt-5 space-y-2">
            <div className="h-2 animate-pulse rounded-full bg-(--color-surface-200)" />
            <div className="h-2 w-2/3 animate-pulse rounded-full bg-(--color-surface-200)" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-(--color-page-bg)">
      <GlobalLoadingBar />
      <Sidebar />

      <main className="flex min-w-0 flex-1 flex-col">
        {/* ── Top Bar ────────────────────────────────
            Opaque, not glass. Measured on the tenant KYC screen (2026-12-05): with `--glass-bg` at
            0.72 the deposit and unpaid figures scrolled visibly through the bar, so the first two
            numbers on the page were unreadable while the page moved. A bar that sits over the content
            it is framing has to be a surface, not a window. */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-b-(--border-color) bg-(--color-card-bg) px-6 py-3">
          <div className="flex items-center gap-3">
            {/* Mobile spacer for hamburger */}
            <div className="w-8 md:hidden" />

            {/* Breadcrumbs */}
            <Breadcrumbs />
          </div>

          <div className="flex items-center gap-2">
            {/* Cmd+K hint */}
            <button
              onClick={() => setCommandOpen(true)}
              className="text-2xs hidden items-center gap-1.5 rounded-lg border border-(--border-color) bg-(--color-card-bg) px-2.5 py-1.5 font-medium text-(--color-text-muted) shadow-(--shadow-xs) transition-all duration-(--transition-duration) hover:border-(--color-brand-200) hover:text-(--color-text-secondary) hover:shadow-(--shadow-sm) sm:flex"
            >
              <Search className="h-3 w-3" />
              <span>Search</span>
              <kbd className="text-3xs ml-1 rounded border border-(--border-color) bg-(--color-surface-50) px-1 py-0.5 font-semibold">
                ⌘K
              </kbd>
            </button>

            <DarkModeToggle />
            <NotificationBell />
          </div>
        </header>

        {/* ── Page Content ────────────────────────── */}
        {/* The shell owns the one content frame: every admin page sits on the
            same band, the same gutters and the same grid. */}
        <motion.div variants={pageReveal} initial="initial" animate="animate" className="flex-1">
          <ContentFrame>{children}</ContentFrame>
        </motion.div>
      </main>

      {/* ── Command Palette ──────────────────────── */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        isDark={theme.mode === 'dark'}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
      />

      {/* ── Quick Create FAB + Cmd+N ────────────── */}
      <QuickCreate />
    </div>
  );
}
