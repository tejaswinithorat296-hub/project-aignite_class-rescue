import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.CLASSRESCUE_DB_PATH || path.join(DATA_DIR, 'classrescue.db');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Timetable Coordinator',
      department TEXT NOT NULL DEFAULT 'Computer Engineering',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS faculty (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL DEFAULT 'Prof.',
      department TEXT NOT NULL DEFAULT 'Computer Engineering',
      email TEXT NOT NULL DEFAULT '',
      qualified_subjects_json TEXT NOT NULL DEFAULT '[]',
      available_periods_json TEXT NOT NULL DEFAULT '[]',
      unavailable_periods_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('Classroom', 'Laboratory')),
      capacity INTEGER NOT NULL DEFAULT 60,
      equipment TEXT NOT NULL DEFAULT '',
      available_periods_json TEXT NOT NULL DEFAULT '[]',
      unavailable_periods_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day TEXT NOT NULL DEFAULT 'Today',
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      class_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK(session_type IN ('lecture', 'lab')),
      faculty_name TEXT NOT NULL,
      room_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal', 'disrupted', 'rescheduled', 'attention')),
      original_faculty TEXT,
      original_room TEXT,
      original_start_time TEXT,
      original_end_time TEXT,
      modification_reason TEXT,
      modified_by_disruption_id INTEGER,
      subject_confirmation_status TEXT DEFAULT 'not_needed',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS disruptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_message TEXT NOT NULL,
      parsed_json TEXT NOT NULL,
      parser_mode TEXT NOT NULL DEFAULT 'demo',
      disruption_type TEXT NOT NULL DEFAULT 'unknown',
      resource_name TEXT NOT NULL DEFAULT '',
      start_time TEXT,
      end_time TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      affected_classes_json TEXT NOT NULL DEFAULT '[]',
      recommendations_json TEXT NOT NULL DEFAULT '[]',
      rejected_recommendations_json TEXT NOT NULL DEFAULT '[]',
      applied_modification_json TEXT,
      validation_result_json TEXT,
      coordinator_action TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      disruption_id INTEGER,
      timetable_id INTEGER,
      class_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      notice_type TEXT NOT NULL CHECK(notice_type IN ('updated', 'unresolved')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

export function seedDefaultUser() {
  const existing = db.prepare('SELECT id FROM users LIMIT 1').get();
  if (!existing) {
    const email = process.env.DEMO_EMAIL || 'coordinator@classrescue.edu';
    const password = process.env.DEMO_PASSWORD || 'ClassRescue@2026';
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (username, email, full_name, role, department, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'coordinator',
      email,
      'Dr. Meera Deshpande',
      'Timetable Coordinator',
      'Computer Engineering',
      hashPassword(password),
      now
    );
  }
}

export function seedDefaultSettings() {
  const defaults = {
    college_name: 'Vishwakarma Institute of Technology',
    department_name: 'Department of Computer Engineering',
    day_start: '10:00',
    day_end: '13:00',
    academic_term: '2026–27 Odd Semester',
    notice_signature: 'Academic Timetable Coordinator, Computer Engineering',
  };
  const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v);
  }
}

/**
 * Resets faculty, rooms, timetable, disruptions, and notices strictly to the exact
 * sample dataset provided in the ClassRescue specification.
 */
