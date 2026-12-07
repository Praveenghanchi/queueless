import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  QrCode,
  Radio,
  Save,
  Settings2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QrCodeModal from '../components/QrCodeModal';
import { useQueueSocket } from '../hooks/useQueueSocket';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import {
  fetchCurrentBusiness,
  updateBusinessSettings,
  updateCurrentBusiness,
} from '../services/businessService';
import { extractErrorMessage } from '../utils/errors';

export default function DashboardPage() {
  const { user, role, setBusinessProfile } = useAuth();
  const [businessData, setBusinessData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    name: '',
    category: '',
    address: '',
    timezone: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    allowWalkIns: true,
    allowPublicJoin: true,
    requirePhone: false,
    maxActiveTokensPerDevice: 2,
    tvChimeEnabled: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);

  const canManageBusiness = role === 'OWNER' || role === 'MANAGER';

  const loadBusiness = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCurrentBusiness();
      setBusinessData(data.business);
      setForm({
        name: data.business.name || '',
        category: data.business.category || '',
        address: data.business.address || '',
        timezone: data.business.timezone || 'UTC',
      });
      if (data.business.settings) {
        setSettingsForm({
          allowWalkIns: Boolean(data.business.settings.allowWalkIns),
          allowPublicJoin: Boolean(data.business.settings.allowPublicJoin),
          requirePhone: Boolean(data.business.settings.requirePhone),
          maxActiveTokensPerDevice: data.business.settings.maxActiveTokensPerDevice ?? 2,
          tvChimeEnabled: Boolean(data.business.settings.tvChimeEnabled),
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load business overview'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBusiness();
  }, [loadBusiness]);

  useQueueSocket({
    roomType: 'business',
    onResync: loadBusiness,
    onEvent: (eventName) => {
      if (eventName === 'queue:updated') {
        loadBusiness();
      }
    },
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    try {
      const { business } = await updateCurrentBusiness(form);
      setBusinessData((prev) => ({ ...prev, ...business }));
      setBusinessProfile(business);
      setSaveMessage('Business profile updated.');
    } catch (err) {
      setSaveError(extractErrorMessage(err, 'Unable to update business profile'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    setSaveError(null);
    try {
      const { settings } = await updateBusinessSettings(settingsForm);
      setBusinessData((prev) => ({ ...prev, settings }));
      setSettingsMsg('Operational & anti-spam settings saved.');
    } catch (err) {
      setSaveError(extractErrorMessage(err, 'Unable to update settings'));
    } finally {
      setSavingSettings(false);
    }
  };

  const counts = businessData?._count || {
    services: 0,
    queues: 0,
    members: 1,
    branches: 1,
  };
  const todayStats = businessData?.todayStats || {
    waiting: 0,
    called: 0,
    serving: 0,
    completed: 0,
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Hero Workspace Header */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-950 p-6 text-white shadow-soft sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-600/35 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-300">
                Tenant Workspace
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {businessData?.name || 'Business Dashboard'}
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Signed in as <span className="font-semibold text-white">{user?.name}</span>{' '}
                with <span className="font-semibold text-brand-200">{role}</span> access.
              </p>
            </div>

            {businessData?.slug && (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={`/b/${businessData.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/15"
                >
                  <span className="font-mono">/b/{businessData.slug}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-brand-200" />
                </Link>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-500 to-violet-500 px-4 py-2.5 text-xs font-bold text-white shadow-glow transition hover:opacity-95"
                >
                  <QrCode className="h-4 w-4" />
                  Business QR Code
                </button>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Live KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Waiting Today',
              value: todayStats.waiting,
              to: '/dashboard/console',
              icon: Clock,
              accent: 'bg-sky-50 text-sky-600',
            },
            {
              label: 'Called / Serving',
              value: todayStats.called + todayStats.serving,
              to: '/dashboard/console',
              icon: Radio,
              accent: 'bg-amber-50 text-amber-600',
            },
            {
              label: 'Completed Today',
              value: todayStats.completed,
              to: '/dashboard/console',
              icon: CheckCircle2,
              accent: 'bg-emerald-50 text-emerald-600',
            },
            {
              label: 'Team Members',
              value: counts.members,
              to: '/dashboard/staff',
              icon: Users,
              accent: 'bg-brand-50 text-brand-600',
            },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <Link
                key={stat.label}
                to={stat.to}
                className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-soft"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${stat.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-3xl font-extrabold text-slate-900">
                  {loading ? '—' : stat.value}
                </p>
              </Link>
            );
          })}
        </section>

        <section className="grid gap-6 lg:grid-cols-3">
          {/* Business Profile */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Business Profile</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tenant details derived strictly from your authenticated DB session.
                </p>
              </div>
              {!canManageBusiness && (
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  Read-only for STAFF
                </span>
              )}
            </div>

            <form onSubmit={handleSave} className="mt-5 grid gap-4 sm:grid-cols-2">
              {saveMessage && (
                <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
                  {saveMessage}
                </div>
              )}
              {saveError && (
                <div className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                  {saveError}
                </div>
              )}

              <div>
                <label
                  htmlFor="biz-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Business Name
                </label>
                <input
                  id="biz-name"
                  name="name"
                  type="text"
                  disabled={!canManageBusiness || loading}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="biz-category"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Category
                </label>
                <input
                  id="biz-category"
                  name="category"
                  type="text"
                  disabled={!canManageBusiness || loading}
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="biz-address"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Address
                </label>
                <input
                  id="biz-address"
                  name="address"
                  type="text"
                  disabled={!canManageBusiness || loading}
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Optional street address"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="biz-timezone"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Timezone
                </label>
                <input
                  id="biz-timezone"
                  name="timezone"
                  type="text"
                  disabled={!canManageBusiness || loading}
                  value={form.timezone}
                  onChange={(e) => setForm((p) => ({ ...p, timezone: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              {canManageBusiness && (
                <div className="sm:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving || loading}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Workspace Status & Quick Launch */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Workspace Status</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-slate-600">Plan</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">
                    {businessData?.subscription?.plan || 'FREE'}
                  </span>
                  {canManageBusiness && (
                    <Link
                      to="/dashboard/billing"
                      className="text-xs font-bold text-brand-600 hover:underline"
                    >
                      Manage
                    </Link>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-slate-600">Subscription</span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  {businessData?.subscription?.status || 'TRIALING'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-slate-600">Active Services / Queues</span>
                <span className="font-mono text-xs font-bold text-slate-900">
                  {counts.services} / {counts.queues}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-xs text-brand-900 space-y-2.5">
              <p className="font-bold">Quick Actions</p>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/dashboard/console"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 font-bold text-white shadow-sm hover:bg-brand-700"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Live Desk
                </Link>
                <Link
                  to="/dashboard/queues"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 font-semibold text-brand-700 hover:bg-brand-100"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Queues
                </Link>
                <Link
                  to="/dashboard/staff"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 font-semibold text-brand-700 hover:bg-brand-100"
                >
                  <Users className="h-3.5 w-3.5" />
                  Staff
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Operational & Anti-Spam Settings */}
        {canManageBusiness && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Settings2 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Queue, Anti-Spam & Display Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Control public QR joining, phone requirements, device limits, and TV chime
                  defaults.
                </p>
              </div>
            </div>

            {settingsMsg && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
                {settingsMsg}
              </div>
            )}

            <form
              onSubmit={handleSaveSettings}
              className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {[
                { key: 'allowPublicJoin', label: 'Allow Public QR Joining' },
                { key: 'allowWalkIns', label: 'Allow Manual Walk-In Tokens' },
                { key: 'requirePhone', label: 'Require Customer Phone Number' },
                { key: 'tvChimeEnabled', label: 'Enable TV Display Audio Chime' },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  htmlFor={`setting-${toggle.key}`}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm transition hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-700">{toggle.label}</span>
                  <input
                    id={`setting-${toggle.key}`}
                    name={toggle.key}
                    type="checkbox"
                    checked={settingsForm[toggle.key]}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        [toggle.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded accent-brand-600"
                  />
                </label>
              ))}

              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm">
                <label
                  htmlFor="setting-maxActiveTokensPerDevice"
                  className="font-medium text-slate-700"
                >
                  Max Active Tokens / Device
                </label>
                <input
                  id="setting-maxActiveTokensPerDevice"
                  name="maxActiveTokensPerDevice"
                  type="number"
                  min={1}
                  max={10}
                  value={settingsForm.maxActiveTokensPerDevice}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      maxActiveTokensPerDevice: Number(e.target.value),
                    }))
                  }
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center font-mono text-sm font-bold"
                />
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={savingSettings || loading}
                  className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingSettings ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      <QrCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        target="join"
        title="Public Business QR Code"
      />
    </DashboardLayout>
  );
}
