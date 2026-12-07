import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  RefreshCw,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueueSocket } from '../hooks/useQueueSocket';
import { fetchPublicBusiness, joinPublicQueue } from '../services/publicService';
import { extractErrorMessage } from '../utils/errors';

const SESSION_BADGE = {
  OPEN: 'bg-emerald-500/15 text-emerald-700 border-emerald-200',
  PAUSED: 'bg-amber-500/15 text-amber-800 border-amber-200',
  CLOSED: 'bg-slate-200 text-slate-700 border-slate-300',
};

export default function PublicBusinessPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const preselectedQueueId = searchParams.get('queue');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);

  const loadBusiness = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPublicBusiness(slug);
      setData(res);
      const matchingQueue =
        res.queues.find((q) => q.id === preselectedQueueId && q.sessionStatus === 'OPEN') ||
        res.queues.find((q) => q.sessionStatus === 'OPEN') ||
        res.queues[0];
      if (matchingQueue) {
        setSelectedQueueId((prev) => prev || matchingQueue.id);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Business not found'));
    } finally {
      setLoading(false);
    }
  }, [slug, preselectedQueueId]);

  const { connected: socketConnected } = useQueueSocket({
    roomType: slug ? 'publicBusiness' : null,
    roomParams: { slug },
    onResync: loadBusiness,
    onEvent: (eventName, payload) => {
      if (eventName === 'wait:updated' && payload?.queueId) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                queues: prev.queues.map((q) =>
                  q.id === payload.queueId
                    ? {
                        ...q,
                        waitingCount: payload.waitingCount,
                        approximateWaitMinutes: payload.approximateWaitMinutes,
                      }
                    : q,
                ),
              }
            : prev,
        );
      } else if (['queue:paused', 'queue:resumed', 'queue:updated'].includes(eventName)) {
        loadBusiness();
      }
    },
  });

  useEffect(() => {
    loadBusiness();
  }, [loadBusiness]);

  const selectedQueue = data?.queues?.find((q) => q.id === selectedQueueId) || null;

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!selectedQueueId) return;

    setJoining(true);
    setJoinError(null);
    try {
      const res = await joinPublicQueue(slug, selectedQueueId, {
        customerName,
        customerPhone,
        notes,
      });
      navigate(`/track/${res.token.trackingToken}`, { replace: false });
    } catch (err) {
      setJoinError(extractErrorMessage(err, 'Unable to join queue'));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-xs font-extrabold text-white shadow-sm">
              QL
            </span>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              QueueLess
            </span>
          </Link>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              socketConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            {socketConnected ? 'Live Check-In' : 'No app required'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10 space-y-6">
        {loading && (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-soft">
            Loading live queues...
          </div>
        )}

        {error && !loading && (
          <div className="rounded-3xl border border-rose-200 bg-white p-10 text-center shadow-soft">
            <h1 className="text-xl font-bold text-slate-900">Business Unavailable</h1>
            <p className="mt-2 text-sm text-rose-600">{error}</p>
          </div>
        )}

        {data && !loading && (
          <>
            {/* Business Hero Card */}
            <section className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-soft sm:p-8">
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-600/35 blur-3xl" />
              <div className="relative space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  {data.business.category}
                </span>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {data.business.name}
                </h1>
                {data.business.address && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-slate-300">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    {data.business.address}
                  </p>
                )}
              </div>
            </section>

            {/* Queue Selection Cards */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Select a Service Queue
                </h2>
                <button
                  type="button"
                  onClick={loadBusiness}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>

              {data.queues.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
                  This business has not opened any queues yet.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.queues.map((q) => {
                    const isSelected = q.id === selectedQueueId;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setSelectedQueueId(q.id)}
                        className={`group relative rounded-2xl border p-4 text-left transition ${
                          isSelected
                            ? 'border-brand-600 bg-white ring-2 ring-brand-500/20 shadow-soft'
                            : 'border-slate-200/90 bg-white hover:border-slate-300 shadow-sm'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-xs font-bold text-brand-700">
                                {q.service.tokenPrefix}
                              </span>
                              <p className="font-bold text-slate-900">{q.name}</p>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">{q.service.name}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                SESSION_BADGE[q.sessionStatus] || SESSION_BADGE.OPEN
                              }`}
                            >
                              {q.sessionStatus}
                            </span>
                            {isSelected && (
                              <CheckCircle2 className="h-4 w-4 text-brand-600" />
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <Users className="h-3.5 w-3.5 text-slate-400" />
                            <strong className="text-slate-900">{q.waitingCount}</strong>{' '}
                            waiting
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            <strong className="text-slate-900">
                              ~{q.approximateWaitMinutes} min
                            </strong>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Join Queue Form */}
            {selectedQueue && (
              <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Join {selectedQueue.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selectedQueue.service.name} • Approx. ~
                      {selectedQueue.approximateWaitMinutes} min wait
                    </p>
                  </div>
                  <span className="rounded-xl bg-slate-100 px-3 py-1 font-mono text-xs font-bold text-slate-700">
                    {selectedQueue.service.tokenPrefix}-XXX
                  </span>
                </div>

                {!data.business.allowPublicJoin ? (
                  <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    Online queue joining is currently disabled. Please check with staff at
                    the front desk.
                  </div>
                ) : selectedQueue.sessionStatus !== 'OPEN' ? (
                  <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    This queue is currently <strong>{selectedQueue.sessionStatus}</strong>.
                  </div>
                ) : (
                  <form data-testid="join-queue-form" onSubmit={handleJoin} className="mt-5 space-y-4">
                    {joinError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        {joinError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="customerName"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                      >
                        Your name
                      </label>
                      <div className="relative mt-1.5">
                        <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <input
                          id="customerName"
                          name="customerName"
                          data-testid="join-name-input"
                          autoComplete="name"
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Alex Morgan"
                          className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="customerPhone"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                      >
                        Phone number{' '}
                        {!data.business.requirePhone && (
                          <span className="font-normal normal-case text-slate-400">
                            (optional)
                          </span>
                        )}
                      </label>
                      <div className="relative mt-1.5">
                        <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <input
                          id="customerPhone"
                          name="customerPhone"
                          data-testid="join-phone-input"
                          autoComplete="tel"
                          type="tel"
                          required={data.business.requirePhone}
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+1 555 010 2233"
                          className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="notes"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                      >
                        Notes{' '}
                        <span className="font-normal normal-case text-slate-400">
                          (optional)
                        </span>
                      </label>
                      <input
                        id="notes"
                        name="notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Any quick details for staff"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>

                    <button
                      type="submit"
                      data-testid="join-queue-submit"
                      disabled={joining}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-5 py-3.5 text-sm font-bold text-white shadow-glow transition hover:opacity-95 disabled:opacity-60"
                    >
                      <span>
                        {joining ? 'Generating your token...' : 'Get My Digital Token'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
