import { api } from './api';

export async function fetchPlatformOverview() {
  const response = await api.get('/admin/overview');
  return response.data;
}

export async function fetchAllBusinesses() {
  const response = await api.get('/admin/businesses');
  return response.data;
}

export async function toggleBusinessStatus(businessId, isActive) {
  const response = await api.patch(`/admin/businesses/${businessId}`, { isActive });
  return response.data;
}

export async function fetchAllUsers() {
  const response = await api.get('/admin/users');
  return response.data;
}

export async function fetchPlatformAuditLogs({ action, limit = 50 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (action) params.set('action', action);
  const response = await api.get(`/admin/audit-logs?${params.toString()}`);
  return response.data;
}
