import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueueSocket } from '../hooks/useQueueSocket';
import { cancelPublicToken, fetchTokenTracking } from '../services/publicService';
import { extractErrorMessage } from '../utils/errors';

const STATUS_META = {
  WAITING: {
    label: 'Waiting in Queue',
    badge: 'bg-sky-100 text-sky-900 border-sky-200',
    banner: 'border-sky-200 bg-sky-50/80 text-sky-900',
    message: 'Relax anywhere nearby. We will alert you right here when it is your turn.',
    step: 1,
  },
  CALLED: {
    label: 'Called — Your Turn!',
    badge: 'bg-amber-400 text-slate-950 border-amber-500 animate-pulse',
    banner: 'border-amber-300 bg-amber-50 text-amber-950 shadow-sm',
    message: 'Your token has been called! Please head to the service counter now.',
    step: 2,
  },
  SERVING: {
    label: 'Currently Being Served',
    badge: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    banner: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    message: 'You are currently being served at the counter.',
    step: 3,
  },
  COMPLETED: {
    label: 'Service Completed',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    banner: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    message: 'Your visit is complete. Thank you for using QueueLess!',
    step: 4,
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-rose-100 text-rose-900 border-rose-200',
    banner: 'border-rose-200 bg-rose-50 text-rose-800',
    message: 'This digital token has been cancelled.',
    step: 0,
  },
  SKIPPED: {
    label: 'Skipped',
    badge: 'bg-slate-200 text-slate-700 border-slate-300',
    banner: 'border-slate-200 bg-slate-100 text-slate-800',
    message: 'Your token was skipped. Please check with staff at the desk.',
    step: 0,
  },
  NO_SHOW: {
    label: 'Marked No-Show',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    banner: 'border-rose-200 bg-rose-50 text-rose-800',
    message: 'You were marked as a no-show. Speak with staff if you still need service.',
    step: 0,
  },
  EXPIRED: {
    label: 'Expired',
    badge: 'bg-slate-200 text-slate-600 border-slate-300',
    banner: 'border-slate-200 bg-slate-100 text-slate-700',
    message: 'This token expired at the end of the day.',
    step: 0,
  },
};

const STEPS = ['Joined', 'Waiting', 'Called', 'Serving', 'Done'];

