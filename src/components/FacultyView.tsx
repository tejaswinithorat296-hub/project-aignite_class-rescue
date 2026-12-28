import { useState } from 'react';
import { Users, Plus, Pencil, Trash2, X, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { api } from '../lib/api';
import type { FacultyMember, TimePeriod } from '../types';

interface FacultyViewProps {
  faculty: FacultyMember[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function FacultyView({ faculty, onRefresh, onToast }: FacultyViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FacultyMember | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [title, setTitle] = useState('Prof.');
  const [email, setEmail] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [availStart, setAvailStart] = useState('');
  const [availEnd, setAvailEnd] = useState('');
  const [availablePeriods, setAvailablePeriods] = useState<TimePeriod[]>([]);
  const [unavailPeriods, setUnavailPeriods] = useState<TimePeriod[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');

  const openAdd = () => {
    setEditing(null);
    setName('');
    setTitle('Prof.');
    setEmail('');
    setSubjectsText('');
    setAvailablePeriods([]);
    setUnavailPeriods([]);
    setAvailStart('10:00');
    setAvailEnd('13:00');
    setIsActive(true);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (f: FacultyMember) => {
    setEditing(f);
    setName(f.name);
    setTitle(f.title || 'Prof.');
    setEmail(f.email || '');
    setSubjectsText((f.qualified_subjects || []).join(', '));
    setAvailablePeriods(f.available_periods || []);
    setUnavailPeriods(f.unavailable_periods || []);
    setAvailStart('11:00');
    setAvailEnd('13:00');
    setIsActive(f.is_active);
    setNotes(f.notes || '');
    setModalOpen(true);
  };

  const addAvailWindow = () => {
    if (!availStart || !availEnd || availStart >= availEnd) {
      onToast('error', 'Start time must be earlier than end time.');
      return;
    }
    setAvailablePeriods((prev) => [...prev, { start: availStart, end: availEnd }]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('error', 'Faculty name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        title: title.trim() || 'Prof.',
        email: email.trim(),
        qualified_subjects: subjectsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        available_periods: availablePeriods,
        unavailable_periods: unavailPeriods,
        is_active: isActive,
        notes: notes.trim(),
      };
      if (editing) {
        await api.updateFaculty(editing.id, payload);
        onToast('success', `Updated faculty profile for ${payload.name}.`);
      } else {
        await api.createFaculty(payload);
        onToast('success', `Added faculty member ${payload.name}.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Could not save faculty record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (f: FacultyMember) => {
    if (!confirm(`Delete faculty member "${f.name}"?`)) return;
    try {
      await api.deleteFaculty(f.id);
      onToast('success', `Removed ${f.name}.`);
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Cannot delete faculty member.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
            <Users className="h-6 w-6 text-[#2563EB]" />
            Faculty Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure qualified subjects, availability windows, and unavailability status.
          </p>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white font-semibold px-4 py-2.5 text-sm shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          Add Faculty
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {faculty.map((f) => {
          const hasUnavail = f.unavailable_periods && f.unavailable_periods.length > 0;
          return (
            <div
              key={f.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between gap-4 hover:shadow-md transition"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#172554]">
                      {f.title} {f.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{f.email || f.department}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        !f.is_active || hasUnavail
                          ? 'bg-red-50 text-[#DC2626] border-red-200'
                          : 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                      }`}
                    >
                      {!f.is_active ? (
                        'Inactive'
                      ) : hasUnavail ? (
                        <>
                          <AlertTriangle className="h-3 w-3" /> Partial Leave
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Available
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div>
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10.5px]">
                      Qualified Subjects
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {f.qualified_subjects.length > 0 ? (
                        f.qualified_subjects.map((sub) => (
                          <span
                            key={sub}
                            className="rounded-md bg-blue-50 text-[#2563EB] border border-blue-200 px-2 py-0.5 font-semibold"
                          >
                            {sub}
                          </span>
                        ))
                      ) : (
                        <span className="text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5 font-medium">
                          Not configured (confirmation required)
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10.5px]">
                      Substitute Availability Windows
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {f.available_periods.length > 0 ? (
                        f.available_periods.map((p, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-[#16A34A] border border-emerald-200 px-2 py-0.5 font-semibold tabular-nums"
                          >
                            <Clock className="h-3 w-3" />
                            {p.start}–{p.end}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">No extra substitute period configured</span>
                      )}
                    </div>
                  </div>

                  {hasUnavail && (
                    <div>
                      <span className="font-bold text-[#DC2626] uppercase tracking-wider text-[10.5px]">
                        Marked Unavailable
                      </span>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {f.unavailable_periods.map((p, i) => (
                          <span
                            key={i}
                            className="rounded-md bg-red-50 text-[#DC2626] border border-red-200 px-2 py-0.5 font-semibold tabular-nums"
                          >
                            {p.start}–{p.end}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10.5px]">
                      Assigned Classes Today
                    </span>
                    <div className="mt-1 space-y-1">
                      {f.assigned_classes && f.assigned_classes.length > 0 ? (
                        f.assigned_classes.map((c) => (
                          <div key={c.id} className="text-slate-700 font-medium">
                            {c.start_time}–{c.end_time} · {c.class_name} {c.subject} ({c.room_name})
                          </div>
                        ))
                      ) : (
                        <span className="text-slate-400">No active lectures assigned</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => openEdit(f)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  onClick={() => handleDelete(f)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 hover:bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#DC2626] transition"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200">
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editing ? `Edit Faculty: ${editing.name}` : 'Add New Faculty'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-blue-200 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Title</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Deshmukh"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="faculty@classrescue.edu"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Qualified Subjects (comma separated)
                </label>
                <input
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  placeholder="e.g. DSA, DBMS Lab, Maths"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Available Periods
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="time"
                    value={availStart}
                    onChange={(e) => setAvailStart(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="time"
                    value={availEnd}
                    onChange={(e) => setAvailEnd(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={addAvailWindow}
                    className="rounded-lg bg-blue-50 text-[#2563EB] border border-blue-200 px-3 py-1.5 text-xs font-semibold hover:bg-blue-100"
                  >
                    + Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availablePeriods.map((p, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-[#16A34A] border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold"
                    >
                      {p.start}–{p.end}
                      <button
                        type="button"
                        onClick={() => setAvailablePeriods((prev) => prev.filter((_, i) => i !== idx))}
                        className="hover:text-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {unavailPeriods.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#DC2626] mb-1">
                    Unavailability Blocks (click × to clear)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {unavailPeriods.map((p, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-50 text-[#DC2626] border border-red-200 px-2.5 py-0.5 text-xs font-semibold"
                      >
                        {p.start}–{p.end}
                        <button
                          type="button"
                          onClick={() => setUnavailPeriods((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                Faculty is currently active
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white px-5 py-2 text-sm font-semibold transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
