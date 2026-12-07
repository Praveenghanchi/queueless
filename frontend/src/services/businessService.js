import { api } from './api';

export async function onboardBusiness(payload) {
  const response = await api.post('/businesses/onboard', payload);
  return response.data;
}

export async function fetchCurrentBusiness() {
  const response = await api.get('/businesses/current');
  return response.data;
}

export async function updateCurrentBusiness(payload) {
  const response = await api.patch('/businesses/current', payload);
  return response.data;
}

export async function updateBusinessSettings(payload) {
  const response = await api.patch('/businesses/current/settings', payload);
  return response.data;
}

export async function fetchBusinessQr({ queueId, target = 'join' } = {}) {
  const params = new URLSearchParams({ target, format: 'json' });
  if (queueId) {
    params.set('queueId', queueId);
  }
  const response = await api.get(`/businesses/current/qr?${params.toString()}`);
  return response.data;
}
