import { useState, useEffect } from 'react';
import {
  Sparkles,
  Loader2,
  Send,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ShieldCheck,
  Code2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  BellRing,
  Clock,
  ThumbsDown,
  Copy,
  Check,
  Info,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, formatRoomLabel } from '../lib/api';
import { TimetableTable } from './TimetableTable';
import type {
  AIStatus,
  AnalysisResponse,
  RecommendationCandidate,
  StudentNotice,
  TimetableEntry,
  ValidationResult,
} from '../types';

interface AIAssistantViewProps {
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
  timetable: TimetableEntry[];
  validation: ValidationResult;
  aiStatus: AIStatus | null;
  onDataChanged: () => Promise<void>;
  onResetDemo: () => void;
  resetting: boolean;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const EXAMPLE_PROMPTS = [
  'Patil sir is on leave after 11.',
  "Patil sir won't be available post 11.",
  'Kulkarni sir is absent today.',
  'Lab 2 PCs are down today.',
  'Room 302 is unavailable from 12 PM.',
  'Joshi sir is unavailable.',
  'Joshi sir cannot take the afternoon lecture.',
];

export function AIAssistantView({
  initialPrompt,
  onClearInitialPrompt,
  timetable,
  validation,
  aiStatus,
  onDataChanged,
  onResetDemo,
  resetting,
  onToast,
}: AIAssistantViewProps) {
  const [message, setMessage] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clarification state
  const [customStart, setCustomStart] = useState('11:00');
  const [customEnd, setCustomEnd] = useState('13:00');

  // Confirmation checkboxes keyed by recommendation candidate key
  const [confirmedKeys, setConfirmedKeys] = useState<Record<string, boolean>>({});
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const [rejectingKey, setRejectingKey] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<StudentNotice | null>(null);
  const [copied, setCopied] = useState(false);
  const [unresolvedLoadingSlot, setUnresolvedLoadingSlot] = useState<number | null>(null);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setMessage(initialPrompt);
      onClearInitialPrompt?.();
      runAnalysis(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const runAnalysis = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) {
      setError('Please describe the scheduling disruption before analyzing.');
      return;
    }
    setError(null);
    setAppliedNotice(null);
    setConfirmedKeys({});
    setAnalyzing(true);
    try {
      const res = await api.analyzeDisruption({ message: clean });
      setAnalysis(res);
    } catch (err: any) {
      setError(err.message || 'Failed to analyze disruption.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleClarify = async (start_time: string, end_time: string, scope: string) => {
    if (!analysis) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeDisruption({
        message: message || '',
        disruptionId: analysis.disruption_id,
        clarification: { start_time, end_time, scope },
      });
      setAnalysis(res);
    } catch (err: any) {
      setError(err.message || 'Failed to apply clarification.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApply = async (cand: RecommendationCandidate) => {
    if (!analysis) return;
    const isConfirmed = Boolean(confirmedKeys[cand.key]);

    if (cand.requires_confirmation && !isConfirmed) {
      onToast('info', 'Please check the subject compatibility confirmation box first.');
      return;
    }

    setApplyingKey(cand.key);
    setError(null);
    try {
      const res = await api.applyModification(analysis.disruption_id, {
        slot_id: cand.slot_id,
        new_faculty: cand.after.faculty_name,
        new_room: cand.after.room_name,
        subject_confirmed: isConfirmed,
      });

      setAppliedNotice(res.notice);
      onToast('success', res.message || 'Timetable successfully updated. All conflict checks passed.');
      await onDataChanged();

      // Update local analysis state to show resolved state
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              status: 'resolved',
              validation: res.validation,
              recommendations: prev.recommendations.map((g) =>
                g.slot_id === cand.slot_id ? { ...g, primary: null, message: 'Applied successfully.' } : g
              ),
            }
          : null
      );
    } catch (err: any) {
      setError(err.message || 'Failed to apply modification.');
      onToast('error', err.message || 'Modification rejected by validation engine.');
    } finally {
      setApplyingKey(null);
    }
  };

  const handleReject = async (cand: RecommendationCandidate) => {
    if (!analysis) return;
    setRejectingKey(cand.key);
    setError(null);
    try {
      const res = await api.rejectRecommendation(analysis.disruption_id, cand.key);
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              status: res.status,
              recommendations: res.recommendations,
            }
          : null
      );
      onToast('info', 'Recommendation rejected. Checking remaining valid alternatives...');
    } catch (err: any) {
      setError(err.message || 'Failed to reject recommendation.');
    } finally {
      setRejectingKey(null);
    }
  };

  const handleGenerateUnresolvedNotice = async (slotId: number) => {
    if (!analysis) return;
    setUnresolvedLoadingSlot(slotId);
    try {
      const res = await api.createUnresolvedNotice(analysis.disruption_id, slotId);
      setAppliedNotice(res.notice);
      await onDataChanged();
      onToast('info', 'Unresolved disruption notice generated without fabricating a replacement.');
    } catch (err: any) {
      onToast('error', err.message || 'Could not generate unresolved notice.');
    } finally {
      setUnresolvedLoadingSlot(null);
    }
  };

  const copyNotice = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      onToast('success', 'Student notice copied to clipboard.');
    } catch {
      onToast('error', 'Clipboard copy failed.');
    }
  };

  const handleClear = () => {
    setMessage('');
    setAnalysis(null);
    setError(null);
    setAppliedNotice(null);
    setConfirmedKeys({});
  };

  // Compute step states for workflow progress bar
  const stepUnderstand = analysis ? 'done' : analyzing ? 'active' : 'pending';
  const stepIdentify =
    analysis && analysis.status !== 'clarification_needed' ? 'done' : analysis ? 'active' : 'pending';
  const stepRecommend =
    analysis && analysis.status !== 'clarification_needed'
      ? analysis.recommendations.length > 0
        ? 'done'
        : 'active'
      : 'pending';
  const stepApply =
    analysis?.status === 'resolved'
      ? 'done'
      : analysis?.recommendations.some((r) => r.has_solution)
      ? 'active'
      : 'pending';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172554] flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-[#2563EB]" />
            AI Timetable Assistant
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Describe scheduling disruptions in natural language. Every change passes deterministic conflict checks.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border ${
            aiStatus?.configured
              ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              aiStatus?.configured ? 'bg-[#16A34A]' : 'bg-[#F59E0B]'
            }`}
          />
          {aiStatus?.configured
            ? `Live AI: ${aiStatus.provider}`
            : 'Demo Mode: Deterministic NLP Parser'}
        </span>
      </div>

      {/* Main Input Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6">
        <label className="block text-sm font-bold text-[#172554] mb-2">
          Describe the scheduling disruption
        </label>
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              runAnalysis(message);
            }
          }}
          placeholder="Describe the scheduling problem... e.g. Patil sir is on leave after 11."
          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-[#1E293B] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 outline-none transition resize-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => runAnalysis(message)}
              disabled={analyzing || !message.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm shadow-sm shadow-blue-600/20 transition disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Disruption...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Analyze Disruption
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 text-sm transition"
            >
              <Trash2 className="h-4 w-4 text-slate-400" />
              Clear
            </button>
          </div>
          <span className="text-[11.5px] text-slate-400">Tip: Press Ctrl + Enter to analyze</span>
        </div>

        {/* Example Prompts */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Quick Example Scenarios
          </div>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setMessage(prompt);
                  runAnalysis(prompt);
                }}
                className="rounded-full border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-[#2563EB] px-3 py-1.5 text-xs font-medium text-slate-600 transition"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Step-by-step Workflow Tracker */}
      {(analysis || analyzing) && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-5 py-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: '1. Understand Input', state: stepUnderstand },
              { label: '2. Identify Affected', state: stepIdentify },
              { label: '3. Validate Options', state: stepRecommend },
              { label: '4. Apply & Notify', state: stepApply },
            ].map((s) => (
              <div
                key={s.label}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border ${
                  s.state === 'done'
                    ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                    : s.state === 'active'
                    ? 'bg-blue-50 text-[#2563EB] border-blue-200'
                    : 'bg-slate-50 text-slate-400 border-slate-200/80'
                }`}
              >
                {s.state === 'done' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : s.state === 'active' ? (
                  <Loader2 className={`h-4 w-4 shrink-0 ${analyzing ? 'animate-spin' : ''}`} />
                ) : (
                  <Clock className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-5 py-4 text-sm text-[#DC2626] flex items-start gap-3">
          <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Action Blocked</div>
            <div className="mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {/* Applied Success Notice Banner */}
      <AnimatePresence>
        {appliedNotice && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 text-[#16A34A] font-bold text-sm">
                <BellRing className="h-4.5 w-4.5" />
                {appliedNotice.notice_type === 'updated'
                  ? 'Timetable Updated & Student Notice Generated'
                  : 'Unresolved Disruption Notice Generated'}
              </div>
              <button
                onClick={() => copyNotice(appliedNotice.content)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100/50 px-3 py-1 text-xs font-semibold text-emerald-800 transition"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Notice'}
              </button>
            </div>
            <p className="text-sm text-slate-800 bg-white rounded-xl border border-emerald-100 px-4 py-3 leading-relaxed">
              {appliedNotice.content}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Analysis Output */}
      {analysis && (
        <div className="space-y-5">
          {/* Extracted Structured JSON Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-sm">
                <span className="font-bold text-[#172554]">Extracted Disruption:</span>
                <span className="rounded-full bg-indigo-50 text-[#172554] border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold capitalize">
                  {analysis.parsed.disruption_type}
                </span>
                {analysis.parsed.resource_name && (
                  <span className="rounded-full bg-blue-50 text-[#2563EB] border border-blue-200 px-2.5 py-0.5 text-xs font-bold">
                    {analysis.parsed.resource_name}
                  </span>
                )}
                {analysis.parsed.start_time && analysis.parsed.end_time ? (
                  <span className="rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                    {analysis.parsed.start_time}–{analysis.parsed.end_time}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
                    Time unspecified
                  </span>
                )}
                <span className="text-xs text-slate-400">
                  Parser: <strong className="text-slate-600 uppercase">{analysis.parsed.parser_mode}</strong>
                </span>
              </div>
              <button
                onClick={() => setShowJson((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#172554]"
              >
                <Code2 className="h-3.5 w-3.5" />
                {showJson ? 'Hide JSON' : 'View JSON'}
                {showJson ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
            {analysis.parsed.fallback_reason && (
              <div className="px-5 pb-3 text-xs text-amber-700 flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 shrink-0" />
                {analysis.parsed.fallback_reason}
              </div>
            )}
            {showJson && (
              <pre className="bg-slate-900 text-emerald-300 text-xs p-4 overflow-x-auto border-t border-slate-800">
                {JSON.stringify(
                  {
                    disruption_type: analysis.parsed.disruption_type,
                    resource_name: analysis.parsed.resource_name,
                    start_time: analysis.parsed.start_time,
                    end_time: analysis.parsed.end_time,
                    date: analysis.parsed.date,
                    confidence: analysis.parsed.confidence,
                    parser_mode: analysis.parsed.parser_mode,
                    needs_clarification: analysis.parsed.needs_clarification,
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>

          {/* Ambiguous Input Clarification Dialog */}
          {analysis.status === 'clarification_needed' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <HelpCircle className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <h3 className="text-base font-bold text-amber-950">Clarification Required</h3>
                  <p className="text-sm text-amber-900 mt-1 leading-relaxed">
                    {analysis.parsed.clarification_question}
                  </p>
                  <p className="text-xs text-amber-800/80 mt-1.5">
                    ClassRescue never assumes missing schedule details or modifies the timetable until you confirm.
                  </p>

                  {analysis.parsed.resource_name && (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => handleClarify('10:00', '13:00', 'full_day')}
                        disabled={analyzing}
                        className="rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white text-xs font-semibold px-4 py-2.5 transition"
                      >
                        Full Day (10:00–13:00)
                      </button>
                      <div className="flex items-center gap-2 bg-white rounded-xl border border-amber-200 px-3 py-1.5">
                        <span className="text-xs font-semibold text-slate-600">Specific time:</span>
                        <input
                          type="time"
                          value={customStart}
                          onChange={(e) => setCustomStart(e.target.value)}
                          className="text-xs font-semibold text-[#172554] outline-none"
                        />
                        <span className="text-xs text-slate-400">to</span>
                        <input
                          type="time"
                          value={customEnd}
                          onChange={(e) => setCustomEnd(e.target.value)}
                          className="text-xs font-semibold text-[#172554] outline-none"
                        />
                        <button
                          onClick={() => handleClarify(customStart, customEnd, 'period')}
                          disabled={analyzing}
                          className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 ml-1 transition"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Affected vs Unaffected Classes Panel */}
          {analysis.status !== 'clarification_needed' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Affected */}
              <div className="bg-white rounded-2xl border border-red-200/80 shadow-sm p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#DC2626] flex items-center gap-2">
                    <XCircle className="h-4 w-4" />
                    Affected Classes ({analysis.affected_classes.length})
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626]">
                    Action Needed
                  </span>
                </div>
                {analysis.affected_classes.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl">
                    No scheduled classes overlap with this disruption window.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analysis.affected_classes.map((slot) => (
                      <div
                        key={slot.id}
                        className="rounded-xl border border-red-100 bg-red-50/50 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-[#172554] mb-1">
                          <span>
                            {slot.class_name} · {slot.subject}
                          </span>
                          <span className="tabular-nums text-[#DC2626]">
                            {slot.start_time}–{slot.end_time}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Original: <strong>{slot.faculty_name}</strong> ·{' '}
                          <strong>{formatRoomLabel(slot.room_name)}</strong>
                        </div>
                        <div className="text-red-700 mt-1">{slot.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unaffected */}
              <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-sm p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#16A34A] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    Unaffected Classes ({analysis.unaffected_classes.length})
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#16A34A]">
                    Unchanged
                  </span>
                </div>
                <div className="space-y-2">
                  {analysis.unaffected_classes.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800">
                          {slot.class_name} · {slot.subject}
                        </span>
                        <span className="text-slate-500 ml-2">
                          {slot.faculty_name} · {formatRoomLabel(slot.room_name)}
                        </span>
                      </div>
                      <span className="tabular-nums text-slate-500 font-medium shrink-0">
                        {slot.start_time}–{slot.end_time}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recommendation Cards */}
          {analysis.recommendations.length > 0 && analysis.status !== 'resolved' && (
            <div className="space-y-4">
              {analysis.recommendations.map((rec) => (
                <div
                  key={rec.slot_id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
                >
                  <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#172554]">
                        Recommendation: {rec.class_name} · {rec.subject}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        ({rec.start_time}–{rec.end_time})
                      </span>
                    </div>

                    {rec.has_solution && rec.primary ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                          rec.primary.requires_confirmation
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                        }`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {rec.primary.requires_confirmation
                          ? 'Needs Confirmation'
                          : 'Conflict-Free: All Checks Passed'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-red-50 text-[#DC2626] border border-red-200">
                        <XCircle className="h-3.5 w-3.5" />
                        No Valid Replacement Available
                      </span>
                    )}
                  </div>

                  <div className="p-5">
                    {rec.has_solution && rec.primary ? (
                      <div className="space-y-4">
                        {/* BEFORE / AFTER Comparison */}
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Before
                            </div>
                            <div className="text-base font-bold text-slate-700">
                              {rec.primary.before.faculty_name}
                            </div>
                            <div className="text-xs font-medium text-slate-500">
                              {formatRoomLabel(rec.primary.before.room_name)}
                            </div>
                          </div>

                          <div className="flex items-center justify-center">
                            <div className="h-9 w-9 rounded-full bg-blue-50 text-[#2563EB] flex items-center justify-center">
                              <ArrowRight className="h-4.5 w-4.5" />
                            </div>
                          </div>

                          <div className="rounded-xl border-2 border-[#2563EB]/40 bg-blue-50/60 p-4">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#2563EB] mb-1">
                              After (Proposed)
                            </div>
                            <div className="text-base font-bold text-[#172554]">
                              {rec.primary.after.faculty_name}
                            </div>
                            <div className="text-xs font-semibold text-[#2563EB]">
                              {formatRoomLabel(rec.primary.after.room_name)}
                            </div>
                          </div>
                        </div>

                        {/* Status badges */}
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-[#16A34A] border border-emerald-200 px-3 py-1 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {rec.primary.availability_status}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-[#16A34A] border border-emerald-200 px-3 py-1 font-semibold">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            0 Faculty / Class / Room Clashes
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold border ${
                              rec.primary.subject_compatibility === 'verified'
                                ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {rec.primary.subject_compatibility === 'verified' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                            Subject Compatibility:{' '}
                            {rec.primary.subject_compatibility === 'verified'
                              ? 'Verified'
                              : rec.primary.subject_compatibility === 'unverified'
                              ? 'Unverified'
                              : 'Mismatch'}
                          </span>
                        </div>

                        {/* Explanation */}
                        <p className="text-sm text-slate-700 bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 leading-relaxed">
                          {rec.primary.reason}
                        </p>

                        {/* Coordinator confirmation checkbox when subject compatibility isn't configured */}
                        {rec.primary.requires_confirmation && (
                          <label className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(confirmedKeys[rec.primary.key])}
                              onChange={(e) =>
                                setConfirmedKeys((prev) => ({
                                  ...prev,
                                  [rec.primary!.key]: e.target.checked,
                                }))
                              }
                              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#2563EB] focus:ring-[#2563EB]"
                            />
                            <span className="text-xs font-medium text-amber-900 leading-relaxed">
                              I confirm that <strong>{rec.primary.after.faculty_name}</strong> is qualified to conduct{' '}
                              <strong>{rec.subject}</strong> for <strong>{rec.class_name}</strong>.
                            </span>
                          </label>
                        )}

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            onClick={() => handleApply(rec.primary!)}
                            disabled={
                              applyingKey === rec.primary.key ||
                              (rec.primary.requires_confirmation && !confirmedKeys[rec.primary.key])
                            }
                            className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-semibold px-5 py-2.5 text-sm shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {applyingKey === rec.primary.key ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            Apply Changes
                          </button>

                          <button
                            onClick={() => handleReject(rec.primary!)}
                            disabled={rejectingKey === rec.primary.key}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-[#DC2626] text-slate-700 font-semibold px-4 py-2.5 text-sm transition"
                          >
                            <ThumbsDown className="h-4 w-4" />
                            Reject Recommendation
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-[#DC2626] font-semibold flex items-start gap-2.5">
                          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                          <div>{rec.message}</div>
                        </div>

                        {rec.evaluated_reasons.length > 0 && (
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                              Why no replacement passed validation
                            </div>
                            <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                              {rec.evaluated_reasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <button
                          onClick={() => handleGenerateUnresolvedNotice(rec.slot_id)}
                          disabled={unresolvedLoadingSlot === rec.slot_id}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] hover:bg-amber-600 text-slate-950 font-semibold px-4 py-2.5 text-xs transition"
                        >
                          {unresolvedLoadingSlot === rec.slot_id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <BellRing className="h-4 w-4" />
                          )}
                          Flag Disrupted &amp; Generate Unresolved Notice
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Timetable Preview */}
      <TimetableTable
        timetable={timetable}
        validation={validation}
        onResetDemo={onResetDemo}
        resetting={resetting}
        highlightIds={analysis?.affected_classes?.map((c) => c.id) || []}
      />
    </div>
  );
}
