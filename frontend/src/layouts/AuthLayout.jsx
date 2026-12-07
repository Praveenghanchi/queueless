import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

const HIGHLIGHTS = [
  'Instant QR code check-in with zero app downloads',
  'Real-time customer tracking & waiting area TV display',
  'Concurrency-safe tokens with automatic midnight rollover',
];

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen grid bg-slate-50 lg:grid-cols-12">
      {/* Left Brand Panel (Desktop) */}
      <div className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-violet-600/25 blur-3xl" />

        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-sm font-extrabold text-white shadow-glow">
              QL
            </span>
            <div>
              <span className="block text-xl font-extrabold tracking-tight">QueueLess</span>
              <span className="block text-xs text-slate-400">
                Skip the line. Save your time.
              </span>
            </div>
          </Link>
        </div>

        <div className="relative space-y-6">
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
            Modern queue management for teams that value every minute.
          </h2>
          <ul className="space-y-3 text-sm text-slate-300">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          Multi-tenant isolation • Argon2id authentication • Socket.IO live sync
        </p>
      </div>

      {/* Right Form Area */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <Link
            to="/"
            className="mb-8 flex items-center justify-center gap-2.5 lg:hidden"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-sm font-extrabold text-white shadow-glow">
              QL
            </span>
            <div>
              <span className="block text-xl font-extrabold tracking-tight text-slate-900">
                QueueLess
              </span>
              <span className="block text-xs text-slate-500">
                Skip the line. Save your time.
              </span>
            </div>
          </Link>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-7 shadow-soft sm:p-9">
            <div className="mb-6">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                {title}
              </h1>
              {subtitle && <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
