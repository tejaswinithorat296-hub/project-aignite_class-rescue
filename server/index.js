import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  db,
  initDatabase,
  resetDemoData,
  verifyPassword,
  getFacultyList,
  getRoomList,
  getTimetableList,
  getSettings,
} from './db.js';
import {
  findAffectedClasses,
  generateRecommendations,
  validateTimetable,
  intervalsOverlap,
} from './engine/scheduler.js';
import { parseDisruption, getAIStatus } from './engine/aiParser.js';
import { generateUpdatedNotice, generateUnresolvedNotice } from './engine/noticeGenerator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Clean expired sessions on startup
db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());

// --- Auth Helper Middleware ---
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const session = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.username, u.email, u.full_name, u.role, u.department
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!session || session.expires_at <= new Date().toISOString()) {
    if (session) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }

  req.user = {
    id: session.id,
    username: session.username,
    email: session.email,
    full_name: session.full_name,
    role: session.role,
    department: session.department,
  };
  req.token = token;
  next();
}

// --- Public Health & Auth Endpoints ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'ClassRescue',
    tagline: 'Smart Scheduling. Zero Conflicts.',
    ai: getAIStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password, rememberMe } = req.body || {};
  const idClean = String(identifier || '').trim().toLowerCase();
  const pw = String(password || '');

  if (!idClean || !pw) {
    return res.status(400).json({ error: 'Please enter both your email/username and password.' });
  }

  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')
    .get(idClean, idClean);

  if (!user || !verifyPassword(pw, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials. Please check your email/username and password.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const ttlHours = rememberMe ? 24 * 30 : 12;
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000).toISOString();

  db.prepare(
    'INSERT INTO sessions (token, user_id, remember_me, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(token, user.id, rememberMe ? 1 : 0, expiresAt, now.toISOString());

  res.json({
    token,
    expiresAt,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      department: user.department,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user, ai: getAIStatus() });
});

// --- Protected Routes ---
app.use('/api', requireAuth);

// --- Dashboard Overview ---
app.get('/api/dashboard', (_req, res) => {
  const timetable = getTimetableList();
  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const disruptions = db.prepare('SELECT * FROM disruptions ORDER BY id DESC').all();
  const notices = db.prepare('SELECT * FROM notices ORDER BY id DESC').all();
  const settings = getSettings();

  const validation = validateTimetable({ timetable, facultyList, roomList });

  const facultyUnavailableCount = facultyList.filter(
    (f) => !f.is_active || (f.unavailable_periods && f.unavailable_periods.length > 0)
  ).length;
  const facultyAvailableCount = facultyList.length - facultyUnavailableCount;

  const classrooms = roomList.filter((r) => r.type === 'Classroom');
  const labs = roomList.filter((r) => r.type === 'Laboratory');

  const availableClassrooms = classrooms.filter(
    (r) => r.is_active && (!r.unavailable_periods || r.unavailable_periods.length === 0)
  ).length;
  const availableLabs = labs.filter(
    (r) => r.is_active && (!r.unavailable_periods || r.unavailable_periods.length === 0)
  ).length;

  const resolvedDisruptions = disruptions.filter((d) => d.status === 'resolved').length;
  const pendingDisruptions = disruptions.filter((d) =>
    ['pending', 'clarification_needed', 'unresolved'].includes(d.status)
  ).length;

  res.json({
    stats: {
      totalClassesToday: timetable.length,
      totalFacultyAvailable: facultyAvailableCount,
      facultyCurrentlyUnavailable: facultyUnavailableCount,
      availableClassrooms,
      availableLaboratories: availableLabs,
      disruptionsResolved: resolvedDisruptions,
      pendingDisruptions,
    },
    timetable,
    validation,
    recentDisruptions: disruptions.slice(0, 5).map(formatDisruptionRow),
    recentNotices: notices.slice(0, 5),
    settings,
    ai: getAIStatus(),
  });
});

// --- Timetable Endpoints ---
app.get('/api/timetable', (_req, res) => {
  const timetable = getTimetableList();
  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const validation = validateTimetable({ timetable, facultyList, roomList });
  res.json({ timetable, validation });
});

app.post('/api/timetable/reset-demo', (_req, res) => {
  resetDemoData();
  const timetable = getTimetableList();
  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const validation = validateTimetable({ timetable, facultyList, roomList });
  res.json({
    ok: true,
    message: 'Demo timetable and sample resources have been restored.',
    timetable,
    validation,
  });
});

