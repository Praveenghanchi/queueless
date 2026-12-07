import { LogOut, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  fetchAllBusinesses,
  fetchAllUsers,
  fetchPlatformAuditLogs,
  fetchPlatformOverview,
  toggleBusinessStatus,
} from '../services/adminService';
import { extractErrorMessage } from '../utils/errors';

export default function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('businesses');
  const [overview, setOverview] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, biz, usr, logs] = await Promise.all([
        fetchPlatformOverview(),
        fetchAllBusinesses(),
        fetchAllUsers(),
        fetchPlatformAuditLogs({ action: actionFilter || undefined, limit: 60 }),
      ]);
      setOverview(ov);
      setBusinesses(biz.businesses);
      setUsers(usr.users);
      setAuditLogs(logs.auditLogs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform admin data'));
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleBusiness = async (biz) => {
    setError(null);
    try {
      await toggleBusinessStatus(biz.id, !biz.isActive);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update business status'));
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-sm font-extrabold text-white">
                QL
              </span>
              <span className="text-lg font-extrabold">QueueLess</span>
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Platform Admin
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-300 sm:inline">{user?.email}</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: 'Businesses',
              value: overview
                ? `${overview.activeBusinesses}/${overview.totalBusinesses}`
                : '—',
            },
            { label: 'Total Users', value: overview?.totalUsers ?? '—' },
            { label: 'Active Sessions', value: overview?.activeSessions ?? '—' },
            { label: 'Tokens Today', value: overview?.tokensToday ?? '—' },
            { label: 'All-Time Tokens', value: overview?.totalTokens ?? '—' },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
            >
              <p className="text-xs font-semibold text-slate-500">{card.label}</p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">
                {loading ? '—' : card.value}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex gap-2">
              {[
                { id: 'businesses', label: `Businesses (${businesses.length})` },
                { id: 'users', label: `Users (${users.length})` },
                { id: 'audit', label: `Audit Logs (${auditLogs.length})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    tab === item.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'audit' && (
              <input
                aria-label="Filter audit logs by action"
                type="text"
                placeholder="Filter action (e.g. TOKEN_)"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
            )}
          </div>

          {tab === 'businesses' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Business</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Members</th>
                    <th className="py-2.5 pr-4">Queues</th>
                    <th className="py-2.5 pr-4">Tokens</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businesses.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-slate-900">{b.name}</p>
                        <p className="font-mono text-xs text-slate-500">/b/{b.slug}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">{b.category}</td>
                      <td className="py-3 pr-4 font-mono text-xs">{b._count.members}</td>
                      <td className="py-3 pr-4 font-mono text-xs">{b._count.queues}</td>
                      <td className="py-3 pr-4 font-mono text-xs">{b._count.tokens}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            b.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {b.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleBusiness(b)}
                          className="rounded-xl border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {b.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Role / Tenant</th>
                    <th className="py-2.5">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {u.name}{' '}
                        {u.isPlatformAdmin && (
                          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            ADMIN
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">{u.email}</td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {u.businessMembers.length === 0
                          ? '—'
                          : u.businessMembers
                              .map((m) => `${m.business.name} (${m.role})`)
                              .join(', ')}
                      </td>
                      <td className="py-3 text-xs text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Business</th>
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 text-xs text-slate-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs font-bold text-slate-800">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {log.business?.name || 'Platform'}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {log.actorUser?.email || 'System / Public'}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">{log.entityType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
