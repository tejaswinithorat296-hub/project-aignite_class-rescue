import { formatTime12h } from './scheduler.js';

/**
 * Generates concise, accurate student notifications.
 * Only called with verified applied modifications or clearly labeled unresolved notices.
 */
export function generateUpdatedNotice({
  class_name,
  subject,
  start_time,
  end_time,
  original_faculty,
  new_faculty,
  original_room,
  new_room,
  reason,
}) {
  const fromStr = formatTime12h(start_time);
  const toStr = formatTime12h(end_time);
  const roomDisplay = /^lab/i.test(new_room) ? new_room : `Room ${new_room}`;
  const origRoomDisplay = /^lab/i.test(original_room) ? original_room : `Room ${original_room}`;

  const facultyChanged = original_faculty !== new_faculty;
  const roomChanged = original_room !== new_room;

  if (facultyChanged && roomChanged) {
    return `Notice: ${class_name} ${subject} lecture scheduled from ${fromStr} to ${toStr} will now be conducted by ${new_faculty} Sir in ${roomDisplay} instead of ${original_faculty} Sir (${origRoomDisplay}). Please follow the updated timetable.`;
  }
  if (facultyChanged) {
    return `Notice: ${class_name} ${subject} scheduled from ${fromStr} to ${toStr} will now be conducted by ${new_faculty} Sir instead of ${original_faculty} Sir in ${roomDisplay}. Please follow the updated timetable.`;
  }
  if (roomChanged) {
    return `Notice: ${class_name} ${subject} scheduled from ${fromStr} to ${toStr} with ${new_faculty} Sir has been shifted from ${origRoomDisplay} to ${roomDisplay}. Please follow the updated timetable.`;
  }
  return `Notice: ${class_name} ${subject} (${fromStr} to ${toStr}) update: ${reason || 'Please check with the timetable coordinator.'}`;
}

export function generateUnresolvedNotice({
  class_name,
  subject,
  start_time,
  end_time,
  original_faculty,
  original_room,
  reason,
}) {
  const fromStr = formatTime12h(start_time);
  const toStr = formatTime12h(end_time);
  const roomDisplay = /^lab/i.test(original_room) ? original_room : `Room ${original_room}`;

  return `[UNRESOLVED DISRUPTION] Notice: ${class_name} ${subject} scheduled from ${fromStr} to ${toStr} (${original_faculty} Sir, ${roomDisplay}) is currently disrupted. ${reason || 'No conflict-free replacement is currently available.'} Students are advised to await further instructions from the Timetable Coordinator.`;
}