app.post('/api/timetable/validate', (req, res) => {
  const timetable = Array.isArray(req.body?.timetable) ? req.body.timetable : getTimetableList();
  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const validation = validateTimetable({ timetable, facultyList, roomList });
  res.json(validation);
});

// --- Helper to format disruption DB rows ---
function formatDisruptionRow(r) {
  return {
    id: r.id,
    user_message: r.user_message,
    parsed: safeJson(r.parsed_json, {}),
    parser_mode: r.parser_mode,
    disruption_type: r.disruption_type,
    resource_name: r.resource_name,
    start_time: r.start_time,
    end_time: r.end_time,
    status: r.status,
    affected_classes: safeJson(r.affected_classes_json, []),
    recommendations: safeJson(r.recommendations_json, []),
    rejected_recommendations: safeJson(r.rejected_recommendations_json, []),
    applied_modification: safeJson(r.applied_modification_json, null),
    validation_result: safeJson(r.validation_result_json, null),
    coordinator_action: r.coordinator_action,
    created_at: r.created_at,
    resolved_at: r.resolved_at,
  };
}

function safeJson(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

// --- AI Disruption Analysis Endpoints ---
app.post('/api/disruptions/analyze', async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    const clarificationOverride = req.body?.clarification || null; // { start_time, end_time, scope }
    const existingDisruptionId = req.body?.disruptionId ? Number(req.body.disruptionId) : null;

    if (!message && !existingDisruptionId) {
      return res.status(400).json({ error: 'Please describe the scheduling disruption first.' });
    }

    const facultyList = getFacultyList();
    const roomList = getRoomList();
    const timetable = getTimetableList();
    const settings = getSettings();

    let parsed;
    let effectiveMessage = message;

    if (existingDisruptionId && clarificationOverride) {
      const prev = db.prepare('SELECT * FROM disruptions WHERE id = ?').get(existingDisruptionId);
      if (!prev) return res.status(404).json({ error: 'Disruption record not found.' });
      effectiveMessage = prev.user_message;
      const prevParsed = safeJson(prev.parsed_json, {});
      parsed = {
        ...prevParsed,
        start_time: clarificationOverride.start_time,
        end_time: clarificationOverride.end_time,
        scope: clarificationOverride.scope || 'period',
        confidence: 'high',
        needs_clarification: false,
        clarification_question: null,
        missing_fields: [],
      };
    } else {
      parsed = await parseDisruption(message, facultyList, roomList, settings);
    }

    const now = new Date().toISOString();

    // If ambiguous, store clarification request and DO NOT touch timetable
    if (parsed.needs_clarification) {
      const info = db
        .prepare(
          `INSERT INTO disruptions (
            user_message, parsed_json, parser_mode, disruption_type, resource_name,
            start_time, end_time, status, affected_classes_json, recommendations_json,
            rejected_recommendations_json, created_at
          ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'clarification_needed', '[]', '[]', '[]', ?)`
        )
        .run(
          effectiveMessage,
          JSON.stringify(parsed),
          parsed.parser_mode || 'demo',
          parsed.disruption_type || 'unknown',
          parsed.resource_name || '',
          now
        );

      return res.json({
        disruption_id: Number(info.lastInsertRowid),
        status: 'clarification_needed',
        parsed,
        affected_classes: [],
        unaffected_classes: timetable,
        recommendations: [],
        validation: validateTimetable({ timetable, facultyList, roomList }),
      });
    }

    // Identify affected vs unaffected classes against CURRENT updated timetable
    const { affected, unaffected } = findAffectedClasses(parsed, timetable);

    // Generate deterministic, validated replacement recommendations
    const recommendations = generateRecommendations({
      disruption: parsed,
      affectedClasses: affected,
      timetable,
      facultyList,
      roomList,
    });

    const allSolved = affected.length === 0 || recommendations.every((r) => r.has_solution);
    const status = affected.length === 0 ? 'resolved' : allSolved ? 'pending' : 'unresolved';

    // Validate current timetable assuming disruption is active
    const impactValidation = validateTimetable({
      timetable,
      facultyList,
      roomList,
      proposedDisruption: parsed,
    });

    let disruptionId;
    if (existingDisruptionId && clarificationOverride) {
      db.prepare(
        `UPDATE disruptions
         SET parsed_json = ?, start_time = ?, end_time = ?, status = ?,
             affected_classes_json = ?, recommendations_json = ?, validation_result_json = ?,
             coordinator_action = ?
         WHERE id = ?`
      ).run(
        JSON.stringify(parsed),
        parsed.start_time,
        parsed.end_time,
        status,
        JSON.stringify(affected),
        JSON.stringify(recommendations),
        JSON.stringify(impactValidation),
        `Clarified time window: ${parsed.start_time}–${parsed.end_time}`,
        existingDisruptionId
      );
      disruptionId = existingDisruptionId;
    } else {
      const info = db
        .prepare(
          `INSERT INTO disruptions (
            user_message, parsed_json, parser_mode, disruption_type, resource_name,
            start_time, end_time, status, affected_classes_json, recommendations_json,
            rejected_recommendations_json, validation_result_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
        )
        .run(
          effectiveMessage,
          JSON.stringify(parsed),
          parsed.parser_mode || 'demo',
          parsed.disruption_type,
          parsed.resource_name,
          parsed.start_time,
          parsed.end_time,
          status,
          JSON.stringify(affected),
          JSON.stringify(recommendations),
          JSON.stringify(impactValidation),
          now
        );
      disruptionId = Number(info.lastInsertRowid);
    }

    // If disruption has affected class(es) with NO solution, mark them 'disrupted'
    // ONLY record an unresolved notice when requested or keep clear in UI without fabricating replacements
    res.json({
      disruption_id: disruptionId,
      status,
      parsed,
      affected_classes: affected,
      unaffected_classes: unaffected,
      recommendations,
      validation: impactValidation,
      timetable,
    });
  } catch (err) {
    console.error('Analyze disruption error:', err);
    res.status(500).json({ error: err.message || 'Failed to analyze disruption.' });
  }
});

// --- Apply Approved Modification (Transactional + Strictly Validated) ---
app.post('/api/disruptions/:id/apply', (req, res) => {
  const disruptionId = Number(req.params.id);
  const { slot_id, new_faculty, new_room, subject_confirmed } = req.body || {};

  const dRow = db.prepare('SELECT * FROM disruptions WHERE id = ?').get(disruptionId);
  if (!dRow) {
    return res.status(404).json({ error: 'Disruption record not found.' });
  }

  const parsed = safeJson(dRow.parsed_json, {});
  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const currentTimetable = getTimetableList();

  const targetSlot = currentTimetable.find((s) => s.id === Number(slot_id));
  if (!targetSlot) {
    return res.status(404).json({ error: 'Target timetable entry not found.' });
  }

  const chosenFaculty = String(new_faculty || targetSlot.faculty_name).trim();
  const chosenRoom = String(new_room || targetSlot.room_name).trim();
  const facultyChanged = chosenFaculty.toLowerCase() !== targetSlot.faculty_name.toLowerCase();
  const roomChanged = chosenRoom.toLowerCase() !== targetSlot.room_name.toLowerCase();

  // Build proposed timetable and run the INDEPENDENT validator BEFORE touching DB
  const proposedTimetable = currentTimetable.map((s) =>
    s.id === targetSlot.id
      ? {
          ...s,
          faculty_name: chosenFaculty,
          room_name: chosenRoom,
          status: 'rescheduled',
        }
      : s
  );

  // Check if remaining other affected slots still conflict with the disruption
  const validation = validateTimetable({
    timetable: proposedTimetable,
    facultyList,
    roomList,
    proposedDisruption: null, // Validate full schedule conflicts + explicit unavailability + replacement windows
    replacementChecks: [
      {
        slot_id: targetSlot.id,
        start_time: targetSlot.start_time,
        end_time: targetSlot.end_time,
        subject: targetSlot.subject,
        faculty_changed: facultyChanged,
        new_faculty: chosenFaculty,
        room_changed: roomChanged,
        new_room: chosenRoom,
      },
    ],
  });

  // Also explicitly verify the replacement isn't the disrupted resource during the disrupted time
  if (
    parsed.start_time &&
    parsed.end_time &&
    intervalsOverlap(targetSlot.start_time, targetSlot.end_time, parsed.start_time, parsed.end_time)
  ) {
    const dName = (parsed.resource_name || '').trim().toLowerCase();
    if (parsed.disruption_type === 'faculty' && chosenFaculty.toLowerCase() === dName) {
      validation.valid = false;
      validation.status = 'conflict_detected';
      validation.conflicts.push({
        type: 'DISRUPTED_FACULTY_STILL_ASSIGNED',
        severity: 'error',
        slotIds: [targetSlot.id],
        message: `${chosenFaculty} is unavailable during ${parsed.start_time}–${parsed.end_time}.`,
      });
    }
    if (
      (parsed.disruption_type === 'classroom' ||
        parsed.disruption_type === 'laboratory' ||
        parsed.disruption_type === 'room') &&
      chosenRoom.toLowerCase() === dName
    ) {
      validation.valid = false;
      validation.status = 'conflict_detected';
      validation.conflicts.push({
        type: 'DISRUPTED_ROOM_STILL_ASSIGNED',
        severity: 'error',
        slotIds: [targetSlot.id],
        message: `${chosenRoom} is unavailable during ${parsed.start_time}–${parsed.end_time}.`,
      });
    }
  }

  // Strictly block invalid timetables
  if (!validation.valid) {
    return res.status(409).json({
      error: 'Conflict Detected: Modification cannot be applied.',
      validation,
    });
  }

  // If subject compatibility is unverified/mismatch, require explicit coordinator confirmation
  const hasSubjectWarning = validation.warnings.some(
    (w) => w.type === 'SUBJECT_UNVERIFIED' || w.type === 'SUBJECT_MISMATCH'
  );
  if (hasSubjectWarning && !subject_confirmed) {
    return res.status(400).json({
      error: 'Needs Confirmation: Please confirm subject compatibility before applying this change.',
      validation,
      requires_confirmation: true,
    });
  }

  const now = new Date().toISOString();
  const reasonText =
    parsed.disruption_type === 'faculty'
      ? `${parsed.resource_name} unavailable (${parsed.start_time}–${parsed.end_time}). Replaced with ${chosenFaculty} in ${chosenRoom}.`
      : `${parsed.resource_name} unavailable (${parsed.start_time}–${parsed.end_time}). Shifted to ${chosenRoom}.`;

  const noticeText = generateUpdatedNotice({
    class_name: targetSlot.class_name,
    subject: targetSlot.subject,
    start_time: targetSlot.start_time,
    end_time: targetSlot.end_time,
    original_faculty: targetSlot.faculty_name,
    new_faculty: chosenFaculty,
    original_room: targetSlot.room_name,
    new_room: chosenRoom,
    reason: reasonText,
  });

  const modification = {
    slot_id: targetSlot.id,
    class_name: targetSlot.class_name,
    subject: targetSlot.subject,
    start_time: targetSlot.start_time,
    end_time: targetSlot.end_time,
    before: {
      faculty_name: targetSlot.faculty_name,
      room_name: targetSlot.room_name,
    },
    after: {
      faculty_name: chosenFaculty,
      room_name: chosenRoom,
    },
    reason: reasonText,
    subject_confirmed: Boolean(subject_confirmed),
    applied_at: now,
  };

  let createdNotice = null;

  // Transactional commit
  db.exec('BEGIN IMMEDIATE');
  try {
    // 1. Update timetable row (preserve earliest original assignment for full auditability)
    db.prepare(
      `UPDATE timetable
       SET faculty_name = ?,
           room_name = ?,
           status = 'rescheduled',
           original_faculty = COALESCE(original_faculty, ?),
           original_room = COALESCE(original_room, ?),
           original_start_time = COALESCE(original_start_time, ?),
           original_end_time = COALESCE(original_end_time, ?),
           modification_reason = ?,
           modified_by_disruption_id = ?,
           subject_confirmation_status = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      chosenFaculty,
      chosenRoom,
      targetSlot.faculty_name,
      targetSlot.room_name,
      targetSlot.start_time,
      targetSlot.end_time,
      reasonText,
      disruptionId,
      hasSubjectWarning ? 'confirmed_by_coordinator' : 'verified',
      now,
      targetSlot.id
    );

    // 2. Mark the disrupted resource's unavailability period on the faculty/room record
    if (parsed.disruption_type === 'faculty' && parsed.start_time && parsed.end_time) {
      const fRow = db
        .prepare('SELECT id, unavailable_periods_json FROM faculty WHERE LOWER(name) = LOWER(?)')
        .get(parsed.resource_name);
      if (fRow) {
        const prev = safeJson(fRow.unavailable_periods_json, []);
        const exists = prev.some(
          (p) => p.start === parsed.start_time && p.end === parsed.end_time
        );
        if (!exists) {
          prev.push({ start: parsed.start_time, end: parsed.end_time, reason: dRow.user_message });
          db.prepare('UPDATE faculty SET unavailable_periods_json = ? WHERE id = ?').run(
            JSON.stringify(prev),
            fRow.id
          );
        }
      }
    } else if (
      (parsed.disruption_type === 'classroom' ||
        parsed.disruption_type === 'laboratory' ||
        parsed.disruption_type === 'room') &&
      parsed.start_time &&
      parsed.end_time
    ) {
      const rRow = db
        .prepare('SELECT id, unavailable_periods_json FROM rooms WHERE LOWER(name) = LOWER(?)')
        .get(parsed.resource_name);
      if (rRow) {
        const prev = safeJson(rRow.unavailable_periods_json, []);
        const exists = prev.some(
          (p) => p.start === parsed.start_time && p.end === parsed.end_time
        );
        if (!exists) {
          prev.push({ start: parsed.start_time, end: parsed.end_time, reason: dRow.user_message });
          db.prepare('UPDATE rooms SET unavailable_periods_json = ? WHERE id = ?').run(
            JSON.stringify(prev),
            rRow.id
          );
        }
      }
    }

    // 3. Record applied modification & mark disruption resolved
    const prevApplied = safeJson(dRow.applied_modification_json, null);
    const appliedPayload = Array.isArray(prevApplied)
      ? [...prevApplied, modification]
      : prevApplied
      ? [prevApplied, modification]
      : [modification];

    db.prepare(
      `UPDATE disruptions
       SET status = 'resolved',
           applied_modification_json = ?,
           validation_result_json = ?,
           coordinator_action = 'Applied approved replacement',
           resolved_at = ?
       WHERE id = ?`
    ).run(JSON.stringify(appliedPayload), JSON.stringify(validation), now, disruptionId);

    // 4. Generate Student Notice
    const noticeInfo = db
      .prepare(
        `INSERT INTO notices (
          disruption_id, timetable_id, class_name, subject, time_slot, notice_type, content, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'updated', ?, ?, ?)`
      )
      .run(
        disruptionId,
        targetSlot.id,
        targetSlot.class_name,
        targetSlot.subject,
        `${targetSlot.start_time}–${targetSlot.end_time}`,
        noticeText,
        now,
        now
      );

    createdNotice = {
      id: Number(noticeInfo.lastInsertRowid),
      disruption_id: disruptionId,
      timetable_id: targetSlot.id,
      class_name: targetSlot.class_name,
      subject: targetSlot.subject,
      time_slot: `${targetSlot.start_time}–${targetSlot.end_time}`,
      notice_type: 'updated',
      content: noticeText,
      created_at: now,
      updated_at: now,
    };

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Transactional apply error:', err);
    return res.status(500).json({ error: 'Database transaction failed. No changes were applied.' });
  }

  const updatedTimetable = getTimetableList();
  res.json({
    ok: true,
    message: 'Timetable successfully updated. All conflict checks passed.',
    modification,
    notice: createdNotice,
    timetable: updatedTimetable,
    validation: { ...validation, status: 'conflict_free' },
  });
});

