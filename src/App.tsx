import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, clearStoredToken, getStoredToken } from './lib/api';
import { LoginPage } from './components/LoginPage';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { TimetableTable } from './components/TimetableTable';
import { AIAssistantView } from './components/AIAssistantView';
import { FacultyView } from './components/FacultyView';
import { RoomsView } from './components/RoomsView';
import { HistoryView } from './components/HistoryView';
import { NoticesView } from './components/NoticesView';
import { SettingsView } from './components/SettingsView';
import type {
  AIStatus,
  DashboardData,
  FacultyMember,
  NavPage,
  RoomResource,
  StudentNotice,
  User,
} from './types';

interface Toast {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [rooms, setRooms] = useState<RoomResource[]>([]);
  const [notices, setNotices] = useState<StudentNotice[]>([]);
  const [resetting, setResetting] = useState(false);

  const [quickPrompt, setQuickPrompt] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const [dash, fac, rm, ntc] = await Promise.all([
        api.dashboard(),
        api.faculty(),
        api.rooms(),
        api.notices(),
      ]);
      setDashboard(dash);
      setAiStatus(dash.ai);
      setFaculty(fac.faculty);
      setRooms(rm.rooms);
      setNotices(ntc.notices);
    } catch (err: any) {
      if (err?.status === 401) {
        clearStoredToken();
        setUser(null);
      } else {
        pushToast('error', err.message || 'Failed to sync data from server.');
      }
    }
  }, [pushToast]);

  // Verify existing session on startup
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setAiStatus(res.ai);
      })
      .catch(() => {
        clearStoredToken();
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user, loadAllData]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    clearStoredToken();
    setUser(null);
    setDashboard(null);
    setActivePage('dashboard');
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await api.resetDemo();
      pushToast('success', res.message);
      await loadAllData();
    } catch (err: any) {
      pushToast('error', err.message || 'Failed to reset demo data.');
    } finally {
      setResetting(false);
    }
  };

  const handleQuickAnalyze = (prompt: string) => {
    setQuickPrompt(prompt);
    setActivePage('assistant');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] text-[#172554] gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563EB]" />
        <p className="text-sm font-semibold">Loading ClassRescue...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return (
    <>
      <Layout
        user={user}
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
        notices={notices}
        aiStatus={aiStatus}
        pendingCount={dashboard?.stats.pendingDisruptions || 0}
      >
        {!dashboard ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500 gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
            <span className="text-sm font-medium">Loading live schedule...</span>
          </div>
        ) : activePage === 'dashboard' ? (
          <DashboardView
            data={dashboard}
            onNavigate={setActivePage}
            onQuickAnalyze={handleQuickAnalyze}
            onResetDemo={handleResetDemo}
            resetting={resetting}
          />
        ) : activePage === 'timetable' ? (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#172554]">
                Today&apos;s Timetable
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Live, database-backed schedule with conflict-free validation and modification audit inspection.
              </p>
            </div>
            <TimetableTable
              timetable={dashboard.timetable}
              validation={dashboard.validation}
              onResetDemo={handleResetDemo}
              resetting={resetting}
            />
          </div>
        ) : activePage === 'assistant' ? (
          <AIAssistantView
            initialPrompt={quickPrompt}
            onClearInitialPrompt={() => setQuickPrompt('')}
            timetable={dashboard.timetable}
            validation={dashboard.validation}
            aiStatus={aiStatus}
            onDataChanged={loadAllData}
            onResetDemo={handleResetDemo}
            resetting={resetting}
            onToast={pushToast}
          />
        ) : activePage === 'faculty' ? (
          <FacultyView faculty={faculty} onRefresh={loadAllData} onToast={pushToast} />
        ) : activePage === 'rooms' ? (
          <RoomsView rooms={rooms} onRefresh={loadAllData} onToast={pushToast} />
        ) : activePage === 'history' ? (
          <HistoryView />
        ) : activePage === 'notices' ? (
          <NoticesView notices={notices} onRefresh={loadAllData} onToast={pushToast} />
        ) : (
          <SettingsView
            aiStatus={aiStatus}
            onResetDemo={handleResetDemo}
            resetting={resetting}
            onToast={pushToast}
            onSaved={loadAllData}
          />
        )}
      </Layout>

      {/* Toast Stack */}
      <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg text-sm font-medium flex items-start gap-2.5 ${
                t.type === 'success'
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : t.type === 'error'
                  ? 'bg-[#DC2626] text-white border-red-700'
                  : 'bg-[#172554] text-white border-navy-800'
              }`}
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 mt-0.5" />
              ) : t.type === 'error' ? (
                <AlertTriangle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4.5 w-4.5 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