export default function TrackTokenPage() {
  const { trackingToken } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadTracking = useCallback(async () => {
    try {
      const res = await fetchTokenTracking(trackingToken);
      setData(res);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Token not found'));
    } finally {
      setLoading(false);
    }
  }, [trackingToken]);

  const { connected: socketConnected } = useQueueSocket({
    roomType: trackingToken ? 'tokenTracking' : null,
    roomParams: { trackingToken },
    onResync: loadTracking,
    onEvent: (eventName) => {
      if (
        [
          'queue:updated',
          'token:called',
          'token:completed',
          'wait:updated',
          'queue:paused',
          'queue:resumed',
        ].includes(eventName)
      ) {
        loadTracking();
      }
    },
  });

  useEffect(() => {
    loadTracking();
    if (socketConnected) return undefined;
    const timer = setInterval(loadTracking, 10000);
    return () => clearInterval(timer);
  }, [loadTracking, socketConnected]);

  const handleCancel = async () => {
    setCancelling(true);
    setError(null);
    try {
      await cancelPublicToken(trackingToken);
      setConfirmCancel(false);
      await loadTracking();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel token'));
    } finally {
      setCancelling(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const token = data?.token;
  const meta = STATUS_META[token?.status] || STATUS_META.WAITING;
  const canCancel = token && ['WAITING', 'CALLED'].includes(token.status);

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-xs font-extrabold text-white shadow-sm">
              QL
            </span>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              QueueLess
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                socketConnected
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {socketConnected ? 'Live' : 'Reconnecting'}
            </span>
            <button
              type="button"
              onClick={loadTracking}
              aria-label="Refresh ticket"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-6 sm:py-10 space-y-5">
        {loading && (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-soft">
            Loading your digital pass...
          </div>
        )}

        {error && !data && !loading && (
          <div className="rounded-3xl border border-rose-200 bg-white p-10 text-center shadow-soft">
            <h1 className="text-xl font-bold text-slate-900">Token Not Found</h1>
            <p className="mt-2 text-sm text-rose-600">{error}</p>
          </div>
        )}

        {data && token && (
          <>
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            {/* Apple-Wallet Style Digital Boarding Pass */}
            <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-soft">
              {/* Top Gradient Ticket Header */}
              <div className="relative bg-gradient-to-br from-slate-950 via-brand-900 to-violet-900 px-6 py-7 text-center text-white">
                <p className="text-xs font-bold uppercase tracking-widest text-brand-200">
                  {data.business.name} • {data.queue.name}
                </p>

                <div className="mt-4">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.25em] text-slate-300">
                    Digital Queue Pass
                  </span>
                  <p data-testid="token-code" className="mt-1 font-mono text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
                    {token.tokenCode}
                  </p>
                </div>

                <div className="mt-4">
                  <span
                    data-testid="token-status"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold ${meta.badge}`}
                  >
                    {token.status === 'CALLED' && <BellRing className="h-3.5 w-3.5" />}
                    {token.status === 'COMPLETED' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {meta.label}
                  </span>
                </div>
              </div>

              {/* Perforated Ticket Divider */}
              <div className="relative flex items-center justify-between bg-white px-4">
                <span className="-ml-7 h-6 w-6 rounded-full border border-slate-200 bg-slate-100" />
                <div className="w-full border-t-2 border-dashed border-slate-200 mx-2" />
                <span className="-mr-7 h-6 w-6 rounded-full border border-slate-200 bg-slate-100" />
              </div>

              {/* Ticket Body */}
              <div className="p-6 space-y-5">
                {/* Progress Stepper */}
                {meta.step > 0 && (
                  <div className="grid grid-cols-5 gap-1">
                    {STEPS.map((label, idx) => {
                      const active = idx <= meta.step;
                      return (
                        <div key={label} className="text-center">
                          <div
                            className={`h-1.5 rounded-full transition ${
                              active ? 'bg-brand-600' : 'bg-slate-200'
                            }`}
                          />
                          <span
                            className={`mt-1.5 block text-[10px] font-semibold ${
                              active ? 'text-brand-700' : 'text-slate-400'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className={`rounded-2xl border p-4 text-sm font-medium ${meta.banner}`}>
                  {meta.message}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      Customers Ahead
                    </span>
                    <span className="mt-1.5 block font-mono text-3xl font-extrabold text-slate-900">
                      {token.status === 'WAITING' ? data.positionAhead : 0}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Approx. Wait
                    </span>
                    <span className="mt-1.5 block font-mono text-3xl font-extrabold text-slate-900">
                      {token.status === 'WAITING'
                        ? `~${data.approximateWaitMinutes}m`
                        : '—'}
                    </span>
                    {token.status === 'WAITING' && data.waitBasis && (
                      <span className="mt-0.5 block text-[11px] text-slate-400">
                        {data.waitBasis.activeCounters} counter(s) active
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span>
                    Service: <strong className="text-slate-800">{data.queue.service.name}</strong>
                  </span>
                  <span>
                    Guest: <strong className="text-slate-800">{token.customerName}</strong>
                  </span>
                </div>
              </div>
            </section>

            {/* Now Serving Strip */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Now Serving in {data.queue.name}
              </h2>
              {data.nowServing.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  No token is currently being called or served.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.nowServing.map((item) => (
                    <span
                      key={item.id}
                      className={`rounded-xl px-3.5 py-2 font-mono text-base font-extrabold ${
                        item.status === 'CALLED'
                          ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                          : 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-200'
                      }`}
                    >
                      {item.tokenCode}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Ticket Actions */}
            <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    Tracking link copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-500" />
                    Copy tracking link
                  </>
                )}
              </button>

              {canCancel && !confirmCancel && (
                <button
                  type="button"
                  data-testid="cancel-token-btn"
                  onClick={() => setConfirmCancel(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel My Token
                </button>
              )}

              {canCancel && confirmCancel && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-cancel-btn"
                    disabled={cancelling}
                    onClick={handleCancel}
                    className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700"
                  >
                    Keep
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
