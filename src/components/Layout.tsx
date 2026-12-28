import { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  CalendarClock,
  Sparkles,
  Users,
  Building2,
  History,
  BellRing,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  ChevronDown,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ClassRescueLogo } from './Logo';
import type { AIStatus, NavPage, StudentNotice, User } from '../types';

interface LayoutProps {
  user: User;
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onLogout: () => void;
  notices: StudentNotice[];
  aiStatus: AIStatus | null;
  pendingCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'timetable', label: "Today's Timetable", icon: CalendarClock },
  { id: 'assistant', label: 'AI Timetable Assistant', icon: Sparkles },
  { id: 'faculty', label: 'Faculty Management', icon: Users },
  { id: 'rooms', label: 'Room & Lab Management', icon: Building2 },
  { id: 'history', label: 'Disruption History', icon: History },
  { id: 'notices', label: 'Generated Notices', icon: BellRing },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  user,
  activePage,
  onNavigate,
  onLogout,
  notices,
  aiStatus,
  pendingCount,
  children,
}: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const initials = user.full_name
    .split(' ')
    .filter((p) => !p.endsWith('.'))
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || 'CR';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#1E293B]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[260px] bg-[#172554] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <ClassRescueLogo variant="light" />
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-blue-200 hover:text-white p-1"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-md shadow-blue-950/30'
                    : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-white' : 'text-blue-300'}`} />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.id === 'assistant' && pendingCount > 0 && (
                  <span className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold bg-[#F59E0B] text-slate-950">
                    {pendingCount}
                  </span>
                )}
                {item.id === 'notices' && notices.length > 0 && (
                  <span className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold bg-white/15 text-white">
                    {notices.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* AI Engine Mode Indicator */}
        <div className="px-4 py-3 mx-3 mb-3 rounded-xl bg-white/[0.07] border border-white/10 text-xs">
          <div className="flex items-center gap-2 text-blue-100 font-semibold mb-1">
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus?.configured ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {aiStatus?.configured ? `${aiStatus.provider}` : 'Demo NLP Mode'}
          </div>
          <p className="text-[11px] text-blue-200/75 leading-snug">
            {aiStatus?.configured
              ? `Live LLM parsing active (${aiStatus.model}).`
              : 'No external API key set. Using deterministic local parser.'}
          </p>
        </div>

        <div className="px-3 pb-4 border-t border-white/10 pt-3">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-blue-100/80 hover:bg-red-500/20 hover:text-red-200 transition"
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex lg:hidden">
              <ClassRescueLogo compact />
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-600 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200/70">
              <CalendarDays className="h-4 w-4 text-[#2563EB] shrink-0" />
              <span className="truncate">{todayFormatted}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Notification Bell */}
            <div className="relative" ref={bellRef}>
              <button
                onClick={() => {
                  setBellOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {(notices.length > 0 || pendingCount > 0) && (
                  <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-[#DC2626] ring-2 ring-white" />
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-30">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-[#172554]">Notifications</span>
                    <button
                      onClick={() => {
                        setBellOpen(false);
                        onNavigate('notices');
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notices.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500">
                        No timetable notices generated yet.
                      </div>
                    ) : (
                      notices.slice(0, 5).map((n) => (
                        <div key={n.id} className="px-4 py-3 hover:bg-slate-50 transition">
                          <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                            {n.notice_type === 'updated' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                            )}
                            <span className="text-[#172554]">
                              {n.class_name} · {n.subject}
                            </span>
                            <span className="text-slate-400 font-normal ml-auto">{n.time_slot}</span>
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2">{n.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Coordinator Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setBellOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-slate-100 transition border border-transparent hover:border-slate-200"
              >
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-[#172554] to-[#2563EB] text-white text-xs font-bold flex items-center justify-center shadow-sm">
                  {initials}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="text-xs font-bold text-[#172554]">{user.full_name}</div>
                  <div className="text-[11px] text-slate-500">{user.role}</div>
                </div>
                <ChevronDown className="h-4 w-4 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-30">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <div className="text-xs font-bold text-[#172554]">{user.full_name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                  </div>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      onNavigate('settings');
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    Settings
                  </button>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-[#DC2626] hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
