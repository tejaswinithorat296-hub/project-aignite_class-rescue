/**
 * ClassRescue — Deterministic Scheduling, Recommendation & Clash Detection Engine
 *
 * This module is 100% independent of any LLM / AI service.
 * Every timetable modification must pass `validateTimetable` before it can be persisted.
 */

/** Convert "HH:MM" (24h) to minutes since midnight. Returns null if invalid. */
export function timeToMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/** Convert minutes since midnight to "HH:MM". */
export function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Format "HH:MM" to "11:00 AM". */
export function formatTime12h(hhmm) {
  const mins = timeToMinutes(hhmm);
  if (mins === null) return hhmm || '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Interval overlap test as required:
 * Two sessions overlap iff startA < endB AND startB < endA.
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  const a1 = typeof startA === 'number' ? startA : timeToMinutes(startA);
  const a2 = typeof endA === 'number' ? endA : timeToMinutes(endA);
  const b1 = typeof startB === 'number' ? startB : timeToMinutes(startB);
  const b2 = typeof endB === 'number' ? endB : timeToMinutes(endB);
  if (a1 === null || a2 === null || b1 === null || b2 === null) return false;
  return a1 < b2 && b1 < a2;
}

/** Full-period containment: inner [start, end] is fully contained in outer [wStart, wEnd]. */
export function isFullyContainedIn(start, end, windowStart, windowEnd) {
  const s = typeof start === 'number' ? start : timeToMinutes(start);
  const e = typeof end === 'number' ? end : timeToMinutes(end);
  const ws = typeof windowStart === 'number' ? windowStart : timeToMinutes(windowStart);
  const we = typeof windowEnd === 'number' ? windowEnd : timeToMinutes(windowEnd);
  if (s === null || e === null || ws === null || we === null) return false;
  return s >= ws && e <= we;
}

export function isCoveredByPeriods(start, end, periods = []) {
  if (!Array.isArray(periods) || periods.length === 0) return false;
  return periods.some((p) => p && isFullyContainedIn(start, end, p.start, p.end));
}

export function overlapsAnyPeriod(start, end, periods = []) {
  if (!Array.isArray(periods) || periods.length === 0) return false;
  return periods.some((p) => p && intervalsOverlap(start, end, p.start, p.end));
}

/**
 * Find timetable entries affected by a parsed disruption against the CURRENT timetable.
 */
export function findAffectedClasses(disruption, timetable) {
  const { disruption_type, resource_name, start_time, end_time } = disruption;
  const target = (resource_name || '').trim().toLowerCase();

  const affected = [];
  const unaffected = [];

  for (const slot of timetable) {
    const timeMatches =
      start_time && end_time
        ? intervalsOverlap(slot.start_time, slot.end_time, start_time, end_time)
        : false;

    let resourceMatches = false;
    let reason = '';

    if (disruption_type === 'faculty') {
      if (slot.faculty_name.trim().toLowerCase() === target) {
        resourceMatches = true;
        reason = `${slot.faculty_name} is unavailable from ${start_time} to ${end_time}.`;
      }
    } else if (disruption_type === 'classroom' || disruption_type === 'laboratory' || disruption_type === 'room') {
      const slotRoom = slot.room_name.trim().toLowerCase();
      if (slotRoom === target || slotRoom.replace(/^room\s+/i, '') === target.replace(/^room\s+/i, '')) {
        resourceMatches = true;
        reason = `${slot.room_name} is unavailable from ${start_time} to ${end_time}.`;
      }
    } else if (disruption_type === 'class') {
      if (slot.class_name.trim().toLowerCase() === target) {
        resourceMatches = true;
        reason = `Class ${slot.class_name} schedule disrupted from ${start_time} to ${end_time}.`;
      }
    }

    if (resourceMatches && timeMatches) {
      affected.push({ ...slot, affected: true, reason });
    } else {
      unaffected.push({
        ...slot,
        affected: false,
        reason: resourceMatches
          ? `Outside the disruption window (${start_time}–${end_time}).`
          : 'Not impacted by this disruption.',
      });
    }
  }

  return { affected, unaffected };
}

