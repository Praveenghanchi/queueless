import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tv,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { fetchHealthStatus } from '../services/healthService';

const FEATURES = [
  {
    icon: QrCode,
    title: 'Instant QR Check-In',
    desc: 'Customers scan your entrance standee and join in 5 seconds — no app download or signup.',
    accent: 'bg-brand-50 text-brand-600',
  },
  {
    icon: Zap,
    title: 'Real-Time Socket.IO Sync',
    desc: 'Position, Wait Time, and "Your Turn!" alerts push instantly with automatic mobile resync.',
    accent: 'bg-emerald-50 text-emerald-600',
  },
  {
    icon: Clock,
    title: 'Smart Wait Engine',
    desc: 'Predicts wait time dynamically using historical service pace, active counters, and queue depth.',
    accent: 'bg-violet-50 text-violet-600',
  },
  {
    icon: Tv,
    title: '4K Waiting Area TV Mode',
    desc: 'Full-screen dark display with large typography, Up Next strip, and optional audio chime.',
    accent: 'bg-amber-50 text-amber-600',
  },
];

export default function HomePage() {
  const { isAuthenticated, isPlatformAdmin, businessId, needsOnboarding } = useAuth();
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Unable to reach backend API',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const isHealthy = health?.status === 'ok' && health?.database === 'connected';

  return (
    <div className="space-y-12">
      {/* Hero Section with Live Virtual Ticket Preview */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-950 p-7 text-white shadow-soft sm:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-violet-600/25 blur-3xl" />

        <div className="relative grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-brand-200 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Zero-App Multi-Tenant Queue Platform
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Skip the line.{' '}
              <span className="bg-gradient-to-r from-brand-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">
                Save your time.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Turn crowded waiting rooms into calm, predictable experiences. Customers scan a
              QR code, track their live digital ticket from anywhere, and walk in right when
              it&apos;s their turn.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Link
                  to={
                    isPlatformAdmin && !businessId
                      ? '/admin'
                      : needsOnboarding
                        ? '/onboarding'
                        : '/dashboard'
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-500 to-violet-500 px-6 py-3 text-sm font-bold text-white shadow-glow transition hover:opacity-95"
                >
                  <span>
                    {isPlatformAdmin && !businessId
                      ? 'Open Platform Admin'
                      : needsOnboarding
                        ? 'Finish Business Setup'
                        : 'Go to Dashboard'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-500 to-violet-500 px-6 py-3 text-sm font-bold text-white shadow-glow transition hover:opacity-95"
                  >
                    <span>Launch Your Business</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15"
                  >
                    Sign In
                  </Link>
                </>
              )}
              <Link
                to="/b/sunrise-dental"
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-slate-300 transition hover:text-white"
              >
                <Smartphone className="h-4 w-4 text-brand-300" />
                Try Demo Queue
              </Link>
            </div>
          </div>

          {/* Interactive-style Mobile Pass Mockup */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-sm rounded-3xl border border-white/15 bg-slate-900/90 p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sunrise Dental • Desk 1
                  </p>
                  <p className="text-sm font-bold text-white">Live Mobile Ticket</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live
                </span>
              </div>

              <div className="my-5 rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 p-5 text-center shadow-glow">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-100">
                  Your Token
                </p>
                <p className="mt-1 font-mono text-4xl font-extrabold tracking-tight text-white">
                  A-004
                </p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <BellRing className="h-3 w-3" />2 guests ahead
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-left">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[11px] text-slate-400">Approx. Wait</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-white">~14 min</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[11px] text-slate-400">Now Serving</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-emerald-300">A-002</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Bento Grid */}
      <section className="space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
              Built for Local Businesses
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
              Clinics, salons, banks & service centers
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Strict tenant isolation • Argon2id security • Automatic midnight rollover
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-soft"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live System Health & Security Strip */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">System Health Check</h2>
                <p className="text-xs text-slate-500">Live API & PostgreSQL telemetry</p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadHealth}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Checking' : 'Refresh'}
            </button>
          </div>

          <div className="mt-5">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                <p className="font-semibold">Backend unreachable</p>
                <p className="mt-0.5 text-xs">{error}</p>
              </div>
            )}

            {health && (
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    API Status
                  </span>
                  <span
                    className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      isHealthy
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isHealthy ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {health.status}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    PostgreSQL
                  </span>
                  <span className="mt-1 block text-sm font-bold text-slate-900">
                    {health.database}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    Environment
                  </span>
                  <span className="mt-1 block font-mono text-xs font-semibold text-slate-800">
                    {health.environment}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5">
                  <span className="block text-[11px] font-medium text-slate-500">Uptime</span>
                  <span className="mt-1 block font-mono text-xs font-semibold text-slate-800">
                    {health.uptimeSeconds}s
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h2 className="text-base font-bold text-slate-900">Enterprise Reliability</h2>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs text-slate-600">
              {[
                'Concurrency-safe PostgreSQL row locks (no duplicate tokens)',
                'Anti-spam QR limits without customer OTP friction',
                'Role-based access for Owners, Managers, Staff & Admins',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <Link
            to="/b/metro-hair"
            className="mt-5 inline-flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <span>Preview Metro Hair Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
