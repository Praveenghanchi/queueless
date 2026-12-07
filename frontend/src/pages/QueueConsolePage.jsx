import {
  BellRing,
  CheckCircle2,
  Megaphone,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  SkipForward,
  Square,
  Tv,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QrCodeModal from '../components/QrCodeModal';
import { useQueueSocket } from '../hooks/useQueueSocket';
import DashboardLayout from '../layouts/DashboardLayout';
import {
  callNextInQueue,
  fetchQueueSession,
  fetchQueues,
  issueQueueToken,
  performTokenAction,
  updateQueueSessionStatus,
} from '../services/queueService';
import { fetchMyAssignedQueues } from '../services/staffService';
import { extractErrorMessage } from '../utils/errors';

const SESSION_BADGE = {
  OPEN: 'bg-emerald-100 text-emerald-800',
  PAUSED: 'bg-amber-100 text-amber-800',
  CLOSED: 'bg-slate-200 text-slate-700',
};

export default function QueueConsolePage() {
  const [queues, setQueues] = useState([]);
  const [assignedQueueIds, setAssignedQueueIds] = useState(new Set());
  const [onlyAssigned, setOnlyAssigned] = useState(false);

  const [selectedQueueId, setSelectedQueueId] = useState(null);
  const [sessionDetails, setSessionDetails] = useState(null);

  const [loadingQueues, setLoadingQueues] = useState(true);
  const [busyAction, setBusyAction] = useState(null);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [historyTab, setHistoryTab] = useState('WAITING');
  const [walkIn, setWalkIn] = useState({ customerName: '', customerPhone: '', notes: '' });
  const [qrOpen, setQrOpen] = useState(false);

  const loadQueues = useCallback(async () => {
    try {
      const [qRes, myRes] = await Promise.all([fetchQueues(), fetchMyAssignedQueues()]);
      const assignedIds = new Set(myRes.assignments.map((a) => a.queue.id));
      setAssignedQueueIds(assignedIds);
      setQueues(qRes.queues);

      setSelectedQueueId((prev) => {
        if (prev && qRes.queues.some((q) => q.id === prev)) return prev;
        const firstAssigned = qRes.queues.find((q) => assignedIds.has(q.id));
        return firstAssigned?.id || qRes.queues[0]?.id || null;
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load queues'));
    } finally {
      setLoadingQueues(false);
    }
  }, []);

  const loadSession = useCallback(async (queueId) => {
    if (!queueId) {
      setSessionDetails(null);
      return;
    }
    try {
      const data = await fetchQueueSession(queueId);
      setSessionDetails(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load queue session'));
    }
  }, []);

  const resyncConsole = useCallback(() => {
    loadQueues();
    if (selectedQueueId) {
      loadSession(selectedQueueId);
    }
  }, [loadQueues, loadSession, selectedQueueId]);

  const { connected: socketConnected } = useQueueSocket({
    roomType: selectedQueueId ? 'staffQueue' : 'business',
    roomParams: selectedQueueId ? { queueId: selectedQueueId } : undefined,
    onResync: resyncConsole,
    onEvent: (eventName) => {
      if (eventName === 'queue:updated') {
        resyncConsole();
      }
    },
  });

  useEffect(() => {
    loadQueues();
  }, [loadQueues]);

  useEffect(() => {
    if (!selectedQueueId) return undefined;
    loadSession(selectedQueueId);
    if (socketConnected) return undefined;
    const fallbackPoll = setInterval(() => loadSession(selectedQueueId), 10000);
    return () => clearInterval(fallbackPoll);
  }, [selectedQueueId, loadSession, socketConnected]);

  const visibleQueues = useMemo(() => {
    if (!onlyAssigned || assignedQueueIds.size === 0) return queues;
    return queues.filter((q) => assignedQueueIds.has(q.id));
  }, [queues, onlyAssigned, assignedQueueIds]);

  const tokens = sessionDetails?.tokens || [];
  const waitingTokens = tokens.filter((t) => t.status === 'WAITING');
  const calledTokens = tokens.filter((t) => t.status === 'CALLED');
  const servingTokens = tokens.filter((t) => t.status === 'SERVING');
  const skippedTokens = tokens.filter((t) => ['SKIPPED', 'NO_SHOW'].includes(t.status));
  const completedTokens = tokens.filter((t) =>
    ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(t.status),
  );

  const nextWaitingToken = waitingTokens[0] || null;
  const sessionStatus = sessionDetails?.session?.status || 'OPEN';

  const runAction = async (key, fn, successMsg) => {
    setBusyAction(key);
    setError(null);
    setFeedback(null);
    try {
      const res = await fn();
      if (typeof successMsg === 'function') {
        setFeedback(successMsg(res));
      } else if (successMsg) {
        setFeedback(successMsg);
      }
      await Promise.all([loadQueues(), loadSession(selectedQueueId)]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Action failed'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCallNext = () =>
    runAction(
      'call-next',
      () => callNextInQueue(selectedQueueId),
      (res) => `Called ${res.token.tokenCode} (${res.token.customerName}).`,
    );

  const handleTokenAction = (tokenId, action, label) =>
    runAction(
      `${tokenId}-${action}`,
      () => performTokenAction(tokenId, action),
      (res) => `${res.token.tokenCode} updated (${label}).`,
    );

  const handleSessionStatus = (status) =>
    runAction(
      `session-${status}`,
      () => updateQueueSessionStatus(selectedQueueId, status),
      `Queue marked ${status}.`,
    );

  const handleWalkIn = async (e) => {
    e.preventDefault();
    if (!selectedQueueId) return;
    await runAction(
      'walk-in',
      async () => {
        const res = await issueQueueToken(selectedQueueId, walkIn);
        setWalkIn({ customerName: '', customerPhone: '', notes: '' });
        return res;
      },
      (res) => `Walk-in token ${res.token.tokenCode} issued.`,
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  Live Queue Desk
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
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
              </div>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                Call & Serve Customers
              </h1>
            </div>

            {assignedQueueIds.size > 0 && (
              <button
                type="button"
                data-testid="toggle-assigned-queues-btn"
                onClick={() => setOnlyAssigned((p) => !p)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  onlyAssigned
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {onlyAssigned ? 'Showing My Assigned Queues' : 'Filter: My Assigned Queues'}
              </button>
            )}
          </div>

          {/* Queue Selector Tabs */}
          <div className="mt-5 flex flex-wrap gap-2">
            {loadingQueues ? (
              <span className="text-sm text-slate-500">Loading queues...</span>
            ) : visibleQueues.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                No queues found.{' '}
                <Link
                  to="/dashboard/queues"
                  className="font-semibold text-brand-600 underline"
                >
                  Create a service & queue
                </Link>{' '}
                first.
              </div>
            ) : (
              visibleQueues.map((q) => {
                const isSelected = q.id === selectedQueueId;
                const isMine = assignedQueueIds.has(q.id);
                return (
                  <button
                    key={q.id}
                    type="button"
                    data-testid={`queue-tab-${q.id}`}
                    onClick={() => setSelectedQueueId(q.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                      isSelected
                        ? 'border-brand-600 bg-gradient-to-r from-brand-600 to-violet-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{q.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {q.todaySession?.tokenCounts?.WAITING ?? 0}
                    </span>
                    {isMine && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-emerald-400/25 text-white'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Assigned
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {feedback}
          </div>
        )}

        {selectedQueueId && sessionDetails && (
          <>
            {/* Primary Queue Command Bar */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {sessionDetails.queue.name}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        SESSION_BADGE[sessionStatus]
                      }`}
                    >
                      {sessionStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {sessionDetails.queue.service.name} • Waiting: {waitingTokens.length} •
                    Called: {calledTokens.length} • Serving: {servingTokens.length}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Join QR
                  </button>
                  <Link
                    to={`/display/${selectedQueueId}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    TV Mode
                  </Link>

                  {sessionStatus === 'OPEN' ? (
                    <button
                      type="button"
                      data-testid="hold-queue-btn"
                      disabled={busyAction !== null}
                      onClick={() => handleSessionStatus('PAUSED')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Hold / Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="resume-queue-btn"
                      disabled={busyAction !== null}
                      onClick={() => handleSessionStatus('OPEN')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Resume Queue
                    </button>
                  )}

                  {sessionStatus !== 'CLOSED' && (
                    <button
                      type="button"
                      data-testid="close-queue-btn"
                      disabled={busyAction !== null}
                      onClick={() => handleSessionStatus('CLOSED')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Close
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="call-next-btn"
                    disabled={
                      busyAction !== null || sessionStatus !== 'OPEN' || !nextWaitingToken
                    }
                    onClick={handleCallNext}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-glow transition hover:opacity-95 disabled:opacity-50 disabled:shadow-none"
                  >
                    <Megaphone className="h-4 w-4" />
                    <span>
                      {busyAction === 'call-next'
                        ? 'Calling...'
                        : nextWaitingToken
                          ? `Call Next (${nextWaitingToken.tokenCode})`
                          : 'No One Waiting'}
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Active Desk Spotlight Cards */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-amber-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700">
                    Called Tokens ({calledTokens.length})
                  </h3>
                </div>
                {calledTokens.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    No tokens currently called. Click &ldquo;Call Next&rdquo; to summon the
                    next customer.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {calledTokens.map((tok) => (
                      <div
                        key={tok.id}
                        className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-2xl font-extrabold text-slate-900">
                              {tok.tokenCode}
                            </span>
                            <p className="text-sm font-bold text-slate-800">
                              {tok.customerName}
                            </p>
                            {tok.customerPhone && (
                              <p className="text-xs text-slate-500">{tok.customerPhone}</p>
                            )}
                          </div>
                          {tok.assignedStaff?.user?.name && (
                            <span className="rounded-lg border border-amber-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {tok.assignedStaff.user.name}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            data-testid={`start-service-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() => handleTokenAction(tok.id, 'start', 'Serving')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Start Service
                          </button>
                          <button
                            type="button"
                            data-testid={`recall-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() => handleTokenAction(tok.id, 'recall', 'Recalled')}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                          >
                            <BellRing className="h-3.5 w-3.5" />
                            Recall
                          </button>
                          <button
                            type="button"
                            data-testid={`skip-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() => handleTokenAction(tok.id, 'skip', 'Skipped')}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                            Skip
                          </button>
                          <button
                            type="button"
                            data-testid={`no-show-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() => handleTokenAction(tok.id, 'no-show', 'No-Show')}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            No-Show
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    Currently Serving ({servingTokens.length})
                  </h3>
                </div>
                {servingTokens.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    No customers currently being served at a counter.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {servingTokens.map((tok) => (
                      <div
                        key={tok.id}
                        className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-2xl font-extrabold text-slate-900">
                              {tok.tokenCode}
                            </span>
                            <p className="text-sm font-bold text-slate-800">
                              {tok.customerName}
                            </p>
                            {tok.customerPhone && (
                              <p className="text-xs text-slate-500">{tok.customerPhone}</p>
                            )}
                          </div>
                          {tok.assignedStaff?.user?.name && (
                            <span className="rounded-lg border border-indigo-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {tok.assignedStaff.user.name}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            data-testid={`complete-service-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() => handleTokenAction(tok.id, 'complete', 'Completed')}
                            className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-brand-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete Service
                          </button>
                          <button
                            type="button"
                            data-testid={`requeue-btn-${tok.tokenCode}`}
                            disabled={busyAction !== null}
                            onClick={() =>
                              handleTokenAction(tok.id, 'requeue', 'Returned to Waiting')
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Hold / Re-queue
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Manual Walk-In Token Issuance */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Issue Manual Walk-In Token
              </h3>
              <form data-testid="walkin-form" onSubmit={handleWalkIn} className="mt-3 grid gap-3 sm:grid-cols-4">
                <input
                  id="walkin-name"
                  name="customerName"
                  data-testid="walkin-name-input"
                  aria-label="Walk-in customer name"
                  autoComplete="name"
                  type="text"
                  required
                  placeholder="Walk-in customer name"
                  value={walkIn.customerName}
                  onChange={(e) =>
                    setWalkIn((p) => ({ ...p, customerName: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <input
                  id="walkin-phone"
                  name="customerPhone"
                  data-testid="walkin-phone-input"
                  aria-label="Walk-in phone number"
                  autoComplete="tel"
                  type="tel"
                  placeholder="Phone (optional)"
                  value={walkIn.customerPhone}
                  onChange={(e) =>
                    setWalkIn((p) => ({ ...p, customerPhone: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <input
                  id="walkin-notes"
                  name="notes"
                  aria-label="Walk-in notes"
                  autoComplete="off"
                  type="text"
                  placeholder="Notes (optional)"
                  value={walkIn.notes}
                  onChange={(e) => setWalkIn((p) => ({ ...p, notes: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="submit"
                  data-testid="walkin-submit-btn"
                  disabled={busyAction !== null || sessionStatus !== 'OPEN'}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {busyAction === 'walk-in' ? 'Issuing...' : 'Add Walk-In'}
                </button>
              </form>
            </section>

            {/* Token Queue Tabs */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                {[
                  { id: 'WAITING', label: `Waiting (${waitingTokens.length})` },
                  { id: 'SKIPPED', label: `Skipped / No-Show (${skippedTokens.length})` },
                  { id: 'HISTORY', label: `Completed / Closed (${completedTokens.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryTab(tab.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      historyTab === tab.id
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {(() => {
                const list =
                  historyTab === 'WAITING'
                    ? waitingTokens
                    : historyTab === 'SKIPPED'
                      ? skippedTokens
                      : completedTokens;

                if (list.length === 0) {
                  return (
                    <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                      No tokens in this view.
                    </p>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 pr-4">Token</th>
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Phone</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {list.map((tok) => (
                          <tr key={tok.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4 font-mono font-extrabold text-slate-900">
                              <Link
                                to={`/track/${tok.trackingToken}`}
                                target="_blank"
                                className="text-brand-600 hover:underline"
                              >
                                {tok.tokenCode}
                              </Link>
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-slate-900">{tok.customerName}</p>
                              {tok.notes && (
                                <p className="text-xs text-slate-500">{tok.notes}</p>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {tok.customerPhone || '—'}
                            </td>
                            <td className="py-3 pr-4">
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                                {tok.status}
                              </span>
                            </td>
                            <td className="py-3 text-right space-x-1.5">
                              {tok.status === 'WAITING' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => handleTokenAction(tok.id, 'start', 'Serving')}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                                  >
                                    Start
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => handleTokenAction(tok.id, 'skip', 'Skipped')}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    Skip
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                      handleTokenAction(tok.id, 'cancel', 'Cancelled')
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Cancel
                                  </button>
                                </>
                              )}
                              {['SKIPPED', 'NO_SHOW'].includes(tok.status) && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => handleTokenAction(tok.id, 'recall', 'Recalled')}
                                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-white hover:bg-amber-600"
                                  >
                                    Recall
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                      handleTokenAction(tok.id, 'requeue', 'Returned to Waiting')
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    Re-queue
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </section>
          </>
        )}
      </div>

      <QrCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        queueId={selectedQueueId}
        target="join"
        title={`Join QR: ${sessionDetails?.queue?.name || ''}`}
      />
    </DashboardLayout>
  );
}