/**
 * Determine if a room's type is compatible with a session's type.
 * - Laboratory sessions MUST ONLY use a Laboratory.
 * - Regular lectures use a Classroom (never hijack a lab for a regular lecture unless explicitly changed).
 */
export function isRoomTypeCompatible(sessionType, roomType) {
  if (sessionType === 'lab') {
    return roomType === 'Laboratory';
  }
  return roomType === 'Classroom';
}

/**
 * Check if a faculty member has configured subject qualification for the given subject.
 * Returns: 'verified' | 'unverified' | 'mismatch'
 * - If qualified_subjects is empty (not configured), returns 'unverified' (NEVER claims verified).
 * - If configured and includes the subject (case-insensitive), returns 'verified'.
 * - If configured and does NOT include the subject, returns 'mismatch'.
 */
export function checkSubjectCompatibility(facultyRecord, subject) {
  const quals = Array.isArray(facultyRecord?.qualified_subjects)
    ? facultyRecord.qualified_subjects.map((q) => q.trim().toLowerCase()).filter(Boolean)
    : [];
  if (quals.length === 0) {
    return 'unverified';
  }
  const subj = (subject || '').trim().toLowerCase();
  const baseSubj = subj.replace(/\s+lab$/i, '').trim();
  const matched = quals.some((q) => {
    const baseQ = q.replace(/\s+lab$/i, '').trim();
    return q === subj || baseQ === baseSubj || q.includes(subj) || subj.includes(q);
  });
  return matched ? 'verified' : 'mismatch';
}

/**
 * STRICT INDEPENDENT CLASH DETECTION & VALIDATION ENGINE
 *
 * Validates the ENTIRE timetable (optionally with a candidate change applied to one or more slots).
 *
 * Checks:
 *  A. Faculty Conflict (overlapping sessions for same faculty)
 *  B. Class Conflict (overlapping sessions for same class)
 *  C. Room Conflict (overlapping sessions for same room/lab)
 *  D. Valid time slots (start < end, valid HH:MM)
 *  E. Room type compatibility (lab session MUST be in Laboratory; lecture in Classroom)
 *  F. Unavailability blocks (no session assigned to a faculty/room marked unavailable during that slot)
 *  G. Availability windows (strictly enforced for REPLACEMENT faculty/room passed via `replacementChecks`)
 *  H. Active status (cannot assign inactive faculty/room)
 */
