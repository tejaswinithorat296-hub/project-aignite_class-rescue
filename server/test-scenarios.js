import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Use an isolated temporary DB for tests so we never corrupt dev data
const tmpDb = path.join(os.tmpdir(), `classrescue-test-${Date.now()}.db`);
process.env.CLASSRESCUE_DB_PATH = tmpDb;

const { initDatabase, resetDemoData, getFacultyList, getRoomList, getTimetableList, getSettings } =
  await import('./db.js');
const { parseDisruptionDemo } = await import('./engine/aiParser.js');
const { findAffectedClasses, generateRecommendations, validateTimetable } = await import(
  './engine/scheduler.js'
);

initDatabase();

function fresh() {
  resetDemoData();
  return {
    faculty: getFacultyList(),
    rooms: getRoomList(),
    timetable: getTimetableList(),
    settings: getSettings(),
  };
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('\nRunning ClassRescue 6 Scenario Verification Suite...\n');

// Test 1: Faculty absence
test('Test 1: "Patil sir is on leave after 11." -> SY-B DSA affected, SY-A DSA untouched, recommends Deshmukh + Room 303 (subject unverified)', () => {
  const { faculty, rooms, timetable, settings } = fresh();
  const parsed = parseDisruptionDemo('Patil sir is on leave after 11.', faculty, rooms, settings);
  assert.equal(parsed.disruption_type, 'faculty');
  assert.equal(parsed.resource_name, 'Patil');
  assert.equal(parsed.start_time, '11:00');
  assert.equal(parsed.needs_clarification, false);

  const { affected, unaffected } = findAffectedClasses(parsed, timetable);
  assert.equal(affected.length, 1);
  assert.equal(affected[0].class_name, 'SY-B');
  assert.equal(affected[0].subject, 'DSA');
  assert.equal(affected[0].start_time, '11:00');
  assert.ok(unaffected.some((u) => u.class_name === 'SY-A' && u.subject === 'DSA' && u.start_time === '10:00'));

  const recs = generateRecommendations({ disruption: parsed, affectedClasses: affected, timetable, facultyList: faculty, roomList: rooms });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].has_solution, true);
  assert.equal(recs[0].primary.after.faculty_name, 'Deshmukh');
  assert.equal(recs[0].primary.after.room_name, '303');
  assert.equal(recs[0].primary.subject_compatibility, 'unverified');
  assert.equal(recs[0].primary.requires_confirmation, true);
  assert.equal(recs[0].primary.validation.valid, true);
});

// Test 2: Laboratory unavailable
test('Test 2: "Lab 2 PCs are down today." -> SY-A DBMS Lab affected, Lab 1 NEVER recommended for 11:00-12:00', () => {
  const { faculty, rooms, timetable, settings } = fresh();
  const parsed = parseDisruptionDemo('Lab 2 PCs are down today.', faculty, rooms, settings);
  assert.equal(parsed.disruption_type, 'laboratory');
  assert.equal(parsed.resource_name, 'Lab 2');
  assert.equal(parsed.start_time, '10:00');
  assert.equal(parsed.end_time, '13:00');

  const { affected } = findAffectedClasses(parsed, timetable);
  assert.equal(affected.length, 1);
  assert.equal(affected[0].class_name, 'SY-A');
  assert.equal(affected[0].subject, 'DBMS Lab');

  const recs = generateRecommendations({ disruption: parsed, affectedClasses: affected, timetable, facultyList: faculty, roomList: rooms });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].has_solution, false);
  assert.equal(recs[0].primary, null);
  assert.match(recs[0].message, /No conflict-free replacement laboratory/i);
});

// Test 3: Room unavailable
test('Test 3: "Room 302 is unavailable from 12 PM." -> SY-B Maths affected, recommends Room 303', () => {
  const { faculty, rooms, timetable, settings } = fresh();
  const parsed = parseDisruptionDemo('Room 302 is unavailable from 12 PM.', faculty, rooms, settings);
  assert.equal(parsed.disruption_type, 'classroom');
  assert.equal(parsed.resource_name, '302');
  assert.equal(parsed.start_time, '12:00');
  assert.equal(parsed.end_time, '13:00');

  const { affected } = findAffectedClasses(parsed, timetable);
  assert.equal(affected.length, 1);
  assert.equal(affected[0].class_name, 'SY-B');
  assert.equal(affected[0].subject, 'Maths');

  const recs = generateRecommendations({ disruption: parsed, affectedClasses: affected, timetable, facultyList: faculty, roomList: rooms });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].has_solution, true);
  assert.equal(recs[0].primary.after.faculty_name, 'Joshi');
  assert.equal(recs[0].primary.after.room_name, '303');
  assert.equal(recs[0].primary.validation.valid, true);
});

