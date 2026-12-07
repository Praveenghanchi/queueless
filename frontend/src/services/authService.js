import { api } from './api';

export async function registerAccount(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data;
}

export async function loginAccount(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data;
}

export async function logoutAccount() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function logoutAllAccounts() {
  const response = await api.post('/auth/logout-all');
  return response.data;
}

export async function fetchCurrentSession() {
  const response = await api.get('/auth/me');
  return response.data;
}