export function validateTimetable({
  timetable,
  facultyList,
  roomList,
  proposedDisruption = null,
  replacementChecks = [],
}) {
  const conflicts = [];
  const warnings = [];

  const facultyMap = new Map(facultyList.map((f) => [f.name.trim().toLowerCase(), f]));
  const roomMap = new Map(roomList.map((r) => [r.name.trim().toLowerCase(), r]));

  // D, E, F, H — Per-slot validation
  for (const slot of timetable) {
    const sMin = timeToMinutes(slot.start_time);
    const eMin = timeToMinutes(slot.end_time);

    if (sMin === null || eMin === null || sMin >= eMin) {
      conflicts.push({
        type: 'INVALID_TIME_SLOT',
        severity: 'error',
        slotIds: [slot.id],
        message: `Invalid time slot for ${slot.class_name} ${slot.subject} (${slot.start_time}–${slot.end_time}).`,
      });
      continue;
    }

    const fac = facultyMap.get(slot.faculty_name.trim().toLowerCase());
    if (!fac) {
      conflicts.push({
        type: 'UNKNOWN_FACULTY',
        severity: 'error',
        slotIds: [slot.id],
        message: `Faculty "${slot.faculty_name}" does not exist in configured records.`,
      });
    } else {
      if (!fac.is_active) {
        conflicts.push({
          type: 'FACULTY_INACTIVE',
          severity: 'error',
          slotIds: [slot.id],
          message: `Faculty "${fac.name}" is marked inactive.`,
        });
      }
      if (overlapsAnyPeriod(slot.start_time, slot.end_time, fac.unavailable_periods)) {
        conflicts.push({
          type: 'FACULTY_UNAVAILABLE',
          severity: 'error',
          slotIds: [slot.id],
          message: `${fac.name} is marked unavailable during ${slot.start_time}–${slot.end_time} (${slot.class_name} ${slot.subject}).`,
        });
      }
    }

    const room = roomMap.get(slot.room_name.trim().toLowerCase());
    if (!room) {
      conflicts.push({
        type: 'UNKNOWN_ROOM',
        severity: 'error',
        slotIds: [slot.id],
        message: `Room "${slot.room_name}" does not exist in configured records.`,
      });
    } else {
      if (!room.is_active) {
        conflicts.push({
          type: 'ROOM_INACTIVE',
          severity: 'error',
          slotIds: [slot.id],
          message: `Room "${room.name}" is marked inactive.`,
        });
      }
      if (!isRoomTypeCompatible(slot.session_type, room.type)) {
        conflicts.push({
          type: 'ROOM_TYPE_MISMATCH',
          severity: 'error',
          slotIds: [slot.id],
          message: `Incompatible room type: ${slot.class_name} ${slot.subject} (${slot.session_type === 'lab' ? 'Laboratory session' : 'Lecture'}) cannot be assigned to ${room.name} (${room.type}).`,
        });
      }
      if (overlapsAnyPeriod(slot.start_time, slot.end_time, room.unavailable_periods)) {
        conflicts.push({
          type: 'ROOM_UNAVAILABLE',
          severity: 'error',
          slotIds: [slot.id],
          message: `${room.name} is marked unavailable during ${slot.start_time}–${slot.end_time} (${slot.class_name} ${slot.subject}).`,
        });
      }
    }

    // Check against the active disruption currently being resolved (if provided)
    if (proposedDisruption && proposedDisruption.start_time && proposedDisruption.end_time) {
      const overlapsDisruption = intervalsOverlap(
        slot.start_time,
        slot.end_time,
        proposedDisruption.start_time,
        proposedDisruption.end_time
      );
      if (overlapsDisruption) {
        const dType = proposedDisruption.disruption_type;
        const dName = (proposedDisruption.resource_name || '').trim().toLowerCase();
        if (dType === 'faculty' && slot.faculty_name.trim().toLowerCase() === dName) {
          conflicts.push({
            type: 'DISRUPTED_FACULTY_STILL_ASSIGNED',
            severity: 'error',
            slotIds: [slot.id],
            message: `${slot.faculty_name} is unavailable (${proposedDisruption.start_time}–${proposedDisruption.end_time}) and cannot teach ${slot.class_name} ${slot.subject}.`,
          });
        }
        if (
          (dType === 'classroom' || dType === 'laboratory' || dType === 'room') &&
          slot.room_name.trim().toLowerCase() === dName
        ) {
          conflicts.push({
            type: 'DISRUPTED_ROOM_STILL_ASSIGNED',
            severity: 'error',
            slotIds: [slot.id],
            message: `${slot.room_name} is unavailable (${proposedDisruption.start_time}–${proposedDisruption.end_time}) and cannot host ${slot.class_name} ${slot.subject}.`,
          });
        }
      }
    }
  }

  // A, B, C — Pairwise overlap conflicts across the entire timetable
  for (let i = 0; i < timetable.length; i++) {
    for (let j = i + 1; j < timetable.length; j++) {
      const a = timetable[i];
      const b = timetable[j];
      if (!intervalsOverlap(a.start_time, a.end_time, b.start_time, b.end_time)) {
        continue;
      }

      // A. Faculty conflict
      if (a.faculty_name.trim().toLowerCase() === b.faculty_name.trim().toLowerCase()) {
        conflicts.push({
          type: 'FACULTY_CONFLICT',
          severity: 'error',
          slotIds: [a.id, b.id],
          message: `Faculty conflict: ${a.faculty_name} is double-booked for ${a.class_name} ${a.subject} (${a.start_time}–${a.end_time}) and ${b.class_name} ${b.subject} (${b.start_time}–${b.end_time}).`,
        });
      }

      // B. Class conflict
      if (a.class_name.trim().toLowerCase() === b.class_name.trim().toLowerCase()) {
        conflicts.push({
          type: 'CLASS_CONFLICT',
          severity: 'error',
          slotIds: [a.id, b.id],
          message: `Class conflict: ${a.class_name} has overlapping sessions ${a.subject} (${a.start_time}–${a.end_time}) and ${b.subject} (${b.start_time}–${b.end_time}).`,
        });
      }

      // C. Room conflict
      if (a.room_name.trim().toLowerCase() === b.room_name.trim().toLowerCase()) {
        conflicts.push({
          type: 'ROOM_CONFLICT',
          severity: 'error',
          slotIds: [a.id, b.id],
          message: `Room conflict: ${a.room_name} is double-booked for ${a.class_name} ${a.subject} (${a.start_time}–${a.end_time}) and ${b.class_name} ${b.subject} (${b.start_time}–${b.end_time}).`,
        });
      }
    }
  }

  // G — Strict full-period availability window checks for replacement resources
  for (const rc of replacementChecks) {
    if (rc.faculty_changed && rc.new_faculty) {
      const fac = facultyMap.get(rc.new_faculty.trim().toLowerCase());
      if (fac && !isCoveredByPeriods(rc.start_time, rc.end_time, fac.available_periods)) {
        conflicts.push({
          type: 'FACULTY_OUTSIDE_AVAILABILITY_WINDOW',
          severity: 'error',
          slotIds: [rc.slot_id],
          message: `Replacement faculty ${fac.name} does not have a configured availability window covering the full period ${rc.start_time}–${rc.end_time}.`,
        });
      }
      if (fac && rc.subject) {
        const compat = checkSubjectCompatibility(fac, rc.subject);
        if (compat === 'unverified') {
          warnings.push({
            type: 'SUBJECT_UNVERIFIED',
            slotIds: [rc.slot_id],
            message: `Subject compatibility for ${fac.name} teaching ${rc.subject} is not configured. Coordinator confirmation is required.`,
          });
        } else if (compat === 'mismatch') {
          warnings.push({
            type: 'SUBJECT_MISMATCH',
            slotIds: [rc.slot_id],
            message: `${fac.name}'s configured subjects (${fac.qualified_subjects.join(', ')}) do not include ${rc.subject}.`,
          });
        }
      }
    }

    if (rc.room_changed && rc.new_room) {
      const room = roomMap.get(rc.new_room.trim().toLowerCase());
      if (room && !isCoveredByPeriods(rc.start_time, rc.end_time, room.available_periods)) {
        conflicts.push({
          type: 'ROOM_OUTSIDE_AVAILABILITY_WINDOW',
          severity: 'error',
          slotIds: [rc.slot_id],
          message: `Replacement room ${room.name} does not have a configured availability window covering the full period ${rc.start_time}–${rc.end_time}.`,
        });
      }
    }
  }

  let status = 'conflict_free';
  if (conflicts.length > 0) {
    status = 'conflict_detected';
  } else if (warnings.length > 0) {
    status = 'needs_confirmation';
  }

  return {
    valid: conflicts.length === 0,
    status,
    conflicts,
    warnings,
    checked_slots: timetable.length,
    checked_at: new Date().toISOString(),
  };
}