export function resetDemoData() {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('DELETE FROM notices');
    db.exec('DELETE FROM disruptions');
    db.exec('DELETE FROM timetable');
    db.exec('DELETE FROM faculty');
    db.exec('DELETE FROM rooms');

    // Reset autoincrement counters for clean IDs
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('notices','disruptions','timetable','faculty','rooms')");

    // Faculty records:
    // Available periods strictly reflect the specification table (NOT existing timetable assignments).
    // qualified_subjects are intentionally left empty by default so the recommendation engine
    // honestly marks subject compatibility as "unverified" and asks for coordinator confirmation
    // unless configured in Faculty Management.
    const facultySeed = [
      {
        name: 'Patil',
        title: 'Prof.',
        email: 'patil@classrescue.edu',
        available_periods: [],
        notes: 'Teaches DSA (SY-A 10:00–11:00, SY-B 11:00–12:00).',
      },
      {
        name: 'Kulkarni',
        title: 'Prof.',
        email: 'kulkarni@classrescue.edu',
        available_periods: [{ start: '12:00', end: '13:00' }],
        notes: 'Free availability window: 12:00–13:00. Assigned SY-A DBMS Lab 11:00–12:00.',
      },
      {
        name: 'Joshi',
        title: 'Prof.',
        email: 'joshi@classrescue.edu',
        available_periods: [{ start: '10:00', end: '12:00' }],
        notes: 'Free availability window: 10:00–12:00. Assigned SY-B Maths 12:00–13:00.',
      },
      {
        name: 'Deshmukh',
        title: 'Prof.',
        email: 'deshmukh@classrescue.edu',
        available_periods: [{ start: '11:00', end: '13:00' }],
        notes: 'Available substitute window: 11:00–13:00.',
      },
    ];

    const insertFaculty = db.prepare(`
      INSERT INTO faculty (name, title, department, email, qualified_subjects_json, available_periods_json, unavailable_periods_json, is_active, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    for (const f of facultySeed) {
      insertFaculty.run(
        f.name,
        f.title,
        'Computer Engineering',
        f.email,
        JSON.stringify([]),
        JSON.stringify(f.available_periods),
        JSON.stringify([]),
        f.notes
      );
    }

    // Rooms & Laboratories:
    // Exact sample resources. Lab 1 is available ONLY 12:00–13:00. Room 303 is available 10:00–13:00.
    const roomsSeed = [
      {
        name: '301',
        type: 'Classroom',
        capacity: 60,
        equipment: 'Projector, Smart Board, PA System',
        available_periods: [],
        notes: 'Regular lecture classroom.',
      },
      {
        name: '302',
        type: 'Classroom',
        capacity: 60,
        equipment: 'Projector, Whiteboard',
        available_periods: [],
        notes: 'Regular lecture classroom.',
      },
      {
        name: '303',
        type: 'Classroom',
        capacity: 65,
        equipment: 'Projector, Smart Board, AC',
        available_periods: [{ start: '10:00', end: '13:00' }],
        notes: 'Spare classroom available 10:00–13:00.',
      },
      {
        name: 'Lab 1',
        type: 'Laboratory',
        capacity: 30,
        equipment: '30 Desktop PCs, Linux/Windows Dual Boot, Projector',
        available_periods: [{ start: '12:00', end: '13:00' }],
        notes: 'Computer laboratory available ONLY 12:00–13:00.',
      },
      {
        name: 'Lab 2',
        type: 'Laboratory',
        capacity: 30,
        equipment: '30 Desktop PCs, DBMS Server, Projector',
        available_periods: [],
        notes: 'Primary DBMS laboratory.',
      },
    ];

    const insertRoom = db.prepare(`
      INSERT INTO rooms (name, type, capacity, equipment, available_periods_json, unavailable_periods_json, is_active, notes)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    for (const r of roomsSeed) {
      insertRoom.run(
        r.name,
        r.type,
        r.capacity,
        r.equipment,
        JSON.stringify(r.available_periods),
        JSON.stringify([]),
        r.notes
      );
    }

    // Exact sample timetable data from specification:
    const timetableSeed = [
      {
        start_time: '10:00',
        end_time: '11:00',
        class_name: 'SY-A',
        subject: 'DSA',
        session_type: 'lecture',
        faculty_name: 'Patil',
        room_name: '301',
      },
      {
        start_time: '11:00',
        end_time: '12:00',
        class_name: 'SY-A',
        subject: 'DBMS Lab',
        session_type: 'lab',
        faculty_name: 'Kulkarni',
        room_name: 'Lab 2',
      },
      {
        start_time: '11:00',
        end_time: '12:00',
        class_name: 'SY-B',
        subject: 'DSA',
        session_type: 'lecture',
        faculty_name: 'Patil',
        room_name: '302',
      },
      {
        start_time: '12:00',
        end_time: '13:00',
        class_name: 'SY-B',
        subject: 'Maths',
        session_type: 'lecture',
        faculty_name: 'Joshi',
        room_name: '302',
      },
    ];

    const insertSlot = db.prepare(`
      INSERT INTO timetable (day, start_time, end_time, class_name, subject, session_type, faculty_name, room_name, status, updated_at)
      VALUES ('Today', ?, ?, ?, ?, ?, ?, ?, 'normal', ?)
    `);
    for (const s of timetableSeed) {
      insertSlot.run(
        s.start_time,
        s.end_time,
        s.class_name,
        s.subject,
        s.session_type,
        s.faculty_name,
        s.room_name,
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function initDatabase() {
  initSchema();
  seedDefaultUser();
  seedDefaultSettings();
  const count = db.prepare('SELECT COUNT(*) AS c FROM timetable').get();
  if (!count || count.c === 0) {
    resetDemoData();
  }
}

export function getFacultyList() {
  return db
    .prepare('SELECT * FROM faculty ORDER BY name ASC')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      title: r.title,
      department: r.department,
      email: r.email,
      qualified_subjects: JSON.parse(r.qualified_subjects_json || '[]'),
      available_periods: JSON.parse(r.available_periods_json || '[]'),
      unavailable_periods: JSON.parse(r.unavailable_periods_json || '[]'),
      is_active: Boolean(r.is_active),
      notes: r.notes,
    }));
}

export function getRoomList() {
  return db
    .prepare('SELECT * FROM rooms ORDER BY type DESC, name ASC')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      capacity: r.capacity,
      equipment: r.equipment,
      available_periods: JSON.parse(r.available_periods_json || '[]'),
      unavailable_periods: JSON.parse(r.unavailable_periods_json || '[]'),
      is_active: Boolean(r.is_active),
      notes: r.notes,
    }));
}

export function getTimetableList() {
  return db
    .prepare('SELECT * FROM timetable ORDER BY start_time ASC, end_time ASC, class_name ASC')
    .all();
}

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

export function formatTimeDisplay(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}
