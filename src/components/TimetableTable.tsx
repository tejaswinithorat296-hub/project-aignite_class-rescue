import { useState } from 'react';
import {
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Eye,
  X,
  ArrowRight,
  FlaskConical,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';
import { formatRoomLabel } from '../lib/api';
import type { TimetableEntry, ValidationResult } from '../types';

interface TimetableTableProps {
  timetable: TimetableEntry[];
  validation?: ValidationResult | null;
  onResetDemo?: () => void;
  resetting?: boolean;
  compact?: boolean;
  highlightIds?: number[];
}

const STATUS_META = {
  normal: {
    label: 'Scheduled',
    badgeClass: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dotClass: 'bg-[#16A34A]',
    rowClass: 'hover:bg-slate-50/80',
    icon: CheckCircle2,
  },
  rescheduled: {
    label: 'Updated',
    badgeClass: 'bg-blue-50 text-[#2563EB] border-blue-200',
    dotClass: 'bg-[#2563EB]',
    rowClass: 'bg-blue-50/55 hover:bg-blue-50',
    icon: RefreshCw,
  },
  disrupted: {
    label: 'Disrupted',
    badgeClass: 'bg-red-50 text-[#DC2626] border-red-200',
    dotClass: 'bg-[#DC2626]',
    rowClass: 'bg-red-50/55 hover:bg-red-50',
    icon: XCircle,
  },
  attention: {
    label: 'Needs Attention',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-[#F59E0B]',
    rowClass: 'bg-amber-50/55 hover:bg-amber-50',
    icon: AlertTriangle,
  },
};

export function TimetableTable({
  timetable,
  validation,
  onResetDemo,
  resetting,
  compact = false,
  highlightIds = [],
}: TimetableTableProps) {
  const [inspectSlot, setInspectSlot] = useState<TimetableEntry | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* Card Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172554]">Today&apos;s Timetable</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Chronological schedule · Updates live after every validated modification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {validation && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                validation.status === 'conflict_free'
                  ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                  : validation.status === 'conflict_detected'
                  ? 'bg-red-50 text-[#DC2626] border-red-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {validation.status === 'conflict_free'
                ? 'Conflict-Free'
                : validation.status === 'conflict_detected'
                ? `${validation.conflicts.length} Conflict(s)`
                : 'Needs Confirmation'}
            </div>
          )}

          {onResetDemo && (
            <button
              onClick={() => setConfirmReset(true)}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              Reset Demo Data
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3">Time Slot</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Faculty</th>
              <th className="px-4 py-3">Room</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {timetable.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                  No timetable entries found. Click Reset Demo Data to restore the sample schedule.
                </td>
              </tr>
            ) : (
              timetable.map((slot) => {
                const meta = STATUS_META[slot.status] || STATUS_META.normal;
                const StatusIcon = meta.icon;
                const facultyChanged =
                  slot.original_faculty && slot.original_faculty !== slot.faculty_name;
                const roomChanged = slot.original_room && slot.original_room !== slot.room_name;
                const isHighlighted = highlightIds.includes(slot.id);

                return (
                  <tr
                    key={slot.id}
                    className={`transition ${meta.rowClass} ${
                      isHighlighted ? 'ring-2 ring-inset ring-[#2563EB]/40' : ''
                    }`}
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                        <span className="font-semibold text-[#172554] tabular-nums">
                          {slot.start_time}–{slot.end_time}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-[#172554] font-semibold text-xs">
                        {slot.class_name}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {slot.session_type === 'lab' ? (
                          <FlaskConical className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-800">{slot.subject}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className={`font-medium ${facultyChanged ? 'text-[#2563EB] font-bold' : 'text-slate-700'}`}>
                          {slot.faculty_name}
                        </span>
                        {facultyChanged && (
                          <span className="text-[11px] text-slate-400 line-through">
                            was {slot.original_faculty}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className={`font-medium ${roomChanged ? 'text-[#2563EB] font-bold' : 'text-slate-700'}`}>
                          {formatRoomLabel(slot.room_name)}
                        </span>
                        {roomChanged && (
                          <span className="text-[11px] text-slate-400 line-through">
                            was {formatRoomLabel(slot.original_room!)}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        onClick={() => setInspectSlot(slot)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        {slot.status === 'rescheduled' || slot.status === 'disrupted' ? 'Inspect' : 'Details'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      {!compact && (
        <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" /> No disruption
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Rescheduled / Updated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Disrupted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Requires attention
          </span>
        </div>
      )}

      {/* Inspection Modal */}
      {inspectSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold">
                  {inspectSlot.class_name} · {inspectSlot.subject}
                </h4>
                <p className="text-xs text-blue-200 mt-0.5">
                  {inspectSlot.start_time}–{inspectSlot.end_time} ·{' '}
                  {inspectSlot.session_type === 'lab' ? 'Laboratory Session' : 'Lecture'}
                </p>
              </div>
              <button
                onClick={() => setInspectSlot(null)}
                className="text-blue-200 hover:text-white p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {inspectSlot.original_faculty || inspectSlot.original_room ? (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Before
                    </div>
                    <div className="text-sm font-bold text-slate-700">
                      {inspectSlot.original_faculty || inspectSlot.faculty_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatRoomLabel(inspectSlot.original_room || inspectSlot.room_name)}
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5 text-[#2563EB] mx-auto hidden sm:block" />
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#2563EB] mb-1">
                      After (Live)
                    </div>
                    <div className="text-sm font-bold text-[#172554]">
                      {inspectSlot.faculty_name}
                    </div>
                    <div className="text-xs text-[#2563EB] font-medium">
                      {formatRoomLabel(inspectSlot.room_name)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Assigned Faculty</div>
                    <div className="font-bold text-[#172554]">{inspectSlot.faculty_name}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Assigned Room</div>
                    <div className="font-bold text-[#172554]">
                      {formatRoomLabel(inspectSlot.room_name)}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Modification / Status Reason
                </div>
                <p className="text-sm text-slate-700 bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 leading-relaxed">
                  {inspectSlot.modification_reason ||
                    'No disruptions reported for this timetable slot. Original assignment is active and conflict-free.'}
                </p>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  onClick={() => setInspectSlot(null)}
                  className="rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white px-4 py-2 text-sm font-semibold transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <h4 className="text-lg font-bold text-[#172554] mb-2">Reset Demo Data?</h4>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              This will restore the original 4-row sample timetable, clear all disruption history and notices, and reset faculty/room unavailability periods.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setConfirmReset(false);
                  onResetDemo?.();
                }}
                className="rounded-xl bg-[#DC2626] hover:bg-red-700 text-white px-4 py-2 text-sm font-semibold transition"
              >
                Yes, Reset Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
