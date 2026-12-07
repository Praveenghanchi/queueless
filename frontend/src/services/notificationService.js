import { api } from './api';

export async function fetchNotificationSettings() {
  const response = await api.get('/notifications/preferences');
  return response.data;
}

export async function updateNotificationSettings(payload) {
  const response = await api.patch('/notifications/preferences', payload);
  return response.data;
}

export async function fetchNotificationLogs(limit = 50) {
  const response = await api.get(`/notifications/logs?limit=${limit}`);
  return response.data;
}

export async function sendTestNotification(payload) {
  const response = await api.post('/notifications/test', payload);
  return response.data;
}
