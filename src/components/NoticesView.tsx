import { useState } from 'react';
import { BellRing, Copy, Check, RefreshCw, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import type { StudentNotice } from '../types';

interface NoticesViewProps {
  notices: StudentNotice[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function NoticesView({ notices, onRefresh, onToast }: NoticesViewProps) {
  const [classFilter, setClassFilter] = useState('all');
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const classes = Array.from(new Set(notices.map((n) => n.class_name))).sort();
  const filtered =
    classFilter === 'all' ? notices : notices.filter((n) => n.class_name === classFilter);

  const handleCopy = async (n: StudentNotice) => {
    const text = drafts[n.id] ?? n.content;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(n.id);
      setTimeout(() => setCopiedId(null), 1800);
      onToast('success', 'Notice copied to clipboard.');
    } catch {
      onToast('error', 'Clipboard copy failed.');
    }
  };

  const handleSave = async (n: StudentNotice) => {
    const text = (drafts[n.id] ?? n.content).trim();
    if (!text) return;
    setBusyId(n.id);
    try {
      await api.updateNotice(n.id, text);
      onToast('success', 'Notice text saved.');
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Failed to save notice.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerate = async (n: StudentNotice) => {
    setBusyId(n.id);
    try {
      const res = await api.regenerateNotice(n.id);
      setDrafts((prev) => ({ ...prev, [n.id]: res.notice.content }));
      onToast('success', 'Notice regenerated from latest timetable state.');
      await onRefresh();
    } catch (err: any) {
      onToast('error', err.message || 'Failed to regenerate notice.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
            <BellRing className="h-6 w-6 text-[#2563EB]" />
            Generated Student Notices
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Edit, copy, regenerate, and organize official student timetable updates class-wise.
          </p>
        </div>

        {classes.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setClassFilter('all')}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                classFilter === 'all'
                  ? 'bg-[#172554] text-white border-[#172554]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All ({notices.length})
            </button>
            {classes.map((cls) => (
              <button
                key={cls}
                onClick={() => setClassFilter(cls)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                  classFilter === cls
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-12 text-center">
          <BellRing className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-[#172554]">No Notices Generated Yet</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Apply a validated timetable modification in the AI Timetable Assistant to automatically generate an official student notice.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((n) => {
            const currentText = drafts[n.id] ?? n.content;
            const isDirty = drafts[n.id] !== undefined && drafts[n.id] !== n.content;
            return (
              <div
                key={n.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md bg-[#172554] text-white px-2.5 py-0.5 text-xs font-bold">
                      {n.class_name}
                    </span>
                    <span className="text-sm font-bold text-[#172554]">{n.subject}</span>
                    <span className="text-xs text-slate-500 tabular-nums">{n.time_slot}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        n.notice_type === 'updated'
                          ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {n.notice_type === 'updated' ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Final Change Notice
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3 w-3" /> Unresolved Disruption
                        </>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(n.updated_at).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <textarea
                    rows={3}
                    value={currentText}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [n.id]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-800 leading-relaxed outline-none focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleCopy(n)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold transition"
                    >
                      {copiedId === n.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === n.id ? 'Copied!' : 'Copy to Clipboard'}
                    </button>

                    <button
                      onClick={() => handleSave(n)}
                      disabled={busyId === n.id || !isDirty}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition disabled:opacity-45"
                    >
                      <Save className="h-3.5 w-3.5" /> Save Edits
                    </button>

                    <button
                      onClick={() => handleRegenerate(n)}
                      disabled={busyId === n.id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busyId === n.id ? 'animate-spin' : ''}`} />
                      Regenerate Notice
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
