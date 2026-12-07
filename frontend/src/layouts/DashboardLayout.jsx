import {
  BarChart3,
  CreditCard,
  Layers,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const ROLE_STYLES = {
  OWNER: 'bg-brand-50 text-brand-700 border-brand-200',
  MANAGER: 'bg-sky-50 text-sky-700 border-sky-200',
  STAFF: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function DashboardLayout({ children }) {
  const { user, business, role, isPlatformAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/dashboard/console', label: 'Live Queue Desk', icon: Radio },
    { to: '/dashboard/queues', label: 'Services & Queues', icon: Layers },
    { to: '/dashboard/staff', label: 'Staff & Counters', icon: Users },
    ...(role === 'OWNER' || role === 'MANAGER'
      ? [
          { to: '/dashboard/analytics', label: 'Analytics & History', icon: BarChart3 },
          { to: '/dashboard/alerts', label: 'SMS & WhatsApp', icon: MessageSquare },
          { to: '/dashboard/billing', label: 'Billing & Plan', icon: CreditCard },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-sm font-extrabold text-white shadow-sm">
                QL
              </span>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                QueueLess
              </span>
            </Link>

            {business && (
              <div className="hidden items-center gap-2 border-l border-slate-200 pl-4 sm:flex">
                <span className="text-sm font-bold text-slate-800">{business.name}</span>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {business.category}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {isPlatformAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
            {role && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  ROLE_STYLES[role] || ROLE_STYLES.STAFF
                }`}
              >
                {role}
              </span>
            )}
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-slate-900">{user?.name}</p>
              <p className="text-[11px] text-slate-500">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:flex-row lg:gap-6 lg:py-6">
        {/* Mobile compact scrollable nav */}
        <nav className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <nav className="sticky top-20 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-gradient-to-r from-brand-600 to-violet-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
