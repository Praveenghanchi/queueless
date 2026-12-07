import { api } from './api';

export async function fetchPublicBusiness(slug) {
  const response = await api.get(`/public/businesses/${slug}`);
  return response.data;
}

export async function joinPublicQueue(slug, queueId, payload) {
  const response = await api.post(`/public/businesses/${slug}/queues/${queueId}/join`, payload);
  return response.data;
}

export async function fetchTokenTracking(trackingToken) {
  const response = await api.get(`/public/tokens/${trackingToken}`);
  return response.data;
}

export async function cancelPublicToken(trackingToken) {
  const response = await api.post(`/public/tokens/${trackingToken}/cancel`);
  return response.data;
}

export async function fetchDisplayData(queueId) {
  const response = await api.get(`/public/display/${queueId}`);
  return response.data;
}