/**
 * Helper: Check whether a room is free (no overlapping existing session in `timetable`)
 * AND not unavailable AND has an availability window covering [start, end] (for replacements).
 */
function canUseRoomAsReplacement(room, slot, currentTimetable, disruption) {
  if (!room.is_active) return { ok: false, reason: `${room.name} is inactive.` };
  if (!isRoomTypeCompatible(slot.session_type, room.type)) {
    return {
      ok: false,
      reason: `${room.name} is a ${room.type}; ${slot.session_type === 'lab' ? 'laboratory sessions require a Laboratory' : 'lectures require a Classroom'}.`,
    };
  }
  if (
    disruption &&
    (disruption.disruption_type === 'classroom' ||
      disruption.disruption_type === 'laboratory' ||
      disruption.disruption_type === 'room') &&
    room.name.trim().toLowerCase() === (disruption.resource_name || '').trim().toLowerCase() &&
    intervalsOverlap(slot.start_time, slot.end_time, disruption.start_time, disruption.end_time)
  ) {
    return { ok: false, reason: `${room.name} is the disrupted resource.` };
  }
  if (overlapsAnyPeriod(slot.start_time, slot.end_time, room.unavailable_periods)) {
    return { ok: false, reason: `${room.name} is marked unavailable during ${slot.start_time}–${slot.end_time}.` };
  }
  if (!isCoveredByPeriods(slot.start_time, slot.end_time, room.available_periods)) {
    const winStr =
      room.available_periods.length > 0
        ? room.available_periods.map((p) => `${p.start}–${p.end}`).join(', ')
        : 'none configured';
    return {
      ok: false,
      reason: `${room.name} is only available during [${winStr}], which does not cover the full period ${slot.start_time}–${slot.end_time}.`,
    };
  }
  const busy = currentTimetable.find(
    (other) =>
      other.id !== slot.id &&
      other.room_name.trim().toLowerCase() === room.name.trim().toLowerCase() &&
      intervalsOverlap(other.start_time, other.end_time, slot.start_time, slot.end_time)
  );
  if (busy) {
    return {
      ok: false,
      reason: `${room.name} is already assigned to ${busy.class_name} ${busy.subject} (${busy.start_time}–${busy.end_time}).`,
    };
  }
  return { ok: true, reason: `${room.name} is available for the full slot ${slot.start_time}–${slot.end_time}.` };
}

