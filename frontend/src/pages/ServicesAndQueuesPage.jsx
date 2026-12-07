import { Eye, Layers, Plus, QrCode, Tv } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QrCodeModal from '../components/QrCodeModal';
import { useQueueSocket } from '../hooks/useQueueSocket';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import {
  createQueue,
  createService,
  fetchQueueSession,
  fetchQueues,
  fetchServices,
  issueQueueToken,
  updateQueueSessionStatus,
  updateService,
} from '../services/queueService';
import { extractErrorMessage } from '../utils/errors';

const SESSION_BADGE = {
  OPEN: 'bg-emerald-100 text-emerald-800',
  PAUSED: 'bg-amber-100 text-amber-800',
  CLOSED: 'bg-slate-200 text-slate-700',
};

const TOKEN_BADGE = {
  WAITING: 'bg-sky-100 text-sky-800',
  CALLED: 'bg-amber-100 text-amber-800',
  SERVING: 'bg-indigo-100 text-indigo-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  SKIPPED: 'bg-slate-100 text-slate-700',
  CANCELLED: 'bg-rose-100 text-rose-700',
  EXPIRED: 'bg-slate-200 text-slate-600',
  NO_SHOW: 'bg-rose-100 text-rose-800',
};

export default function ServicesAndQueuesPage() {
  const { role } = useAuth();
  const canConfigure = role === 'OWNER' || role === 'MANAGER';

  const [services, setServices] = useState([]);
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [serviceForm, setServiceForm] = useState({
    name: '',
    tokenPrefix: 'A',
    estimatedDuration: '10',
    description: '',
  });
  const [creatingService, setCreatingService] = useState(false);

  const [queueForm, setQueueForm] = useState({
    name: '',
    serviceId: '',
    maxCapacity: '',
  });
  const [creatingQueue, setCreatingQueue] = useState(false);

  const [selectedQueueId, setSelectedQueueId] = useState(null);
  const [sessionDetails, setSessionDetails] = useState(null);
  const [loadingSession, setLoadingSession] = useState(false);

  const [tokenForm, setTokenForm] = useState({
    customerName: '',
    customerPhone: '',
    notes: '',
  });
  const [issuingToken, setIssuingToken] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [qrModal, setQrModal] = useState({
    open: false,
    queueId: null,
    target: 'join',
    title: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [srvRes, qRes] = await Promise.all([fetchServices(), fetchQueues()]);
      setServices(srvRes.services);
      setQueues(qRes.queues);

      const firstActiveService = srvRes.services.find((s) => s.isActive);
      setQueueForm((prev) => ({
        ...prev,
        serviceId: prev.serviceId || firstActiveService?.id || '',
      }));

      setSelectedQueueId((prev) => prev || qRes.queues[0]?.id || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load services and queues'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSelectedSession = useCallback(async (queueId) => {
    if (!queueId) {
      setSessionDetails(null);
      return;
    }
    setLoadingSession(true);
    try {
      const details = await fetchQueueSession(queueId);
      setSessionDetails(details);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load queue session'));
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedQueueId) {
      loadSelectedSession(selectedQueueId);
    }
  }, [selectedQueueId, loadSelectedSession]);

  const resyncAll = useCallback(() => {
    loadData();
    if (selectedQueueId) {
      loadSelectedSession(selectedQueueId);
    }
  }, [loadData, loadSelectedSession, selectedQueueId]);

  useQueueSocket({
    roomType: 'business',
    onResync: resyncAll,
    onEvent: (eventName) => {
      if (eventName === 'queue:updated') {
        resyncAll();
      }
    },
  });

  const handleCreateService = async (e) => {
    e.preventDefault();
    setCreatingService(true);
    setError(null);
    setFeedback(null);
    try {
      const { service } = await createService({
        name: serviceForm.name,
        tokenPrefix: serviceForm.tokenPrefix,
        estimatedDuration: Number(serviceForm.estimatedDuration),
        description: serviceForm.description,
      });
      setServiceForm({ name: '', tokenPrefix: 'A', estimatedDuration: '10', description: '' });
      setQueueForm((prev) => ({ ...prev, serviceId: prev.serviceId || service.id }));
      setFeedback(`Service "${service.name}" created with prefix ${service.tokenPrefix}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create service'));
    } finally {
      setCreatingService(false);
    }
  };

  const handleToggleService = async (service) => {
    setError(null);
    try {
      await updateService(service.id, { isActive: !service.isActive });
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update service'));
    }
  };

  const handleCreateQueue = async (e) => {
    e.preventDefault();
    setCreatingQueue(true);
    setError(null);
    setFeedback(null);
    try {
      const { queue } = await createQueue({
        name: queueForm.name,
        serviceId: queueForm.serviceId,
        maxCapacity: queueForm.maxCapacity ? Number(queueForm.maxCapacity) : null,
      });
      setQueueForm((prev) => ({ ...prev, name: '', maxCapacity: '' }));
      setSelectedQueueId(queue.id);
      setFeedback(`Queue "${queue.name}" created and today's session is OPEN.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create queue'));
    } finally {
      setCreatingQueue(false);
    }
  };

  const handleSessionStatus = async (queueId, status) => {
    setError(null);
    setFeedback(null);
    try {
      await updateQueueSessionStatus(queueId, status);
      setFeedback(`Queue session marked ${status}.`);
      await Promise.all([loadData(), loadSelectedSession(queueId)]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update session status'));
    }
  };

  const handleIssueToken = async (e) => {
    e.preventDefault();
    if (!selectedQueueId) return;
    setIssuingToken(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await issueQueueToken(selectedQueueId, tokenForm);
      setTokenForm({ customerName: '', customerPhone: '', notes: '' });
      setFeedback(`Issued token ${res.token.tokenCode} for ${res.token.customerName}.`);
      await Promise.all([loadData(), loadSelectedSession(selectedQueueId)]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to issue token'));
    } finally {
      setIssuingToken(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Layers className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Queue Configuration
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                Services, Queues & Daily Sessions
              </h1>
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Define service prefixes, manage daily queues with automatic midnight rollover,
            generate QR codes, and launch TV displays.
          </p>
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

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Services Panel */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Services</h2>
              <p className="text-xs text-slate-500">
                Each service sets the token prefix (e.g. A-001) and estimated service time.
              </p>
            </div>

            {canConfigure && (
              <form onSubmit={handleCreateService} className="grid gap-3 sm:grid-cols-3">
                <input
                  id="service-name"
                  name="serviceName"
                  aria-label="Service name"
                  type="text"
                  required
                  placeholder="Service name (e.g. General Checkup)"
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm((p) => ({ ...p, name: e.target.value }))}
                  className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <input
                  id="service-prefix"
                  name="tokenPrefix"
                  aria-label="Token prefix"
                  type="text"
                  required
                  maxLength={6}
                  placeholder="Prefix (A)"
                  value={serviceForm.tokenPrefix}
                  onChange={(e) =>
                    setServiceForm((p) => ({
                      ...p,
                      tokenPrefix: e.target.value.toUpperCase(),
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <input
                  id="service-duration"
                  name="estimatedDuration"
                  aria-label="Estimated duration in minutes"
                  type="number"
                  min={1}
                  max={480}
                  required
                  placeholder="Mins"
                  value={serviceForm.estimatedDuration}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, estimatedDuration: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="submit"
                  disabled={creatingService}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {creatingService ? 'Adding...' : 'Add'}
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {loading && services.length === 0 ? (
                <p className="text-sm text-slate-500">Loading services...</p>
              ) : services.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No services yet. Add your first service above.
                </p>
              ) : (
                services.map((srv) => (
                  <div
                    key={srv.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-xs font-extrabold text-brand-700">
                          {srv.tokenPrefix}-001
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {srv.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        ~{srv.estimatedDuration} min avg • {srv._count?.queues || 0} queue(s)
                      </p>
                    </div>
                    {canConfigure && (
                      <button
                        type="button"
                        onClick={() => handleToggleService(srv)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                          srv.isActive
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {srv.isActive ? 'Active' : 'Inactive'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Queues Panel */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Queues</h2>
              <p className="text-xs text-slate-500">
                Daily sessions auto-rollover at midnight in your business timezone.
              </p>
            </div>

            {canConfigure && (
              <form onSubmit={handleCreateQueue} className="grid gap-3 sm:grid-cols-3">
                <input
                  id="queue-name"
                  name="queueName"
                  aria-label="Queue name"
                  type="text"
                  required
                  placeholder="Queue name (e.g. Reception Desk 1)"
                  value={queueForm.name}
                  onChange={(e) => setQueueForm((p) => ({ ...p, name: e.target.value }))}
                  className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <select
                  id="queue-service"
                  name="serviceId"
                  aria-label="Select service for queue"
                  required
                  value={queueForm.serviceId}
                  onChange={(e) =>
                    setQueueForm((p) => ({ ...p, serviceId: e.target.value }))
                  }
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="" disabled>
                    Select a service
                  </option>
                  {services
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.tokenPrefix})
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={creatingQueue || services.filter((s) => s.isActive).length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {creatingQueue ? 'Creating...' : 'Create'}
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {loading && queues.length === 0 ? (
                <p className="text-sm text-slate-500">Loading queues...</p>
              ) : queues.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No queues yet. Create a service first, then add a queue.
                </p>
              ) : (
                queues.map((q) => {
                  const isSelected = q.id === selectedQueueId;
                  const sessionStatus = q.todaySession?.status || 'OPEN';
                  const waiting = q.todaySession?.tokenCounts?.WAITING || 0;

                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 transition ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50/40'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedQueueId(q.id)}
                          className="text-left"
                        >
                          <p className="text-sm font-bold text-slate-900">{q.name}</p>
                          <p className="text-xs text-slate-500">
                            {q.service?.name} ({q.service?.tokenPrefix}) • Waiting:{' '}
                            <strong className="text-slate-800">{waiting}</strong> • Last
                            Seq: #{q.todaySession?.lastSequence || 0}
                          </p>
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              SESSION_BADGE[sessionStatus] || SESSION_BADGE.OPEN
                            }`}
                          >
                            {sessionStatus}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setQrModal({
                                open: true,
                                queueId: q.id,
                                target: 'join',
                                title: `Join QR: ${q.name}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <QrCode className="h-3 w-3" />
                            QR
                          </button>
                          <Link
                            to={`/display/${q.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Tv className="h-3 w-3" />
                            TV
                          </Link>
                          <button
                            type="button"
                            onClick={() => setSelectedQueueId(q.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            Inspect
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Today's Session & Token Issuance */}
        {selectedQueueId && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Today&apos;s Session: {sessionDetails?.queue?.name || 'Loading...'}
                </h2>
                {sessionDetails?.session && (
                  <p className="text-xs text-slate-500">
                    Session Date:{' '}
                    {new Date(sessionDetails.session.sessionDate).toISOString().slice(0, 10)}{' '}
                    • Sequence: {sessionDetails.session.lastSequence}
                  </p>
                )}
              </div>

              {sessionDetails?.session && (
                <div className="flex flex-wrap gap-2">
                  {['OPEN', 'PAUSED', 'CLOSED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={sessionDetails.session.status === st}
                      onClick={() => handleSessionStatus(selectedQueueId, st)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        sessionDetails.session.status === st
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {st === 'OPEN' ? 'Open' : st === 'PAUSED' ? 'Pause' : 'Close'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleIssueToken}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4"
            >
              <input
                id="session-customer-name"
                name="customerName"
                aria-label="Customer name"
                type="text"
                required
                placeholder="Customer name"
                value={tokenForm.customerName}
                onChange={(e) =>
                  setTokenForm((p) => ({ ...p, customerName: e.target.value }))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                id="session-customer-phone"
                name="customerPhone"
                aria-label="Customer phone"
                type="tel"
                placeholder="Phone (optional)"
                value={tokenForm.customerPhone}
                onChange={(e) =>
                  setTokenForm((p) => ({ ...p, customerPhone: e.target.value }))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                id="session-notes"
                name="notes"
                aria-label="Token notes"
                type="text"
                placeholder="Notes (optional)"
                value={tokenForm.notes}
                onChange={(e) => setTokenForm((p) => ({ ...p, notes: e.target.value }))}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={issuingToken || sessionDetails?.session?.status !== 'OPEN'}
                className="rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50"
              >
                {issuingToken ? 'Issuing...' : 'Issue Token'}
              </button>
            </form>

            {loadingSession ? (
              <p className="text-sm text-slate-500">Loading session tokens...</p>
            ) : (sessionDetails?.tokens || []).length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No tokens issued in today&apos;s session yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-4">Token</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Source</th>
                      <th className="py-2.5">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sessionDetails.tokens.map((tok) => (
                      <tr key={tok.id}>
                        <td className="py-2.5 pr-4 font-mono font-extrabold text-slate-900">
                          <Link
                            to={`/track/${tok.trackingToken}`}
                            target="_blank"
                            className="text-brand-600 hover:underline"
                          >
                            {tok.tokenCode}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-slate-800">
                          {tok.customerName}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              TOKEN_BADGE[tok.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {tok.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500">
                          {tok.isManual ? 'Walk-in / Staff' : 'Public QR'}
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">
                          {new Date(tok.joinedAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      <QrCodeModal
        open={qrModal.open}
        onClose={() => setQrModal((p) => ({ ...p, open: false }))}
        queueId={qrModal.queueId}
        target={qrModal.target}
        title={qrModal.title}
      />
    </DashboardLayout>
  );
}
