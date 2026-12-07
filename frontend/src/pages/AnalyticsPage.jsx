import { BarChart3, CheckCircle2, Clock, Hourglass, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import {
  fetchAnalyticsOverview,
  fetchTokenHistory,
} from '../services/analyticsService';
import { extractErrorMessage } from '../utils/errors';

const STATUS_OPTIONS = [
  '',
  'WAITING',
  'CALLED',
  'SERVING',
  'COMPLETED',
  'SKIPPED',
  'CANCELLED',
  'EXPIRED',
  'NO_SHOW',
];

export default function AnalyticsPage() {
  const [days, setDays] = useState(7);
  const [overview, setOverview] = useState(null);
  const [history, setHistory] = useState([]);
  const [queueFilter, setQueueFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, histRes] = await Promise.all([
        fetchAnalyticsOverview(days),
        fetchTokenHistory({
          queueId: queueFilter || undefined,
          status: statusFilter || undefined,
          limit: 50,
        }),
      ]);
      setOverview(ovRes);
      setHistory(histRes.history);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load analytics'));
    } finally {
      setLoading(false);
    }
  }, [days, queueFilter, statusFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const summary = overview?.summary;
  const maxDayTotal = Math.max(
    1,
    ...(overview?.dailyTrend || []).map((d) => d.total),
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  Smart Wait & Insights
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  Queue Analytics & Token History
                </h1>
              </div>
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                { label: 'Today', value: 1 },
                { label: '7 Days', value: 7 },
                { label: '30 Days', value: 30 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDays(opt.value)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    days === opt.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Total Tokens</p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Ticket className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {loading ? '—' : summary?.totalTokens ?? 0}
            </p>
            {summary && (
              <p className="mt-1 text-xs text-slate-500">
                {summary.publicCount} QR • {summary.manualCount} Walk-in
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Completion Rate</p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {loading ? '—' : `${summary?.completionRate ?? 0}%`}
            </p>
            {summary && (
              <p className="mt-1 text-xs text-slate-500">
                {summary.completedCount} completed
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Avg Wait Time</p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Hourglass className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {loading
                ? '—'
                : summary?.avgWaitMinutes !== null
                  ? `${summary.avgWaitMinutes}m`
                  : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Join to call/service</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Avg Service Duration</p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {loading
                ? '—'
                : summary?.avgServiceMinutes !== null
                  ? `${summary.avgServiceMinutes}m`
                  : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Start to complete</p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Daily Trend */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Daily Token Volume</h2>
            <p className="text-xs text-slate-500">
              Total issued vs completed tokens across selected window
            </p>

            <div className="mt-5 space-y-3">
              {(overview?.dailyTrend || []).slice(-10).map((day) => {
                const totalWidth = Math.round((day.total / maxDayTotal) * 100);
                const compWidth = Math.round((day.completed / maxDayTotal) * 100);
                return (
                  <div key={day.date} className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="font-mono font-semibold">{day.date}</span>
                      <span className="font-medium">
                        {day.completed}/{day.total} completed
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="relative h-full rounded-full bg-brand-200 transition-all"
                        style={{ width: `${totalWidth}%` }}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-600 to-violet-600"
                          style={{
                            width:
                              totalWidth > 0
                                ? `${Math.round((compWidth / totalWidth) * 100)}%`
                                : '0%',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Queue Breakdown + Live Smart Wait */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Queue Performance & Live Smart Wait
            </h2>
            <p className="text-xs text-slate-500">
              Estimated wait factors in ahead count, historical duration, and active counters
            </p>

            <div className="mt-4 space-y-3">
              {(overview?.queueBreakdown || []).length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No queues configured yet.
                </p>
              ) : (
                overview.queueBreakdown.map((q) => (
                  <div
                    key={q.queueId}
                    className="rounded-xl border border-slate-200 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{q.queueName}</p>
                        <p className="text-xs text-slate-500">
                          {q.serviceName} ({q.tokenPrefix}) • {q.totalTokens} tokens
                        </p>
                      </div>
                      {q.liveSmartWait && (
                        <div className="text-right">
                          <span className="inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                            ~{q.liveSmartWait.approximateWaitMinutes} min wait
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {q.liveSmartWait.customersAhead} waiting •{' '}
                            {q.liveSmartWait.activeCounters} counter(s)
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-4 text-xs text-slate-600">
                      <span>
                        Avg wait:{' '}
                        <strong>
                          {q.avgWaitMinutes !== null ? `${q.avgWaitMinutes}m` : '—'}
                        </strong>
                      </span>
                      <span>
                        Avg service:{' '}
                        <strong>
                          {q.avgServiceMinutes !== null ? `${q.avgServiceMinutes}m` : '—'}
                        </strong>{' '}
                        (target {q.configuredDuration}m)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Historical Token Ledger */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Token History Log</h2>
              <p className="text-xs text-slate-500">
                Immutable token audit history across sessions
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                id="history-queue-filter"
                name="queueFilter"
                aria-label="Filter history by queue"
                value={queueFilter}
                onChange={(e) => setQueueFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
              >
                <option value="">All Queues</option>
                {(overview?.queueBreakdown || []).map((q) => (
                  <option key={q.queueId} value={q.queueId}>
                    {q.queueName}
                  </option>
                ))}
              </select>

              <select
                id="history-status-filter"
                name="statusFilter"
                aria-label="Filter history by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st || 'ALL'} value={st}>
                    {st || 'All Statuses'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {history.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
              No matching tokens found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Token</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Queue</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Wait</th>
                    <th className="py-2.5">Service</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                        {item.sessionDate}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-extrabold text-slate-900">
                        {item.tokenCode}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-slate-800">
                        {item.customerName}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {item.queueName}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">
                        {item.waitMinutes !== null ? `${item.waitMinutes}m` : '—'}
                      </td>
                      <td className="py-2.5 font-mono text-xs text-slate-600">
                        {item.serviceMinutes !== null ? `${item.serviceMinutes}m` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
