import { api } from './api';

export async function fetchStaffMembers() {
  const response = await api.get('/staff');
  return response.data;
}

export async function fetchMyAssignedQueues() {
  const response = await api.get('/staff/my-queues');
  return response.data;
}

export async function createStaffMember(payload) {
  const response = await api.post('/staff', payload);
  return response.data;
}

export async function updateStaffMember(memberId, payload) {
  const response = await api.patch(`/staff/${memberId}`, payload);
  return response.data;
}

export async function updateStaffAssignments(memberId, assignments) {
  const response = await api.put(`/staff/${memberId}/assignments`, { assignments });
  return response.data;
}
