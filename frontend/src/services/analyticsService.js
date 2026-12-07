import { api } from './api';

export async function fetchAnalyticsOverview(days = 7) {
  const response = await api.get(`/analytics/overview?days=${days}`);
  return response.data;
}

export async function fetchTokenHistory({ queueId, status, limit = 50 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (queueId) params.set('queueId', queueId);
  if (status) params.set('status', status);
  const response = await api.get(`/analytics/history?${params.toString()}`);
  return response.data;
}
