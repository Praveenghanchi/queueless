import {
  BellRing,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import {
  fetchNotificationLogs,
  fetchNotificationSettings,
  sendTestNotification,
  updateNotificationSettings,
} from '../services/notificationService';
import { extractErrorMessage } from '../utils/errors';

export default function AlertsPage() {
  const [settings, setSettings] = useState({
    notifyOnJoin: true,
    notifyWhenNext: true,
    notifyOnCall: true,
    channels: ['WEB_PUSH'],
  });
  const [providerStatus, setProviderStatus] = useState(null);
  const [quota, setQuota] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [testForm, setTestForm] = useState({
    channel: 'WHATSAPP',
    recipient: '',
    message: 'Test alert from QueueLess: Your queue notifications are active!',
  });
  const [sendingTest, setSendingTest] = useState(false);

  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prefRes, logsRes] = await Promise.all([
        fetchNotificationSettings(),
        fetchNotificationLogs(50),
      ]);
      setSettings({
        notifyOnJoin: Boolean(prefRes.preferences.notifyOnJoin),
        notifyWhenNext: Boolean(prefRes.preferences.notifyWhenNext),
        notifyOnCall: Boolean(prefRes.preferences.notifyOnCall),
        channels: Array.isArray(prefRes.preferences.channels)
          ? prefRes.preferences.channels
          : ['WEB_PUSH'],
      });
      setProviderStatus(prefRes.providerStatus);
      setQuota(prefRes.quota);
      setLogs(logsRes.notifications);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load alert settings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const toggleChannel = (channel) => {
    setSettings((prev) => {
      const exists = prev.channels.includes(channel);
      const next = exists
        ? prev.channels.filter((c) => c !== channel)
        : [...prev.channels, channel];
      return {
        ...prev,
        channels: next.length > 0 ? next : ['WEB_PUSH'],
      };
    });
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await updateNotificationSettings(settings);
      setFeedback('SMS & WhatsApp notification preferences saved.');
      await loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update preferences'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    setSendingTest(true);
    setError(null);
    setFeedback(null);
    try {
      const { notification } = await sendTestNotification(testForm);
      setFeedback(
        `Test ${notification.channel} alert (${notification.status}) processed for ${notification.recipient}.`,
      );
      await loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to send test alert'));
    } finally {
      setSendingTest(false);
    }
  };

  const quotaPercent =
    quota && quota.monthlyAlertsLimit
      ? Math.min(100, Math.round((quota.monthlyAlertsUsed / quota.monthlyAlertsLimit) * 100))
      : 0;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <MessageSquare className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  Customer Messaging
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  SMS & WhatsApp Alerts
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  providerStatus?.provider === 'twilio'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {providerStatus?.provider === 'twilio'
                  ? 'Twilio Live Active'
                  : 'Sandbox Mode (Simulated Delivery)'}
              </span>
              <Link
                to="/dashboard/billing"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Upgrade Quota
              </Link>
            </div>
          </div>

          {quota && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>
                  Monthly SMS & WhatsApp Usage ({quota.plan} Plan)
                </span>
                <span className="font-mono">
                  {quota.monthlyAlertsUsed} / {quota.monthlyAlertsLimit} sent
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-600 to-violet-600 transition-all"
                  style={{ width: `${quotaPercent}%` }}
                />
              </div>
            </div>
          )}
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
          {/* Trigger & Channel Preferences */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">
                Alert Triggers & Channels
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Automatically message customers who provide a phone number when joining.
            </p>

            <form onSubmit={handleSavePreferences} className="mt-5 space-y-4">
              <div className="space-y-2.5">
                {[
                  {
                    key: 'notifyOnJoin',
                    label: 'Notify on Join',
                    desc: 'Send confirmation with token code and live tracking link',
                  },
                  {
                    key: 'notifyWhenNext',
                    label: 'Notify When Next in Line',
                    desc: 'Alert customer when they reach #1 waiting position',
                  },
                  {
                    key: 'notifyOnCall',
                    label: 'Notify When Called',
                    desc: 'Send urgent "It\'s your turn!" message when staff calls token',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    htmlFor={`pref-${item.key}`}
                    className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50"
                  >
                    <div>
                      <span className="block text-sm font-bold text-slate-900">
                        {item.label}
                      </span>
                      <span className="block text-xs text-slate-500">{item.desc}</span>
                    </div>
                    <input
                      id={`pref-${item.key}`}
                      name={item.key}
                      type="checkbox"
                      checked={settings[item.key]}
                      onChange={(e) =>
                        setSettings((p) => ({ ...p, [item.key]: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 accent-brand-600"
                    />
                  </label>
                ))}
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Active Channels
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'WEB_PUSH', label: 'Live Web' },
                    { id: 'SMS', label: 'SMS' },
                    { id: 'WHATSAPP', label: 'WhatsApp' },
                  ].map((ch) => {
                    const active = settings.channels.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleChannel(ch.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                          active
                            ? 'border-brand-600 bg-brand-50 text-brand-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={saving || loading}
                  className="rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </form>
          </section>

          {/* Send Test Alert */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">Send Test Alert</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Test SMS or WhatsApp formatting and quota logging right away.
            </p>

            <form onSubmit={handleSendTest} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="test-channel"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Channel
                </label>
                <select
                  id="test-channel"
                  name="channel"
                  value={testForm.channel}
                  onChange={(e) =>
                    setTestForm((p) => ({ ...p, channel: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="SMS">SMS</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="test-recipient"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Recipient Phone Number
                </label>
                <input
                  id="test-recipient"
                  name="recipient"
                  type="tel"
                  required
                  placeholder="+1 555 010 9999"
                  value={testForm.recipient}
                  onChange={(e) =>
                    setTestForm((p) => ({ ...p, recipient: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="test-message"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Message
                </label>
                <textarea
                  id="test-message"
                  name="message"
                  rows={3}
                  required
                  value={testForm.message}
                  onChange={(e) =>
                    setTestForm((p) => ({ ...p, message: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={sendingTest}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingTest ? 'Dispatching...' : 'Send Test Alert'}
              </button>
            </form>
          </section>
        </div>

        {/* Delivery Log */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Notification Delivery Log
              </h2>
              <p className="text-xs text-slate-500">
                Recent SMS & WhatsApp alerts sent to customers
              </p>
            </div>
            <button
              type="button"
              onClick={loadAlerts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {logs.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
              No SMS or WhatsApp notifications dispatched yet. Enable SMS or WhatsApp above
              and test with a phone number.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5 pr-4">Channel</th>
                    <th className="py-2.5 pr-4">Recipient</th>
                    <th className="py-2.5 pr-4">Token</th>
                    <th className="py-2.5 pr-4">Message</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 text-xs text-slate-500">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          {item.channel}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">
                        {item.recipient}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs font-bold text-brand-600">
                        {item.token?.tokenCode || 'Test'}
                      </td>
                      <td className="py-2.5 pr-4 max-w-xs truncate text-xs text-slate-600">
                        {item.message}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.status === 'SENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'FAILED'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.status}
                        </span>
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
