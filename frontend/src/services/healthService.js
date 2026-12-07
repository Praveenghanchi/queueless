import { api } from './api';

export async function fetchHealthStatus() {
  const response = await api.get('/health');
  return response.data;
}
