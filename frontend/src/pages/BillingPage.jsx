import { CheckCircle2, CreditCard, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import {
  cancelBillingSubscription,
  fetchBillingSubscription,
  startPlanCheckout,
} from '../services/billingService';
import { extractErrorMessage } from '../utils/errors';

export default function BillingPage() {
  const { role } = useAuth();
  const isOwner = role === 'OWNER';
  const [searchParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState(null);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBillingSubscription();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load billing details'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
    const checkoutState = searchParams.get('checkout');
    if (checkoutState === 'success') {
      setFeedback('Subscription checkout completed.');
    } else if (checkoutState === 'cancelled') {
      setError('Checkout was cancelled.');
    }
  }, [loadBilling, searchParams]);

  const handleUpgrade = async (planId) => {
    setBusyPlan(planId);
    setError(null);
    setFeedback(null);
    try {
      const res = await startPlanCheckout(planId);
      if (res.mode === 'stripe' && res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setFeedback(`Upgraded workspace to ${planId} plan.`);
      await loadBilling();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to change subscription plan'));
    } finally {
      setBusyPlan(null);
    }
  };

  const handleCancel = async () => {
    setBusyPlan('CANCEL');
    setError(null);
    setFeedback(null);
    try {
      await cancelBillingSubscription();
      setFeedback('Paid subscription cancelled. Workspace reverted to Starter Free limits.');
      await loadBilling();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel subscription'));
    } finally {
      setBusyPlan(null);
    }
  };

  const currentPlanId = data?.currentPlan?.id || 'FREE';
  const subscription = data?.subscription;
  const usage = data?.usage;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  Subscription & Quotas
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  Paid Billing & Plans
                </h1>
              </div>
            </div>

            {data && (
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {data.billingProvider === 'stripe'
                    ? 'Stripe Billing Connected'
                    : 'Sandbox Billing Mode'}
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {currentPlanId} • {subscription?.status}
                </span>
              </div>
            )}
          </div>

          {usage && (
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">Active Queues</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  {usage.activeQueues} / {data.currentPlan.limits.maxQueues ?? '∞'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">Active Team Members</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  {usage.activeStaff} / {data.currentPlan.limits.maxStaff ?? '∞'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Monthly SMS/WhatsApp Alerts
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  {usage.monthlyAlertsUsed} / {usage.monthlyAlertsLimit}
                </p>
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

        {!isOwner && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            Only the business <strong>OWNER</strong> can upgrade or cancel the subscription.
          </div>
        )}

        <section className="grid gap-5 lg:grid-cols-3">
          {(data?.plans || []).map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isHighlighted = plan.id === 'PRO';
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-3xl border p-6 shadow-sm transition ${
                  isHighlighted
                    ? 'border-brand-600 bg-white ring-2 ring-brand-500/20 shadow-soft'
                    : 'border-slate-200/90 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-extrabold text-slate-900">{plan.name}</h2>
                    {isHighlighted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                        <Sparkles className="h-3 w-3" />
                        Popular
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="font-mono text-4xl font-extrabold text-slate-900">
                      ${plan.priceMonthlyUsd}
                    </span>
                    <span className="text-xs font-medium text-slate-500">/ month</span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {plan.description}
                  </p>

                  <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span className="text-xs font-medium">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  {isCurrent ? (
                    <div className="space-y-2">
                      <span className="block w-full rounded-xl bg-slate-100 px-4 py-2.5 text-center text-xs font-bold text-slate-700">
                        Current Plan
                      </span>
                      {isOwner && plan.id !== 'FREE' && (
                        <button
                          type="button"
                          disabled={busyPlan !== null}
                          onClick={handleCancel}
                          className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          {busyPlan === 'CANCEL' ? 'Cancelling...' : 'Cancel Paid Plan'}
                        </button>
                      )}
                    </div>
                  ) : plan.id === 'FREE' ? (
                    <span className="block w-full rounded-xl border border-slate-200 px-4 py-2.5 text-center text-xs font-semibold text-slate-500">
                      Included Base Tier
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!isOwner || busyPlan !== null || loading}
                      onClick={() => handleUpgrade(plan.id)}
                      className={`w-full rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                        isHighlighted
                          ? 'bg-gradient-to-r from-brand-600 to-violet-600 text-white shadow-glow hover:opacity-95'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {busyPlan === plan.id
                        ? 'Processing...'
                        : `Switch to ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </DashboardLayout>
  );
}
