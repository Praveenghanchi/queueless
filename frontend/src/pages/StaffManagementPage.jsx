import { ListChecks, UserPlus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import { fetchQueues } from '../services/queueService';
import {
  createStaffMember,
  fetchStaffMembers,
  updateStaffAssignments,
  updateStaffMember,
} from '../services/staffService';
import { extractErrorMessage } from '../utils/errors';

const ROLE_BADGE = {
  OWNER: 'bg-brand-50 text-brand-700 border-brand-200',
  MANAGER: 'bg-sky-50 text-sky-700 border-sky-200',
  STAFF: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function StaffManagementPage() {
  const { role } = useAuth();
  const canManage = role === 'OWNER' || role === 'MANAGER';
  const isOwner = role === 'OWNER';

  const [members, setMembers] = useState([]);
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'STAFF',
    counterLabel: '',
    queueIds: [],
  });
  const [creating, setCreating] = useState(false);

  const [editingMember, setEditingMember] = useState(null);
  const [editAssignments, setEditAssignments] = useState([]);
  const [savingAssignments, setSavingAssignments] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [staffRes, qRes] = await Promise.all([fetchStaffMembers(), fetchQueues()]);
      setMembers(staffRes.members);
      setQueues(qRes.queues);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load staff roster'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleNewQueueId = (queueId) => {
    setForm((prev) => ({
      ...prev,
      queueIds: prev.queueIds.includes(queueId)
        ? prev.queueIds.filter((id) => id !== queueId)
        : [...prev.queueIds, queueId],
    }));
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      const { member } = await createStaffMember(form);
      setForm({
        name: '',
        email: '',
        phone: '',
        password: '',
        role: 'STAFF',
        counterLabel: '',
        queueIds: [],
      });
      setFeedback(`Added ${member.user.name} (${member.role}).`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add team member'));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (member) => {
    setError(null);
    setFeedback(null);
    try {
      await updateStaffMember(member.id, { isActive: !member.isActive });
      setFeedback(
        `${member.user.name} ${member.isActive ? 'deactivated' : 'reactivated'}.`,
      );
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update member status'));
    }
  };

  const handleRoleChange = async (member, newRole) => {
    setError(null);
    setFeedback(null);
    try {
      await updateStaffMember(member.id, { role: newRole });
      setFeedback(`Updated ${member.user.name} role to ${newRole}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update member role'));
    }
  };

  const openAssignmentModal = (member) => {
    setEditingMember(member);
    setEditAssignments(
      member.assignments.map((a) => ({
        queueId: a.queueId,
        counterLabel: a.counterLabel || '',
      })),
    );
  };

  const toggleAssignmentQueue = (queueId) => {
    setEditAssignments((prev) => {
      const exists = prev.some((a) => a.queueId === queueId);
      if (exists) {
        return prev.filter((a) => a.queueId !== queueId);
      }
      return [...prev, { queueId, counterLabel: '' }];
    });
  };

  const updateAssignmentCounter = (queueId, counterLabel) => {
    setEditAssignments((prev) =>
      prev.map((a) => (a.queueId === queueId ? { ...a, counterLabel } : a)),
    );
  };

  const handleSaveAssignments = async () => {
    if (!editingMember) return;
    setSavingAssignments(true);
    setError(null);
    setFeedback(null);
    try {
      await updateStaffAssignments(editingMember.id, editAssignments);
      setFeedback(`Updated queue assignments for ${editingMember.user.name}.`);
      setEditingMember(null);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update queue assignments'));
    } finally {
      setSavingAssignments(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Team & Counters
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                Staff Management & Queue Assignments
              </h1>
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Add staff or managers, control access, and assign members to specific queues
            and service counters.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {feedback}
          </div>
        )}

        {canManage && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">Add Team Member</h2>
            </div>
            <form onSubmit={handleCreateStaff} className="mt-4 grid gap-4 sm:grid-cols-2">
              <input
                id="staff-name"
                name="name"
                aria-label="Staff full name"
                autoComplete="name"
                type="text"
                required
                placeholder="Full name"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <input
                id="staff-email"
                name="email"
                aria-label="Staff work email"
                autoComplete="email"
                type="email"
                required
                placeholder="Work email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <input
                id="staff-phone"
                name="phone"
                aria-label="Staff phone"
                autoComplete="tel"
                type="tel"
                placeholder="Phone (optional)"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <input
                id="staff-password"
                name="password"
                aria-label="Initial password"
                autoComplete="new-password"
                type="password"
                required
                placeholder="Initial password (8+ chars, letter & number)"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <select
                id="staff-role"
                name="role"
                aria-label="Staff role"
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="STAFF">STAFF</option>
                {isOwner && <option value="MANAGER">MANAGER</option>}
              </select>
              <input
                id="staff-counter"
                name="counterLabel"
                aria-label="Counter label"
                type="text"
                placeholder="Counter label (e.g. Counter 1)"
                value={form.counterLabel}
                onChange={(e) => setForm((p) => ({ ...p, counterLabel: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />

              {queues.length > 0 && (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-xs font-semibold text-slate-600">
                    Assign to Queues (optional)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {queues.map((q) => (
                      <label
                        key={q.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium hover:bg-slate-100"
                      >
                        <input
                          type="checkbox"
                          checked={form.queueIds.includes(q.id)}
                          onChange={() => toggleNewQueueId(q.id)}
                          className="accent-brand-600"
                        />
                        <span>{q.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  {creating ? 'Adding...' : 'Add Team Member'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Team Roster</h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading team members...</p>
          ) : (
            <div className="mt-4 space-y-3">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{m.user.name}</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          ROLE_BADGE[m.role] || ROLE_BADGE.STAFF
                        }`}
                      >
                        {m.role}
                      </span>
                      {!m.isActive && (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {m.user.email} {m.user.phone ? `• ${m.user.phone}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.assignments.length === 0 ? (
                        <span className="text-xs text-slate-400">No queue assignments</span>
                      ) : (
                        m.assignments.map((a) => (
                          <span
                            key={a.id}
                            className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                          >
                            {a.queueName}
                            {a.counterLabel ? ` (${a.counterLabel})` : ''}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {canManage && m.role !== 'OWNER' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {isOwner && (
                        <select
                          aria-label={`Change role for ${m.user.name}`}
                          value={m.role}
                          onChange={(e) => handleRoleChange(m, e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value="STAFF">STAFF</option>
                          <option value="MANAGER">MANAGER</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => openAssignmentModal(m)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        Assign Queues
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(m)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                          m.isActive
                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {m.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                Assign Queues: {editingMember.user.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close assignments modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {queues.length === 0 ? (
                <p className="text-sm text-slate-500">No queues available.</p>
              ) : (
                queues.map((q) => {
                  const assigned = editAssignments.find((a) => a.queueId === q.id);
                  return (
                    <div
                      key={q.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                    >
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={Boolean(assigned)}
                          onChange={() => toggleAssignmentQueue(q.id)}
                          className="accent-brand-600"
                        />
                        <span>{q.name}</span>
                      </label>

                      {assigned && (
                        <input
                          type="text"
                          aria-label={`Counter label for ${q.name}`}
                          placeholder="Counter label (optional)"
                          value={assigned.counterLabel}
                          onChange={(e) => updateAssignmentCounter(q.id, e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingAssignments}
                onClick={handleSaveAssignments}
                className="rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                {savingAssignments ? 'Saving...' : 'Save Assignments'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
