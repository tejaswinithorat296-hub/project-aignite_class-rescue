export type NavPage =
  | 'dashboard'
  | 'timetable'
  | 'assistant'
  | 'faculty'
  | 'rooms'
  | 'history'
  | 'notices'
  | 'settings';

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string;
  department: string;
}

export interface TimePeriod {
  start: string;
  end: string;
  reason?: string;
}

export interface AIStatus {
  mode: 'gemini' | 'openai' | 'demo';
  provider: string;
  model: string;
  configured: boolean;
}

export interface FacultyMember {
  id: number;
  name: string;
  title: string;
  department: string;
  email: string;
  qualified_subjects: string[];
  available_periods: TimePeriod[];
  unavailable_periods: TimePeriod[];
  is_active: boolean;
  notes: string;
  assigned_classes?: TimetableEntry[];
}

export interface RoomResource {
  id: number;
  name: string;
  type: 'Classroom' | 'Laboratory';
  capacity: number;
  equipment: string;
  available_periods: TimePeriod[];
  unavailable_periods: TimePeriod[];
  is_active: boolean;
  notes: string;
  assigned_sessions?: TimetableEntry[];
}

export interface TimetableEntry {
  id: number;
  day: string;
  start_time: string;
  end_time: string;
  class_name: string;
  subject: string;
  session_type: 'lecture' | 'lab';
  faculty_name: string;
  room_name: string;
  status: 'normal' | 'disrupted' | 'rescheduled' | 'attention';
  original_faculty: string | null;
  original_room: string | null;
  original_start_time: string | null;
  original_end_time: string | null;
  modification_reason: string | null;
  modified_by_disruption_id: number | null;
  subject_confirmation_status?: string | null;
  updated_at: string;
  affected?: boolean;
  reason?: string;
}

export interface ValidationIssue {
  type: string;
  severity?: 'error' | 'warning';
  slotIds: number[];
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  status: 'conflict_free' | 'conflict_detected' | 'needs_confirmation';
  conflicts: ValidationIssue[];
  warnings: ValidationIssue[];
  checked_slots: number;
  checked_at: string;
}

export interface ParsedDisruption {
  parser_mode: 'gemini' | 'openai' | 'demo';
  disruption_type: 'faculty' | 'classroom' | 'laboratory' | 'room' | 'class' | 'unknown';
  resource_name: string;
  start_time: string | null;
  end_time: string | null;
  date: string;
  scope: string;
  confidence: 'high' | 'medium' | 'low';
  needs_clarification: boolean;
  clarification_question: string | null;
  missing_fields: string[];
  fallback_reason?: string;
}

export interface RecommendationCandidate {
  key: string;
  slot_id: number;
  class_name: string;
  subject: string;
  session_type: 'lecture' | 'lab';
  start_time: string;
  end_time: string;
  before: {
    faculty_name: string;
    room_name: string;
    start_time: string;
    end_time: string;
  };
  after: {
    faculty_name: string;
    room_name: string;
    start_time: string;
    end_time: string;
  };
  faculty_changed: boolean;
  room_changed: boolean;
  subject_compatibility: 'verified' | 'unverified' | 'mismatch';
  availability_status: string;
  reason: string;
  validation: ValidationResult;
  requires_confirmation: boolean;
  score: number;
}

export interface RecommendationGroup {
  slot_id: number;
  class_name: string;
  subject: string;
  session_type: 'lecture' | 'lab';
  start_time: string;
  end_time: string;
  has_solution: boolean;
  primary: RecommendationCandidate | null;
  alternatives: RecommendationCandidate[];
  evaluated_reasons: string[];
  message: string | null;
}

export interface DisruptionRecord {
  id: number;
  user_message: string;
  parsed: ParsedDisruption;
  parser_mode: string;
  disruption_type: string;
  resource_name: string;
  start_time: string | null;
  end_time: string | null;
  status: 'pending' | 'clarification_needed' | 'resolved' | 'unresolved' | 'rejected';
  affected_classes: TimetableEntry[];
  recommendations: RecommendationGroup[];
  rejected_recommendations: string[];
  applied_modification: any[] | null;
  validation_result: ValidationResult | null;
  coordinator_action: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface StudentNotice {
  id: number;
  disruption_id: number | null;
  timetable_id: number | null;
  class_name: string;
  subject: string;
  time_slot: string;
  notice_type: 'updated' | 'unresolved';
  content: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardData {
  stats: {
    totalClassesToday: number;
    totalFacultyAvailable: number;
    facultyCurrentlyUnavailable: number;
    availableClassrooms: number;
    availableLaboratories: number;
    disruptionsResolved: number;
    pendingDisruptions: number;
  };
  timetable: TimetableEntry[];
  validation: ValidationResult;
  recentDisruptions: DisruptionRecord[];
  recentNotices: StudentNotice[];
  settings: Record<string, string>;
  ai: AIStatus;
}

export interface AnalysisResponse {
  disruption_id: number;
  status: string;
  parsed: ParsedDisruption;
  affected_classes: TimetableEntry[];
  unaffected_classes: TimetableEntry[];
  recommendations: RecommendationGroup[];
  validation: ValidationResult;
  timetable?: TimetableEntry[];
}