/**
 * Helper: Check whether a faculty member can take a slot as a replacement.
 */
function canUseFacultyAsReplacement(fac, slot, currentTimetable, disruption) {
  if (!fac.is_active) return { ok: false, reason: `${fac.name} is inactive.` };
  if (
    disruption &&
    disruption.disruption_type === 'faculty' &&
    fac.name.trim().toLowerCase() === (disruption.resource_name || '').trim().toLowerCase() &&
    intervalsOverlap(slot.start_time, slot.end_time, disruption.start_time, disruption.end_time)
  ) {
    return { ok: false, reason: `${fac.name} is the unavailable faculty member.` };
  }
  if (overlapsAnyPeriod(slot.start_time, slot.end_time, fac.unavailable_periods)) {
    return { ok: false, reason: `${fac.name} is marked unavailable during ${slot.start_time}–${slot.end_time}.` };
  }
  if (!isCoveredByPeriods(slot.start_time, slot.end_time, fac.available_periods)) {
    const winStr =
      fac.available_periods.length > 0
        ? fac.available_periods.map((p) => `${p.start}–${p.end}`).join(', ')
        : 'none configured';
    return {
      ok: false,
      reason: `${fac.name} is only available during [${winStr}], which does not cover ${slot.start_time}–${slot.end_time}.`,
    };
  }
  const busy = currentTimetable.find(
    (other) =>
      other.id !== slot.id &&
      other.faculty_name.trim().toLowerCase() === fac.name.trim().toLowerCase() &&
      intervalsOverlap(other.start_time, other.end_time, slot.start_time, slot.end_time)
  );
  if (busy) {
    return {
      ok: false,
      reason: `${fac.name} is already teaching ${busy.class_name} ${busy.subject} (${busy.start_time}–${busy.end_time}).`,
    };
  }
  return { ok: true, reason: `${fac.name} is available for the full slot ${slot.start_time}–${slot.end_time}.` };
}

/**
 * Generates validated replacement recommendations for all affected classes.
 * Strictly respects:
 *  - Full-period availability windows
 *  - Room type compatibility (Lab -> Lab only)
 *  - No double-booking across faculty, class, or room
 *  - Preserving all previous modifications in `timetable`
 *  - Honest subject compatibility reporting (`unverified` if not configured)
 */
