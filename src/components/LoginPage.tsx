import { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck, CheckCircle2, Sparkles, X, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { ClassRescueLogo } from './Logo';
import { api, setStoredToken } from '../lib/api';
import type { User } from '../types';

interface LoginPageProps {
  onSuccess: (user: User) => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError('Please enter your email address or username.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(identifier.trim(), password, rememberMe);
      setStoredToken(res.token, rememberMe);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setIdentifier('coordinator@classrescue.edu');
    setPassword('ClassRescue@2026');
    setError(null);
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F8FAFC]">
      {/* Left Brand Panel */}
      <div className="relative lg:w-[52%] bg-gradient-to-br from-[#0f1b44] via-[#172554] to-[#1e3a8a] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between overflow-hidden">
        {/* Subtle decorative grid */}
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#2563EB]/25 blur-3xl pointer-events-none" />
        <div className="absolute -top-20 -left-20 h-64 w-64 rounded-full bg-indigo-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <ClassRescueLogo variant="light" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 my-10 lg:my-0 max-w-lg"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-blue-100 mb-6 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-blue-300" />
            AI-Powered Academic Scheduling Engine
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white mb-4">
            Resolve timetable disruptions in seconds — with zero clashes.
          </h1>
          <p className="text-blue-100/85 text-sm sm:text-base leading-relaxed mb-8">
            Describe faculty absences, lab outages, or room conflicts in everyday language. ClassRescue recommends valid replacements, runs deterministic conflict checks, updates your live schedule, and notifies students.
          </p>

          {/* Subtle Smart Timetable Illustration */}
          <div className="rounded-2xl bg-white/[0.08] border border-white/15 p-4 backdrop-blur-md shadow-2xl shadow-slate-950/30">
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-100">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Live Validation Preview
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/25">
                Conflict-Free
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-3 py-2">
                <span className="text-blue-200 font-medium w-24">10:00–11:00</span>
                <span className="text-white font-semibold flex-1">SY-A · DSA</span>
                <span className="text-blue-100/90">Patil · 301</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-3 py-2">
                <span className="text-blue-200 font-medium w-24">11:00–12:00</span>
                <span className="text-white font-semibold flex-1">SY-A · DBMS Lab</span>
                <span className="text-blue-100/90">Kulkarni · Lab 2</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#2563EB]/35 border border-blue-400/40 px-3 py-2">
                <span className="text-blue-100 font-medium w-24">11:00–12:00</span>
                <span className="text-white font-semibold flex-1 flex items-center gap-1.5">
                  SY-B · DSA
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/50 text-white">Updated</span>
                </span>
                <span className="text-emerald-200 font-semibold">Deshmukh · 303</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-3 py-2">
                <span className="text-blue-200 font-medium w-24">12:00–13:00</span>
                <span className="text-white font-semibold flex-1">SY-B · Maths</span>
                <span className="text-blue-100/90">Joshi · 302</span>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="relative z-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-blue-200/80">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            Deterministic Clash Engine
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-blue-300" />
            Persistent SQLite State
          </span>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className="w-full max-w-[430px] bg-white rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-200/60 p-7 sm:p-9"
        >
          <div className="mb-7">
            <h2 className="text-2xl font-bold tracking-tight text-[#172554]">Coordinator Sign In</h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Access your department timetable, AI assistant, and disruption controls.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-[#DC2626] flex items-start gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#DC2626] mt-1.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Email or Username
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="coordinator@classrescue.edu"
                  autoComplete="username"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 text-sm text-[#1E293B] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-11 py-2.5 text-sm text-[#1E293B] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-sm font-medium text-[#2563EB] hover:text-blue-700"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#172554] hover:bg-[#1e3a8a] text-white font-semibold py-2.5 px-4 shadow-md shadow-navy/15 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Optional Demo Testing Helper */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-[#172554]">Demo Coordinator Access</span>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="text-xs font-semibold text-[#2563EB] hover:text-blue-800 underline underline-offset-2"
                >
                  Auto-fill
                </button>
              </div>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Click <span className="font-semibold text-slate-800">Auto-fill</span> to populate the local demo coordinator account for testing, then press Sign In.
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between mb-3">
              <h3 className="text-lg font-bold text-[#172554]">Password Reset</h3>
              <button
                onClick={() => setShowForgotModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              For security in this local institution deployment, password resets are managed by your department IT administrator or configured via the <code className="px-1.5 py-0.5 rounded bg-slate-100 text-xs">DEMO_PASSWORD</code> environment variable on the server.
            </p>
            <button
              onClick={() => setShowForgotModal(false)}
              className="w-full rounded-xl bg-[#172554] text-white font-semibold py-2.5 text-sm hover:bg-[#1e3a8a] transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
