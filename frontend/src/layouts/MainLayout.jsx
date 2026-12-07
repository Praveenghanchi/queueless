import { ArrowRight, LogOut, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function MainLayout({ children }) {
  const { isAuthenticated, isPlatformAdmin, businessId, needsOnboarding, loading, logout } =
    useAuth();

  const primaryTarget =
    isPlatformAdmin && !businessId
      ? '/admin'
      : needsOnboarding
        ? '/onboarding'
        : '/dashboard';
  const primaryLabel =
    isPlatformAdmin && !businessId
      ? 'Platform Admin'
      : needsOnboarding
        ? 'Complete Setup'
        : 'Open Dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="group flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-sm font-extrabold text-white shadow-glow transition group-hover:scale-105">
              QL
            </span>
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-slate-900">
                QueueLess
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Skip the line. Save your time.
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2.5 sm:gap-3">
            {!loading && isAuthenticated ? (
              <>
                <Link
                  to={primaryTarget}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
                >
                  <span>{primaryLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {isPlatformAdmin && businessId && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                    Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-glow transition hover:opacity-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Get started</span>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {children}
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">QueueLess</span>
            <span>•</span>
            <span>Smart Virtual Queue & Waiting Room Platform</span>
          </div>
          <span>Zero-App QR Check-In • Live Socket.IO • Smart Wait Engine</span>
        </div>
      </footer>
    </div>
  );
}
