import { api } from './api';

export async function fetchBillingSubscription() {
  const response = await api.get('/billing/subscription');
  return response.data;
}

export async function startPlanCheckout(plan) {
  const response = await api.post('/billing/checkout', { plan });
  return response.data;
}

export async function cancelBillingSubscription() {
  const response = await api.post('/billing/cancel');
  return response.data;
}
