import { useState } from 'react';
import {
  Building2,
  FlaskConical,
  DoorOpen,
  Plus,
  Pencil,
  Trash2,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api, formatRoomLabel } from '../lib/api';
import type { RoomResource, TimePeriod } from '../types';

interface RoomsViewProps {
  rooms: RoomResource[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function RoomsView({ rooms, onRefresh, onToast }: RoomsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoomResource | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<'Classroom' | 'Laboratory'>('Classroom');
  const [capacity, setCapacity] = useState(60);
  const [equipment, setEquipment] = useState('');
  const [availablePeriods, setAvailablePeriods] = useState<TimePeriod[]>([]);
  const [unavailPeriods, setUnavailPeriods] = useState<TimePeriod[]>([]);
  const [availStart, setAvailStart] = useState('10:00');
  const [availEnd, setAvailEnd] = useState('13:00');
  const [isActive, setIsActive] = useState(true);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setType('Classroom');
    setCapacity(60);
    setEquipment('');
    setAvailablePeriods([]);
    setUnavailPeriods([]);
    setAvailStart('10:00');
    setAvailEnd('13:00');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (r: RoomResource) => {
    setEditing(r);
    setName(r.name);
    setType(r.type);
    setCapacity(r.capacity);
    setEquipment(r.equipment || '');
    setAvailablePeriods(r.available_periods || []);
    setUnavailPeriods(r.unavailable_periods || []);
    setAvailStart('10:00');
    setAvailEnd('13:00');
    setIsActive(r.is_active);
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
      onToast('error', 'Resource name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        capacity: Number(capacity) || 30,
        equipment: equipment.trim(),
        available_periods: availablePeriods,
        unavailable_periods: unavailPeriods,
        is_active: isActive,
      };
      if (editing) {
        await api.updateRoom(editing.id, payload);
        onToast('success', `Updated ${formatRoomLabel(payload.name)}.`);
      } else {
        await api.createRoom(payload);
        onToast('success', `Added ${formatRoomLabel(payload.name)}.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Could not save room/lab.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: RoomResource) => {
    if (!confirm(`Delete "${formatRoomLabel(r.name)}"?`)) return;
    try {
      await api.deleteRoom(r.id);
      onToast('success', `Removed ${formatRoomLabel(r.name)}.`);
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Cannot delete resource.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
            <Building2 className="h-6 w-6 text-[#2563EB]" />
            Room &amp; Lab Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage classrooms, computer laboratories, equipment details, and available periods.
          </p>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white font-semibold px-4 py-2.5 text-sm shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          Add Room / Lab
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rooms.map((r) => {
          const isLab = r.type === 'Laboratory';
          const hasUnavail = r.unavailable_periods && r.unavailable_periods.length > 0;
          return (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between gap-4 hover:shadow-md transition"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center border ${
                        isLab
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-blue-50 text-[#2563EB] border-blue-200'
                      }`}
                    >
                      {isLab ? <FlaskConical className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#172554]">
                        {formatRoomLabel(r.name)}
                      </h3>
                      <span className="text-xs font-medium text-slate-500">
                        {r.type} · {r.capacity} seats
                      </span>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      !r.is_active || hasUnavail
                        ? 'bg-red-50 text-[#DC2626] border-red-200'
                        : 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                    }`}
                  >
                    {hasUnavail ? (
                      <>
                        <AlertTriangle className="h-3 w-3" /> Disrupted
                      </>
                    ) : r.is_active ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </>
                    ) : (
                      'Inactive'
                    )}
                  </span>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div>
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10.5px]">
                      Equipment
                    </span>
                    <p className="text-slate-700 mt-0.5">{r.equipment || 'Standard setup'}</p>
                  </div>

                  <div>
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10.5px]">
                      Spare Availability Windows
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {r.available_periods.length > 0 ? (
                        r.available_periods.map((p, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-[#16A34A] border border-emerald-200 px-2 py-0.5 font-semibold tabular-nums"
                          >
                            <Clock className="h-3 w-3" />
                            {p.start}–{p.end}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">No spare window configured</span>
                      )}
                    </div>
                  </div>

                  {hasUnavail && (
                    <div>
                      <span className="font-bold text-[#DC2626] uppercase tracking-wider text-[10.5px]">
                        Marked Unavailable
                      </span>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {r.unavailable_periods.map((p, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-red-50 text-[#DC2626] border border-red-200 px-2 py-0.5 font-semibold tabular-nums"
                          >
                            {p.start}–{p.end}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => openEdit(r)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  onClick={() => handleDelete(r)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 hover:bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#DC2626]"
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
                {editing ? `Edit ${formatRoomLabel(editing.name)}` : 'Add Classroom or Laboratory'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-blue-200 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. 304 or Lab 3"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'Classroom' | 'Laboratory')}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white outline-none focus:border-[#2563EB]"
                  >
                    <option value="Classroom">Classroom</option>
                    <option value="Laboratory">Laboratory</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Equipment</label>
                  <input
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                    placeholder="e.g. 30 PCs, Projector"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>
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
                    className="rounded-lg bg-blue-50 text-[#2563EB] border border-blue-200 px-3 py-1.5 text-xs font-semibold"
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
                Resource is currently active
              </label>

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
                  className="rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white px-5 py-2 text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