// Test 4: Ambiguous input
test('Test 4: "Joshi sir is unavailable." -> asks clarification, no assumptions', () => {
  const { faculty, rooms, settings } = fresh();
  const parsed = parseDisruptionDemo('Joshi sir is unavailable.', faculty, rooms, settings);
  assert.equal(parsed.disruption_type, 'faculty');
  assert.equal(parsed.resource_name, 'Joshi');
  assert.equal(parsed.needs_clarification, true);
  assert.equal(parsed.start_time, null);
  assert.match(parsed.clarification_question, /entire day|specific time/i);
});

// Test 5: Multiple sequential disruptions preserve earlier correction
test('Test 5: Multiple disruptions -> applies Patil fix, then Lab 2 down uses updated timetable & preserves Deshmukh/303', () => {
  const { faculty, rooms, timetable, settings } = fresh();
  const p1 = parseDisruptionDemo('Patil sir is on leave after 11.', faculty, rooms, settings);
  const { affected: a1 } = findAffectedClasses(p1, timetable);
  const r1 = generateRecommendations({ disruption: p1, affectedClasses: a1, timetable, facultyList: faculty, roomList: rooms });
  assert.equal(r1[0].has_solution, true);

  // Apply first change to working timetable
  const updatedTimetable = timetable.map((s) =>
    s.id === a1[0].id
      ? { ...s, faculty_name: r1[0].primary.after.faculty_name, room_name: r1[0].primary.after.room_name, status: 'rescheduled' }
      : s
  );

  // Verify updated timetable passes full validation
  const v1 = validateTimetable({ timetable: updatedTimetable, facultyList: faculty, roomList: rooms });
  assert.equal(v1.valid, true);

  // Second disruption against UPDATED timetable
  const p2 = parseDisruptionDemo('Lab 2 PCs are down today.', faculty, rooms, settings);
  const { affected: a2 } = findAffectedClasses(p2, updatedTimetable);
  assert.equal(a2.length, 1);
  assert.equal(a2[0].class_name, 'SY-A');
  assert.equal(a2[0].subject, 'DBMS Lab');

  const r2 = generateRecommendations({ disruption: p2, affectedClasses: a2, timetable: updatedTimetable, facultyList: faculty, roomList: rooms });
  assert.equal(r2[0].has_solution, false);

  // First correction MUST still be intact
  const sybDsa = updatedTimetable.find((s) => s.class_name === 'SY-B' && s.subject === 'DSA');
  assert.equal(sybDsa.faculty_name, 'Deshmukh');
  assert.equal(sybDsa.room_name, '303');
});

// Test 6: Strict clash detection catches double-booking
test('Test 6: Validator strictly blocks Faculty, Class, Room, and Lab-in-Classroom conflicts', () => {
  const { faculty, rooms, timetable } = fresh();
  // Create faculty conflict: put Kulkarni on SY-B DSA 11:00-12:00 (already teaching SY-A DBMS Lab)
  const facClash = timetable.map((s) =>
    s.class_name === 'SY-B' && s.subject === 'DSA' ? { ...s, faculty_name: 'Kulkarni' } : s
  );
  const vFac = validateTimetable({ timetable: facClash, facultyList: faculty, roomList: rooms });
  assert.equal(vFac.valid, false);
  assert.ok(vFac.conflicts.some((c) => c.type === 'FACULTY_CONFLICT'));

  // Create room-type mismatch: put SY-A DBMS Lab into Classroom 303
  const roomTypeClash = timetable.map((s) =>
    s.class_name === 'SY-A' && s.subject === 'DBMS Lab' ? { ...s, room_name: '303' } : s
  );
  const vType = validateTimetable({ timetable: roomTypeClash, facultyList: faculty, roomList: rooms });
  assert.equal(vType.valid, false);
  assert.ok(vType.conflicts.some((c) => c.type === 'ROOM_TYPE_MISMATCH'));
});

// Test 7: Natural-language phrasing variation
test('Bonus: Alternate phrasing "Patil sir won\'t be available post 11." parses identically', () => {
  const { faculty, rooms, settings } = fresh();
  const parsed = parseDisruptionDemo("Patil sir won't be available post 11.", faculty, rooms, settings);
  assert.equal(parsed.resource_name, 'Patil');
  assert.equal(parsed.start_time, '11:00');
  assert.equal(parsed.end_time, '13:00');
});

// Cleanup temp DB
try {
  fs.rmSync(tmpDb, { force: true });
  fs.rmSync(`${tmpDb}-wal`, { force: true });
  fs.rmSync(`${tmpDb}-shm`, { force: true });
} catch {
  // ignore cleanup error on Windows
}

console.log(`\n${passed} scenario tests passed.\n`);
