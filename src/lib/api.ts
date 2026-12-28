import type {
  AIStatus,
  AnalysisResponse,
  DashboardData,
  DisruptionRecord,
  FacultyMember,
  RoomResource,
  StudentNotice,
  TimetableEntry,
  User,
  ValidationResult,
} from '../types';

const TOKEN_KEY = 'classrescue_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string, rememberMe: boolean) {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      payload?: any;
    };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export const api = {
  // Auth
  login: (identifier: string, password: string, rememberMe: boolean) =>
    request<{ token: string; user: User; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, rememberMe }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User; ai: AIStatus }>('/api/auth/me'),

  // Dashboard & Timetable
  dashboard: () => request<DashboardData>('/api/dashboard'),
  timetable: () => request<{ timetable: TimetableEntry[]; validation: ValidationResult }>('/api/timetable'),
  resetDemo: () =>
    request<{ ok: boolean; message: string; timetable: TimetableEntry[]; validation: ValidationResult }>(
      '/api/timetable/reset-demo',
      { method: 'POST' }
    ),

  // Disruptions
  analyzeDisruption: (payload: {
    message: string;
    disruptionId?: number;
    clarification?: { start_time: string; end_time: string; scope: string };
  }) =>
    request<AnalysisResponse>('/api/disruptions/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyModification: (
    disruptionId: number,
    payload: {
      slot_id: number;
      new_faculty: string;
      new_room: string;
      subject_confirmed: boolean;
    }
  ) =>
    request<{
      ok: boolean;
      message: string;
      modification: any;
      notice: StudentNotice;
      timetable: TimetableEntry[];
      validation: ValidationResult;
    }>(`/api/disruptions/${disruptionId}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rejectRecommendation: (disruptionId: number, recommendationKey: string) =>
    request<{
      ok: boolean;
      disruption_id: number;
      status: string;
      recommendations: any[];
      rejected_recommendations: string[];
    }>(`/api/disruptions/${disruptionId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ recommendation_key: recommendationKey }),
    }),

  createUnresolvedNotice: (disruptionId: number, slotId: number) =>
    request<{ ok: boolean; notice: StudentNotice; timetable: TimetableEntry[] }>(
      `/api/disruptions/${disruptionId}/unresolved-notice`,
      {
        method: 'POST',
        body: JSON.stringify({ slot_id: slotId }),
      }
    ),

  history: (params?: { status?: string; type?: string; date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.type && params.type !== 'all') qs.set('type', params.type);
    if (params?.date) qs.set('date', params.date);
    const s = qs.toString();
    return request<{ disruptions: DisruptionRecord[] }>(`/api/disruptions${s ? `?${s}` : ''}`);
  },

  // Notices
  notices: () => request<{ notices: StudentNotice[] }>('/api/notices'),
  updateNotice: (id: number, content: string) =>
    request<{ ok: boolean; notice: StudentNotice }>(`/api/notices/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  regenerateNotice: (id: number) =>
    request<{ ok: boolean; notice: StudentNotice }>(`/api/notices/${id}/regenerate`, {
      method: 'POST',
    }),

  // Faculty
  faculty: () => request<{ faculty: FacultyMember[] }>('/api/faculty'),
  createFaculty: (data: Partial<FacultyMember>) =>
    request<{ ok: boolean; faculty: FacultyMember }>('/api/faculty', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateFaculty: (id: number, data: Partial<FacultyMember>) =>
    request<{ ok: boolean; faculty: FacultyMember }>(`/api/faculty/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteFaculty: (id: number) =>
    request<{ ok: boolean }>(`/api/faculty/${id}`, { method: 'DELETE' }),

  // Rooms
  rooms: () => request<{ rooms: RoomResource[] }>('/api/rooms'),
  createRoom: (data: Partial<RoomResource>) =>
    request<{ ok: boolean; room: RoomResource }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateRoom: (id: number, data: Partial<RoomResource>) =>
    request<{ ok: boolean; room: RoomResource }>(`/api/rooms/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteRoom: (id: number) =>
    request<{ ok: boolean }>(`/api/rooms/${id}`, { method: 'DELETE' }),

  // Settings
  settings: () => request<{ settings: Record<string, string>; ai: AIStatus }>('/api/settings'),
  updateSettings: (data: Record<string, string>) =>
    request<{ ok: boolean; settings: Record<string, string> }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

export function formatRoomLabel(roomName: string) {
  if (/^lab/i.test(roomName)) return roomName;
  return `Room ${roomName}`;
}

export function formatTimeRange12h(start: string, end: string) {
  const fmt = (hhmm: string) => {
    const [hS, mS] = hhmm.split(':');
    const h = Number(hS);
    const m = Number(mS);
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}