// --- Reject Recommendation & Try Next Alternative ---
app.post('/api/disruptions/:id/reject', (req, res) => {
  const disruptionId = Number(req.params.id);
  const { recommendation_key } = req.body || {};

  const dRow = db.prepare('SELECT * FROM disruptions WHERE id = ?').get(disruptionId);
  if (!dRow) return res.status(404).json({ error: 'Disruption record not found.' });

  const parsed = safeJson(dRow.parsed_json, {});
  const affected = safeJson(dRow.affected_classes_json, []);
  const rejected = safeJson(dRow.rejected_recommendations_json, []);

  if (recommendation_key && !rejected.includes(recommendation_key)) {
    rejected.push(recommendation_key);
  }

  const facultyList = getFacultyList();
  const roomList = getRoomList();
  const timetable = getTimetableList();

  const recommendations = generateRecommendations({
    disruption: parsed,
    affectedClasses: affected,
    timetable,
    facultyList,
    roomList,
    rejectedKeys: rejected,
  });

  const hasAnyRemaining = recommendations.some((r) => r.has_solution);
  const status = hasAnyRemaining ? 'pending' : 'unresolved';

  db.prepare(
    `UPDATE disruptions
     SET rejected_recommendations_json = ?,
         recommendations_json = ?,
         status = ?,
         coordinator_action = ?
     WHERE id = ?`
  ).run(
    JSON.stringify(rejected),
    JSON.stringify(recommendations),
    status,
    hasAnyRemaining ? 'Rejected recommendation; viewing alternatives' : 'All recommendations rejected',
    disruptionId
  );

  res.json({
    ok: true,
    disruption_id: disruptionId,
    status,
    recommendations,
    rejected_recommendations: rejected,
  });
});

