import { api } from './api';

export async function fetchServices() {
  const response = await api.get('/services');
  return response.data;
}

export async function createService(payload) {
  const response = await api.post('/services', payload);
  return response.data;
}

export async function updateService(serviceId, payload) {
  const response = await api.patch(`/services/${serviceId}`, payload);
  return response.data;
}

export async function fetchQueues() {
  const response = await api.get('/queues');
  return response.data;
}

export async function createQueue(payload) {
  const response = await api.post('/queues', payload);
  return response.data;
}

export async function updateQueue(queueId, payload) {
  const response = await api.patch(`/queues/${queueId}`, payload);
  return response.data;
}

export async function fetchQueueSession(queueId) {
  const response = await api.get(`/queues/${queueId}/session`);
  return response.data;
}

export async function updateQueueSessionStatus(queueId, status) {
  const response = await api.patch(`/queues/${queueId}/session/status`, { status });
  return response.data;
}

export async function issueQueueToken(queueId, payload) {
  const response = await api.post(`/queues/${queueId}/tokens`, payload);
  return response.data;
}

export async function callNextInQueue(queueId) {
  const response = await api.post(`/queues/${queueId}/call-next`);
  return response.data;
}

export async function performTokenAction(tokenId, action) {
  const response = await api.post(`/tokens/${tokenId}/${action}`);
  return response.data;
}
