import { useState, useEffect } from 'react';
import { Settings, Save, RotateCcw, Sparkles, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { AIStatus } from '../types';

interface SettingsViewProps {
  aiStatus: AIStatus | null;
  onResetDemo: () => void;
  resetting: boolean;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
  onSaved: () => Promise<void>;
}

export function SettingsView({
  aiStatus,
  onResetDemo,
  resetting,
  onToast,
  onSaved,
}: SettingsViewProps) {
  const [form, setForm] = useState({
    college_name: '',
    department_name: '',
    day_start: '10:00',
    day_end: '13:00',
    academic_term: '',
    notice_signature: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.settings().then((res) => {
      setForm({
        college_name: res.settings.college_name || '',
        department_name: res.settings.department_name || '',
        day_start: res.settings.day_start || '10:00',
        day_end: res.settings.day_end || '13:00',
        academic_term: res.settings.academic_term || '',
        notice_signature: res.settings.notice_signature || '',
      });
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(form);
      onToast('success', 'Settings saved successfully.');
      await onSaved();
    } catch (err: any) {
      onToast('error', err.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
          <Settings className="h-6 w-6 text-[#2563EB]" />
          Settings
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Institution metadata, schedule day bounds, and AI engine diagnostics.
        </p>
      </div>

      {/* AI Engine Status Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#172554]">AI Disruption Parser Status</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Active engine: <strong>{aiStatus?.provider || 'Deterministic Demo NLP Parser'}</strong> (
                <code>{aiStatus?.model || 'local-rule-engine-v1'}</code>)
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {aiStatus?.configured
                  ? 'External LLM credentials are configured securely on the backend server.'
                  : 'No GEMINI_API_KEY or OPENAI_API_KEY is set on the server. ClassRescue transparently uses its deterministic local parser so every scenario works offline without faking API calls.'}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border shrink-0 ${
              aiStatus?.configured
                ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {aiStatus?.configured ? 'Live API' : 'Demo Mode'}
          </span>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
          Conflict validation always runs independently on the backend via interval-overlap checks.
        </div>
      </div>

      {/* Institution Settings Form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4">
        <h3 className="text-base font-bold text-[#172554]">Institution &amp; Schedule Configuration</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">College Name</label>
            <input
              value={form.college_name}
              onChange={(e) => setForm({ ...form, college_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
            <input
              value={form.department_name}
              onChange={(e) => setForm({ ...form, department_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Term</label>
            <input
              value={form.academic_term}
              onChange={(e) => setForm({ ...form, academic_term: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Day Start</label>
              <input
                type="time"
                value={form.day_start}
                onChange={(e) => setForm({ ...form, day_start: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Day End</label>
              <input
                type="time"
                value={form.day_end}
                onChange={(e) => setForm({ ...form, day_end: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Notice Signature</label>
          <input
            value={form.notice_signature}
            onChange={(e) => setForm({ ...form, notice_signature: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white font-semibold px-5 py-2.5 text-sm transition disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={resetting}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] font-semibold px-4 py-2.5 text-sm transition"
          >
            <RotateCcw className={`h-4 w-4 ${resetting ? 'animate-spin' : ''}`} />
            Reset Demo Data
          </button>
        </div>
      </form>
    </div>
  );
}