// --- Create Unresolved Disruption Notice (when no replacement is available) ---
app.post('/api/disruptions/:id/unresolved-notice', (req, res) => {
  const disruptionId = Number(req.params.id);
  const { slot_id } = req.body || {};
  const dRow = db.prepare('SELECT * FROM disruptions WHERE id = ?').get(disruptionId);
  if (!dRow) return res.status(404).json({ error: 'Disruption record not found.' });

  const timetable = getTimetableList();
  const slot = timetable.find((s) => s.id === Number(slot_id));
  if (!slot) return res.status(404).json({ error: 'Timetable entry not found.' });

  const now = new Date().toISOString();
  const recs = safeJson(dRow.recommendations_json, []);
  const rec = recs.find((r) => r.slot_id === slot.id);
  const reason =
    rec?.message ||
    `No conflict-free replacement is currently available for ${slot.class_name} ${slot.subject} (${slot.start_time}–${slot.end_time}).`;

  const content = generateUnresolvedNotice({
    class_name: slot.class_name,
    subject: slot.subject,
    start_time: slot.start_time,
    end_time: slot.end_time,
    original_faculty: slot.faculty_name,
    original_room: slot.room_name,
    reason,
  });

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE timetable SET status = 'disrupted', modification_reason = ?, modified_by_disruption_id = ?, updated_at = ? WHERE id = ?`
    ).run(reason, disruptionId, now, slot.id);

    const info = db
      .prepare(
        `INSERT INTO notices (disruption_id, timetable_id, class_name, subject, time_slot, notice_type, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'unresolved', ?, ?, ?)`
      )
      .run(
        disruptionId,
        slot.id,
        slot.class_name,
        slot.subject,
        `${slot.start_time}–${slot.end_time}`,
        content,
        now,
        now
      );

    db.exec('COMMIT');

    res.json({
      ok: true,
      notice: {
        id: Number(info.lastInsertRowid),
        disruption_id: disruptionId,
        timetable_id: slot.id,
        class_name: slot.class_name,
        subject: slot.subject,
        time_slot: `${slot.start_time}–${slot.end_time}`,
        notice_type: 'unresolved',
        content,
        created_at: now,
        updated_at: now,
      },
      timetable: getTimetableList(),
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to create unresolved notice.' });
  }
});

// --- Disruption History ---
app.get('/api/disruptions', (req, res) => {
  const { status, type, date } = req.query;
  let rows = db.prepare('SELECT * FROM disruptions ORDER BY id DESC').all().map(formatDisruptionRow);

  if (status && status !== 'all') {
    if (status === 'unresolved') {
      rows = rows.filter((r) => ['unresolved', 'clarification_needed', 'pending'].includes(r.status));
    } else {
      rows = rows.filter((r) => r.status === status);
    }
  }
  if (type && type !== 'all') {
    rows = rows.filter((r) => r.disruption_type === type);
  }
  if (date) {
    rows = rows.filter((r) => r.created_at && r.created_at.slice(0, 10) === date);
  }

  res.json({ disruptions: rows });
});

app.get('/api/disruptions/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM disruptions WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Disruption record not found.' });
  res.json({ disruption: formatDisruptionRow(row) });
});

// --- Notices Endpoints ---
app.get('/api/notices', (_req, res) => {
  const notices = db.prepare('SELECT * FROM notices ORDER BY id DESC').all();
  res.json({ notices });
});

app.put('/api/notices/:id', (req, res) => {
  const id = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Notice text cannot be empty.' });
  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE notices SET content = ?, updated_at = ? WHERE id = ?')
    .run(content, now, id);
  if (info.changes === 0) return res.status(404).json({ error: 'Notice not found.' });
  const updated = db.prepare('SELECT * FROM notices WHERE id = ?').get(id);
  res.json({ ok: true, notice: updated });
});

app.post('/api/notices/:id/regenerate', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notices WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Notice not found.' });

  const slot = db.prepare('SELECT * FROM timetable WHERE id = ?').get(existing.timetable_id);
  if (!slot) return res.status(404).json({ error: 'Associated timetable entry not found.' });

  const newContent =
    existing.notice_type === 'updated'
      ? generateUpdatedNotice({
          class_name: slot.class_name,
          subject: slot.subject,
          start_time: slot.start_time,
          end_time: slot.end_time,
          original_faculty: slot.original_faculty || slot.faculty_name,
          new_faculty: slot.faculty_name,
          original_room: slot.original_room || slot.room_name,
          new_room: slot.room_name,
          reason: slot.modification_reason,
        })
      : generateUnresolvedNotice({
          class_name: slot.class_name,
          subject: slot.subject,
          start_time: slot.start_time,
          end_time: slot.end_time,
          original_faculty: slot.faculty_name,
          original_room: slot.room_name,
          reason: slot.modification_reason,
        });

  const now = new Date().toISOString();
  db.prepare('UPDATE notices SET content = ?, updated_at = ? WHERE id = ?').run(newContent, now, id);
  const updated = db.prepare('SELECT * FROM notices WHERE id = ?').get(id);
  res.json({ ok: true, notice: updated });
});

// --- Faculty Management CRUD ---
app.get('/api/faculty', (_req, res) => {
  const facultyList = getFacultyList();
  const timetable = getTimetableList();
  const enriched = facultyList.map((f) => ({
    ...f,
    assigned_classes: timetable.filter(
      (t) => t.faculty_name.trim().toLowerCase() === f.name.trim().toLowerCase()
    ),
  }));
  res.json({ faculty: enriched });
});

app.post('/api/faculty', (req, res) => {
  const { name, title, department, email, qualified_subjects, available_periods, unavailable_periods, is_active, notes } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) return res.status(400).json({ error: 'Faculty name is required.' });

  try {
    const info = db
      .prepare(
        `INSERT INTO faculty (name, title, department, email, qualified_subjects_json, available_periods_json, unavailable_periods_json, is_active, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanName,
        String(title || 'Prof.').trim(),
        String(department || 'Computer Engineering').trim(),
        String(email || '').trim(),
        JSON.stringify(Array.isArray(qualified_subjects) ? qualified_subjects : []),
        JSON.stringify(Array.isArray(available_periods) ? available_periods : []),
        JSON.stringify(Array.isArray(unavailable_periods) ? unavailable_periods : []),
        is_active === false ? 0 : 1,
        String(notes || '').trim()
      );
    const created = getFacultyList().find((f) => f.id === Number(info.lastInsertRowid));
    res.status(201).json({ ok: true, faculty: created });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Faculty "${cleanName}" already exists.` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/faculty/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM faculty WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Faculty member not found.' });

  const { name, title, department, email, qualified_subjects, available_periods, unavailable_periods, is_active, notes } = req.body || {};
  const cleanName = String(name ?? existing.name).trim();
  if (!cleanName) return res.status(400).json({ error: 'Faculty name is required.' });

  try {
    db.prepare(
      `UPDATE faculty
       SET name = ?, title = ?, department = ?, email = ?,
           qualified_subjects_json = ?, available_periods_json = ?,
           unavailable_periods_json = ?, is_active = ?, notes = ?
       WHERE id = ?`
    ).run(
      cleanName,
      String(title ?? existing.title).trim(),
      String(department ?? existing.department).trim(),
      String(email ?? existing.email).trim(),
      JSON.stringify(
        Array.isArray(qualified_subjects)
          ? qualified_subjects
          : safeJson(existing.qualified_subjects_json, [])
      ),
      JSON.stringify(
        Array.isArray(available_periods)
          ? available_periods
          : safeJson(existing.available_periods_json, [])
      ),
      JSON.stringify(
        Array.isArray(unavailable_periods)
          ? unavailable_periods
          : safeJson(existing.unavailable_periods_json, [])
      ),
      is_active === undefined ? existing.is_active : is_active ? 1 : 0,
      String(notes ?? existing.notes).trim(),
      id
    );
    const updated = getFacultyList().find((f) => f.id === id);
    res.json({ ok: true, faculty: updated });
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

app.delete('/api/faculty/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM faculty WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Faculty member not found.' });

  const assigned = db
    .prepare('SELECT COUNT(*) AS c FROM timetable WHERE LOWER(faculty_name) = LOWER(?)')
    .get(existing.name);
  if (assigned && assigned.c > 0) {
    return res.status(409).json({
      error: `Cannot delete ${existing.name} while assigned to ${assigned.c} active timetable session(s). Reassign them first.`,
    });
  }
  db.prepare('DELETE FROM faculty WHERE id = ?').run(id);
  res.json({ ok: true });
});

// --- Rooms & Laboratories CRUD ---
app.get('/api/rooms', (_req, res) => {
  const rooms = getRoomList();
  const timetable = getTimetableList();
  const enriched = rooms.map((r) => ({
    ...r,
    assigned_sessions: timetable.filter(
      (t) => t.room_name.trim().toLowerCase() === r.name.trim().toLowerCase()
    ),
  }));
  res.json({ rooms: enriched });
});

app.post('/api/rooms', (req, res) => {
  const { name, type, capacity, equipment, available_periods, unavailable_periods, is_active, notes } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanType = type === 'Laboratory' ? 'Laboratory' : 'Classroom';
  if (!cleanName) return res.status(400).json({ error: 'Resource name is required.' });

  try {
    const info = db
      .prepare(
        `INSERT INTO rooms (name, type, capacity, equipment, available_periods_json, unavailable_periods_json, is_active, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanName,
        cleanType,
        Number(capacity) || (cleanType === 'Laboratory' ? 30 : 60),
        String(equipment || '').trim(),
        JSON.stringify(Array.isArray(available_periods) ? available_periods : []),
        JSON.stringify(Array.isArray(unavailable_periods) ? unavailable_periods : []),
        is_active === false ? 0 : 1,
        String(notes || '').trim()
      );
    const created = getRoomList().find((r) => r.id === Number(info.lastInsertRowid));
    res.status(201).json({ ok: true, room: created });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Resource "${cleanName}" already exists.` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/rooms/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Room/Lab not found.' });

  const { name, type, capacity, equipment, available_periods, unavailable_periods, is_active, notes } = req.body || {};
  const cleanName = String(name ?? existing.name).trim();
  const cleanType = type === 'Laboratory' ? 'Laboratory' : type === 'Classroom' ? 'Classroom' : existing.type;

  try {
    db.prepare(
      `UPDATE rooms
       SET name = ?, type = ?, capacity = ?, equipment = ?,
           available_periods_json = ?, unavailable_periods_json = ?,
           is_active = ?, notes = ?
       WHERE id = ?`
    ).run(
      cleanName,
      cleanType,
      capacity !== undefined ? Number(capacity) : existing.capacity,
      String(equipment ?? existing.equipment).trim(),
      JSON.stringify(
        Array.isArray(available_periods)
          ? available_periods
          : safeJson(existing.available_periods_json, [])
      ),
      JSON.stringify(
        Array.isArray(unavailable_periods)
          ? unavailable_periods
          : safeJson(existing.unavailable_periods_json, [])
      ),
      is_active === undefined ? existing.is_active : is_active ? 1 : 0,
      String(notes ?? existing.notes).trim(),
      id
    );
    const updated = getRoomList().find((r) => r.id === id);
    res.json({ ok: true, room: updated });
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

app.delete('/api/rooms/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Room/Lab not found.' });

  const assigned = db
    .prepare('SELECT COUNT(*) AS c FROM timetable WHERE LOWER(room_name) = LOWER(?)')
    .get(existing.name);
  if (assigned && assigned.c > 0) {
    return res.status(409).json({
      error: `Cannot delete ${existing.name} while assigned to ${assigned.c} active timetable session(s).`,
    });
  }
  db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
  res.json({ ok: true });
});

// --- Settings Endpoints ---
app.get('/api/settings', (_req, res) => {
  res.json({ settings: getSettings(), ai: getAIStatus() });
});

app.put('/api/settings', (req, res) => {
  const allowed = [
    'college_name',
    'department_name',
    'day_start',
    'day_end',
    'academic_term',
    'notice_signature',
  ];
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const key of allowed) {
    if (req.body && req.body[key] !== undefined) {
      stmt.run(key, String(req.body[key]).trim());
    }
  }
  res.json({ ok: true, settings: getSettings() });
});

// --- Serve built frontend in production ---
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, () => {
  console.log(`ClassRescue server listening on http://localhost:${PORT}`);
  console.log(`AI Mode: ${getAIStatus().provider}`);
});