export function generateRecommendations({
  disruption,
  affectedClasses,
  timetable,
  facultyList,
  roomList,
  rejectedKeys = [],
}) {
  const recommendations = [];
  const rejectedSet = new Set(rejectedKeys);
  const facultyMap = new Map(facultyList.map((f) => [f.name.trim().toLowerCase(), f]));
  const roomMap = new Map(roomList.map((r) => [r.name.trim().toLowerCase(), r]));

  for (const slot of affectedClasses) {
    const isFacultyDisruption = disruption.disruption_type === 'faculty';
    const isRoomDisruption =
      disruption.disruption_type === 'classroom' ||
      disruption.disruption_type === 'laboratory' ||
      disruption.disruption_type === 'room';

    const evaluatedReasons = [];
    const candidates = [];

    // 1. Build candidate faculties
    let candidateFaculties = [];
    if (isFacultyDisruption) {
      for (const fac of facultyList) {
        if (fac.name.trim().toLowerCase() === slot.faculty_name.trim().toLowerCase()) continue;
        const check = canUseFacultyAsReplacement(fac, slot, timetable, disruption);
        if (check.ok) {
          candidateFaculties.push({ faculty: fac, changed: true });
        } else {
          evaluatedReasons.push(`Faculty ${fac.name}: ${check.reason}`);
        }
      }
    } else {
      const origFac = facultyMap.get(slot.faculty_name.trim().toLowerCase());
      if (origFac) {
        candidateFaculties.push({ faculty: origFac, changed: false });
      }
    }

    // 2. Build candidate rooms
    let candidateRooms = [];
    const currentRoom = roomMap.get(slot.room_name.trim().toLowerCase());
    const currentRoomUsable =
      !isRoomDisruption &&
      currentRoom &&
      currentRoom.is_active &&
      isRoomTypeCompatible(slot.session_type, currentRoom.type) &&
      !overlapsAnyPeriod(slot.start_time, slot.end_time, currentRoom.unavailable_periods) &&
      !timetable.some(
        (other) =>
          other.id !== slot.id &&
          other.room_name.trim().toLowerCase() === currentRoom.name.trim().toLowerCase() &&
          intervalsOverlap(other.start_time, other.end_time, slot.start_time, slot.end_time)
      );

    // Check replacement rooms (always check them for room disruptions, and ALSO offer them for faculty disruptions
    // so e.g. Room 303 is properly recommended when Room 302 is busy or when a clean spare room is available).
    const replacementRooms = [];
    for (const room of roomList) {
      if (room.name.trim().toLowerCase() === slot.room_name.trim().toLowerCase()) continue;
      const check = canUseRoomAsReplacement(room, slot, timetable, disruption);
      if (check.ok) {
        replacementRooms.push({ room, changed: true });
      } else {
        // Only record relevant type rooms or rooms with configured windows so explanations stay crisp
        if (isRoomTypeCompatible(slot.session_type, room.type) || room.available_periods.length > 0) {
          evaluatedReasons.push(`Room ${room.name}: ${check.reason}`);
        }
      }
    }

    if (isRoomDisruption) {
      candidateRooms = replacementRooms;
    } else {
      // For faculty disruptions, prefer keeping current room if completely free & usable;
      // also include spare replacement rooms if current room isn't usable or as an alternative
      // (Notice in the spec example: for SY-B DSA 11:00–12:00, Room 303 is explicitly offered as a clean spare room).
      if (currentRoomUsable && replacementRooms.length > 0) {
        // Put replacement room first ONLY if the current room has another assignment later/same slot, or keep both options ranked
        // Check if current room has another booking in the day (like 302 in the sample data at 12:00)
        const roomHasAnotherBooking = timetable.some(
          (other) =>
            other.id !== slot.id &&
            other.room_name.trim().toLowerCase() === currentRoom.name.trim().toLowerCase()
        );
        if (roomHasAnotherBooking) {
          candidateRooms = [...replacementRooms, { room: currentRoom, changed: false }];
        } else {
          candidateRooms = [{ room: currentRoom, changed: false }, ...replacementRooms];
        }
      } else if (currentRoomUsable) {
        candidateRooms = [{ room: currentRoom, changed: false }];
      } else {
        candidateRooms = replacementRooms;
      }
    }

    // 3. Combine & independently validate every candidate against the ENTIRE timetable
    for (const cf of candidateFaculties) {
      for (const cr of candidateRooms) {
        const key = `${slot.id}|${cf.faculty.name}|${cr.room.name}`;
        if (rejectedSet.has(key)) continue;

        const proposedTimetable = timetable.map((t) =>
          t.id === slot.id
            ? {
                ...t,
                faculty_name: cf.faculty.name,
                room_name: cr.room.name,
                status: 'rescheduled',
              }
            : t
        );

        const validation = validateTimetable({
          timetable: proposedTimetable,
          facultyList,
          roomList,
          proposedDisruption: disruption,
          replacementChecks: [
            {
              slot_id: slot.id,
              start_time: slot.start_time,
              end_time: slot.end_time,
              subject: slot.subject,
              faculty_changed: cf.changed,
              new_faculty: cf.faculty.name,
              room_changed: cr.changed,
              new_room: cr.room.name,
            },
          ],
        });

        const subjectCompatibility = cf.changed
          ? checkSubjectCompatibility(cf.faculty, slot.subject)
          : 'verified';

        // Build clear human-readable explanation
        const parts = [];
        if (cf.changed) {
          const fw = cf.faculty.available_periods.map((p) => `${p.start} to ${p.end}`).join(', ');
          parts.push(
            `${cf.faculty.name} has an available period from ${fw} and no conflicting assignment during ${slot.start_time}–${slot.end_time}.`
          );
        } else {
          parts.push(`${cf.faculty.name} remains the assigned faculty for ${slot.subject}.`);
        }

        if (cr.changed) {
          const rw = cr.room.available_periods.map((p) => `${p.start} to ${p.end}`).join(', ');
          parts.push(
            `${cr.room.name} (${cr.room.type}) is available from ${rw} and free during the affected period.`
          );
        } else {
          parts.push(`${cr.room.name} (${cr.room.type}) remains available during this slot.`);
        }

        if (subjectCompatibility === 'unverified') {
          parts.push(
            `Note: ${cf.faculty.name}'s subject qualifications for ${slot.subject} are not yet configured — please confirm before applying.`
          );
        } else if (subjectCompatibility === 'mismatch') {
          parts.push(
            `Warning: ${cf.faculty.name}'s configured subjects do not list ${slot.subject}.`
          );
        }

        // Scoring for ranking best candidate first
        let score = 0;
        if (validation.valid) score += 1000;
        if (subjectCompatibility === 'verified') score += 200;
        else if (subjectCompatibility === 'unverified') score += 50;
        if (cf.changed && cr.changed) score += 20;
        if (!cr.changed && isFacultyDisruption) score += 5;

        candidates.push({
          key,
          slot_id: slot.id,
          class_name: slot.class_name,
          subject: slot.subject,
          session_type: slot.session_type,
          start_time: slot.start_time,
          end_time: slot.end_time,
          before: {
            faculty_name: slot.faculty_name,
            room_name: slot.room_name,
            start_time: slot.start_time,
            end_time: slot.end_time,
          },
          after: {
            faculty_name: cf.faculty.name,
            room_name: cr.room.name,
            start_time: slot.start_time,
            end_time: slot.end_time,
          },
          faculty_changed: cf.changed,
          room_changed: cr.changed,
          subject_compatibility: subjectCompatibility,
          availability_status: validation.valid ? 'Fully Available' : 'Unavailable / Conflict',
          reason: parts.join(' '),
          validation,
          requires_confirmation: cf.changed && subjectCompatibility !== 'verified',
          score,
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const validCandidates = candidates.filter((c) => c.validation.valid);

    if (validCandidates.length > 0) {
      recommendations.push({
        slot_id: slot.id,
        class_name: slot.class_name,
        subject: slot.subject,
        session_type: slot.session_type,
        start_time: slot.start_time,
        end_time: slot.end_time,
        has_solution: true,
        primary: validCandidates[0],
        alternatives: validCandidates.slice(1, 3),
        evaluated_reasons: evaluatedReasons,
        message: null,
      });
    } else {
      const noSolLabel =
        slot.session_type === 'lab'
          ? `No conflict-free replacement laboratory is currently available for ${slot.class_name} ${slot.subject} (${slot.start_time}–${slot.end_time}).`
          : `No conflict-free replacement is currently available for ${slot.class_name} ${slot.subject} (${slot.start_time}–${slot.end_time}).`;

      recommendations.push({
        slot_id: slot.id,
        class_name: slot.class_name,
        subject: slot.subject,
        session_type: slot.session_type,
        start_time: slot.start_time,
        end_time: slot.end_time,
        has_solution: false,
        primary: null,
        alternatives: [],
        evaluated_reasons: evaluatedReasons,
        message: noSolLabel,
      });
    }
  }

  return recommendations;
}
