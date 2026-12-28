import { useState } from 'react';
import {
  CalendarClock,
  Users,
  UserX,
  DoorOpen,
  FlaskConical,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { TimetableTable } from './TimetableTable';
import type { DashboardData, NavPage } from '../types';

interface DashboardViewProps {
  data: DashboardData;
  onNavigate: (page: NavPage) => void;
  onQuickAnalyze: (prompt: string) => void;
  onResetDemo: () => void;
  resetting: boolean;
}

export function DashboardView({
  data,
  onNavigate,
  onQuickAnalyze,
  onResetDemo,
  resetting,
}: DashboardViewProps) {
  const [quickPrompt, setQuickPrompt] = useState('');
  const { stats, timetable, validation, recentDisruptions } = data;

  const cards = [
    {
      label: 'Total Classes Today',
      value: stats.totalClassesToday,
      icon: CalendarClock,
      color: 'text-[#172554] bg-indigo-50 border-indigo-100',
    },
    {
      label: 'Total Faculty Available',
      value: stats.totalFacultyAvailable,
      icon: Users,
      color: 'text-[#16A34A] bg-emerald-50 border-emerald-100',
    },
    {
      label: 'Faculty Unavailable',
      value: stats.facultyCurrentlyUnavailable,
      icon: UserX,
      color: 'text-[#DC2626] bg-red-50 border-red-100',
    },
    {
      label: 'Available Classrooms',
      value: stats.availableClassrooms,
      icon: DoorOpen,
      color: 'text-[#2563EB] bg-blue-50 border-blue-100',
    },
    {
      label: 'Available Laboratories',
      value: stats.availableLaboratories,
      icon: FlaskConical,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-100',
    },
    {
      label: 'Disruptions Resolved',
      value: stats.disruptionsResolved,
      icon: CheckCircle2,
      color: 'text-[#16A34A] bg-emerald-50 border-emerald-100',
    },
    {
      label: 'Pending Disruptions',
      value: stats.pendingDisruptions,
      icon: AlertCircle,
      color: 'text-[#F59E0B] bg-amber-50 border-amber-100',
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    onQuickAnalyze(quickPrompt.trim());
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172554]">
            Coordinator Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.settings.department_name || 'Department of Computer Engineering'} ·{' '}
            {data.settings.academic_term || 'Current Term'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#16A34A] shadow-sm">
            <ShieldCheck className="h-4 w-4" />
            {validation.valid ? 'Schedule Validated: Zero Clashes' : `${validation.conflicts.length} Conflict(s) Detected`}
          </div>
          <button
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-sm font-semibold shadow-sm shadow-blue-600/20 transition"
          >
            <Sparkles className="h-4 w-4" />
            AI Assistant
          </button>
        </div>
      </div>

      {/* 7 Overview KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between"
            >
              <div className={`h-9 w-9 rounded-xl border flex items-center justify-center mb-3 ${card.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#172554] tabular-nums">
                  {card.value}
                </div>
                <div className="text-[11.5px] font-medium text-slate-500 leading-snug mt-0.5">
                  {card.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Central AI Disruption Input Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#2563EB] p-5 sm:p-6 text-white shadow-lg shadow-navy/15">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-5">
          <div className="lg:w-[36%]">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-blue-100 mb-2.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              AI Timetable Assistant
            </div>
            <h2 className="text-lg font-bold tracking-tight">
              Facing a sudden absence or room issue?
            </h2>
            <p className="text-xs text-blue-100/85 mt-1 leading-relaxed">
              Type the disruption naturally. ClassRescue checks live availability and validates zero conflicts before updating.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder='Describe the scheduling problem... e.g. Patil sir is on leave after 11.'
              className="flex-1 rounded-xl bg-white text-[#1E293B] placeholder:text-slate-400 px-4 py-3 text-sm font-medium outline-none focus:ring-4 focus:ring-blue-300/40"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#172554] font-bold px-5 py-3 text-sm whitespace-nowrap transition shadow-sm"
            >
              Analyze Disruption
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="relative z-10 mt-3.5 flex flex-wrap gap-2">
          {[
            'Patil sir is on leave after 11.',
            'Lab 2 PCs are down today.',
            'Room 302 is unavailable from 12 PM.',
            'Joshi sir is unavailable.',
          ].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onQuickAnalyze(ex)}
              className="rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1 text-[11.5px] font-medium text-blue-50 transition"
            >
              “{ex}”
            </button>
          ))}
        </div>
      </div>

      {/* Today's Timetable Preview */}
      <TimetableTable
        timetable={timetable}
        validation={validation}
        onResetDemo={onResetDemo}
        resetting={resetting}
      />

      {/* Recent Disruptions Summary */}
      {recentDisruptions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-base font-bold text-[#172554]">Recent Disruption Activity</h3>
            <button
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View full history
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentDisruptions.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">“{d.user_message}”</div>
                  <div className="text-xs text-slate-500 mt-0.5 capitalize">
                    {d.disruption_type} · {d.resource_name || 'Unmatched'}
                    {d.start_time && d.end_time ? ` · ${d.start_time}–${d.end_time}` : ''}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                    d.status === 'resolved'
                      ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                      : d.status === 'clarification_needed'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-red-50 text-[#DC2626] border-red-200'
                  }`}
                >
                  {d.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
