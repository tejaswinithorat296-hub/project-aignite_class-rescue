import { useState, useEffect } from 'react';
import { History, Filter, Eye, X, CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import { api, formatRoomLabel } from '../lib/api';
import type { DisruptionRecord } from '../types';

export function HistoryView() {
  const [records, setRecords] = useState<DisruptionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<DisruptionRecord | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.history({
        status: statusFilter,
        type: typeFilter,
        date: dateFilter || undefined,
      });
      setRecords(res.disruptions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, typeFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
          <History className="h-6 w-6 text-[#2563EB]" />
          Disruption History &amp; Audit Log
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Complete chronological audit trail of every disruption, validation check, and coordinator action.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
          <Filter className="h-3.5 w-3.5" /> Filters
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#2563EB]"
        >
          <option value="all">All Statuses</option>
          <option value="resolved">Resolved</option>
          <option value="unresolved">Unresolved / Pending</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#2563EB]"
        >
          <option value="all">All Types</option>
          <option value="faculty">Faculty</option>
          <option value="classroom">Classroom</option>
          <option value="laboratory">Laboratory</option>
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#2563EB]"
        />
        {(statusFilter !== 'all' || typeFilter !== 'all' || dateFilter) && (
          <button
            onClick={() => {
              setStatusFilter('all');
              setTypeFilter('all');
              setDateFilter('');
            }}
            className="text-xs font-semibold text-[#2563EB] hover:underline ml-auto"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-4 py-3">User Message</th>
                <th className="px-4 py-3">Type / Resource</th>
                <th className="px-4 py-3">Affected</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    Loading disruption history...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No disruption records match your filters.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800 max-w-xs truncate">
                      “{r.user_message}”
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="capitalize text-xs font-semibold text-slate-600">
                        {r.disruption_type}
                      </span>{' '}
                      <span className="text-xs font-bold text-[#172554]">
                        {r.resource_name || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {r.affected_classes.length} class(es)
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          r.status === 'resolved'
                            ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                            : r.status === 'clarification_needed'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-red-50 text-[#DC2626] border-red-200'
                        }`}
                      >
                        {r.status === 'resolved' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : r.status === 'clarification_needed' ? (
                          <HelpCircle className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {r.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => setSelected(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200">
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between sticky top-0">
              <div>
                <h3 className="text-base font-bold">Audit Record #{selected.id}</h3>
                <p className="text-xs text-blue-200">
                  {new Date(selected.created_at).toLocaleString()} · Parser: {selected.parser_mode.toUpperCase()}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-blue-200 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Original User Message
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 font-medium text-slate-800">
                  “{selected.user_message}”
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-400 font-semibold">Type</div>
                  <div className="font-bold text-[#172554] capitalize mt-0.5">{selected.disruption_type}</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-400 font-semibold">Resource</div>
                  <div className="font-bold text-[#172554] mt-0.5">{selected.resource_name || '—'}</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-400 font-semibold">Window</div>
                  <div className="font-bold text-[#172554] mt-0.5 tabular-nums">
                    {selected.start_time && selected.end_time
                      ? `${selected.start_time}–${selected.end_time}`
                      : 'Unspecified'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-400 font-semibold">Status</div>
                  <div className="font-bold text-[#172554] capitalize mt-0.5">
                    {selected.status.replace('_', ' ')}
                  </div>
                </div>
              </div>

              {selected.applied_modification && selected.applied_modification.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#16A34A] mb-1.5">
                    Final Applied Modification
                  </div>
                  {selected.applied_modification.map((m, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs space-y-1"
                    >
                      <div className="font-bold text-[#172554]">
                        {m.class_name} · {m.subject} ({m.start_time}–{m.end_time})
                      </div>
                      <div className="text-slate-700">
                        Before: <strong>{m.before.faculty_name}</strong> ({formatRoomLabel(m.before.room_name)}) → After:{' '}
                        <strong className="text-[#16A34A]">{m.after.faculty_name}</strong> (
                        {formatRoomLabel(m.after.room_name)})
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selected.rejected_recommendations.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-1">
                    Rejected Recommendations
                  </div>
                  <div className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    {selected.rejected_recommendations.join(', ')}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Coordinator Action
                </div>
                <p className="text-xs text-slate-700">
                  {selected.coordinator_action || 'Analyzed by coordinator.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
