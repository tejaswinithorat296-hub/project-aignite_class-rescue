/**
 * ClassRescue — Natural-Language Disruption Parser
 *
 * Uses Gemini API if GEMINI_API_KEY is set, or OpenAI API if OPENAI_API_KEY is set.
 * When no external API key is configured, uses a transparent deterministic Demo NLP Parser
 * (`parser_mode: "demo"`) — never pretending an external AI call occurred.
 */

function normalizeTimeToken(rawHour, rawMin, rawMeridiem, defaultDayStart = '10:00') {
  let h = Number(rawHour);
  let m = rawMin ? Number(rawMin) : 0;
  const mer = rawMeridiem ? rawMeridiem.toLowerCase() : null;

  if (mer === 'pm' && h < 12) h += 12;
  if (mer === 'am' && h === 12) h = 0;

  // For college timetable hours like "1", "2", "3" without am/pm, treat 1–7 as PM
  if (!mer && h >= 1 && h <= 7) {
    h += 12;
  }

  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Resolve a resource mention strictly against actual configured faculty & rooms.
 * Never invents faculty, classrooms, or laboratories.
 */
function matchConfiguredResource(message, facultyList, roomList) {
  const lower = message.toLowerCase();

  // Check rooms/labs first (specific patterns like "Lab 2", "Room 302", "302")
  for (const room of roomList) {
    const rName = room.name.toLowerCase();
    const escaped = rName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`\\b${escaped}\\b`, 'i'),
      room.type === 'Classroom' ? new RegExp(`\\broom\\s*${escaped}\\b`, 'i') : null,
      room.type === 'Laboratory' ? new RegExp(`\\b${escaped.replace(/\s+/g, '\\s*')}\\b`, 'i') : null,
    ].filter(Boolean);

    if (patterns.some((p) => p.test(message))) {
      return {
        type: room.type === 'Laboratory' ? 'laboratory' : 'classroom',
        name: room.name,
        matched: true,
      };
    }
  }

  // Check faculty names strictly from DB
  for (const fac of facultyList) {
    const fName = fac.name.toLowerCase();
    const escaped = fName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
      return {
        type: 'faculty',
        name: fac.name,
        matched: true,
      };
    }
  }

  return { type: 'unknown', name: '', matched: false };
}

/**
 * Deterministic local Demo NLP parser that handles varied everyday phrasings
 * and flags ambiguous messages for clarification instead of guessing.
 */
export function parseDisruptionDemo(message, facultyList, roomList, settings = {}) {
  const text = (message || '').trim();
  const lower = text.toLowerCase();
  const dayStart = settings.day_start || '10:00';
  const dayEnd = settings.day_end || '13:00';

  const res = matchConfiguredResource(text, facultyList, roomList);

  if (!res.matched) {
    return {
      parser_mode: 'demo',
      disruption_type: 'unknown',
      resource_name: '',
      start_time: null,
      end_time: null,
      date: 'today',
      scope: 'unknown',
      confidence: 'low',
      needs_clarification: true,
      clarification_question:
        'I could not match a configured faculty member, classroom, or laboratory in your message. Please specify an exact name (e.g. Patil, Kulkarni, Joshi, Deshmukh, Room 302, or Lab 2).',
      missing_fields: ['resource_name'],
    };
  }

  // Extract explicit time range: "from 11 to 13", "11:00-12:00", "between 11 am and 12 pm"
  const rangeRegex =
    /(?:from|between)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|–|-|and|till|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
  const rangeMatch = text.match(rangeRegex);

  let start_time = null;
  let end_time = null;
  let scope = 'unspecified';

  if (rangeMatch) {
    const s = normalizeTimeToken(rangeMatch[1], rangeMatch[2], rangeMatch[3], dayStart);
    const e = normalizeTimeToken(rangeMatch[4], rangeMatch[5], rangeMatch[6], dayStart);
    if (s && e) {
      start_time = s;
      end_time = e;
      scope = 'period';
    }
  }

  // Extract open-ended "after 11", "post 11", "from 12 PM", "onwards 11", "11 onwards"
  if (!start_time) {
    const afterRegex =
      /(?:after|post|from|since|starting(?:\s+at)?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
    const onwardsRegex = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:onwards|onward)/i;
    const m = text.match(afterRegex) || text.match(onwardsRegex);
    if (m) {
      start_time = normalizeTimeToken(m[1], m[2], m[3], dayStart);
      end_time = dayEnd;
      scope = 'remaining_day';
    }
  }

  // Extract "before 12", "until 11", "till 12 PM"
  if (!start_time) {
    const beforeRegex = /(?:before|until|till|up to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
    const m = text.match(beforeRegex);
    if (m) {
      start_time = dayStart;
      end_time = normalizeTimeToken(m[1], m[2], m[3], dayStart);
      scope = 'period';
    }
  }

  // Extract natural time-of-day phrases
  if (!start_time) {
    if (/\b(?:afternoon|post[- ]?lunch|last lecture|final lecture)\b/i.test(lower)) {
      start_time = '12:00';
      end_time = dayEnd;
      scope = 'period';
    } else if (/\b(?:morning|first lecture|early)\b/i.test(lower)) {
      start_time = dayStart;
      end_time = '12:00';
      scope = 'period';
    }
  }

  // Extract explicit full-day phrases
  const fullDayIndicators =
    /\b(?:today|all day|full day|entire day|whole day|the whole day|down today|absent today|on leave today|out today|closed today|not coming today|won't be in today|cannot come today)\b/i;

  if (!start_time && fullDayIndicators.test(lower)) {
    start_time = dayStart;
    end_time = dayEnd;
    scope = 'full_day';
  }

  // If still no time specified -> AMBIGUOUS! Never assume! Ask clarification.
  if (!start_time || !end_time) {
    const label =
      res.type === 'faculty'
        ? `${res.name} sir/ma'am`
        : res.name;
    return {
      parser_mode: 'demo',
      disruption_type: res.type,
      resource_name: res.name,
      start_time: null,
      end_time: null,
      date: 'today',
      scope: 'ambiguous',
      confidence: 'medium',
      needs_clarification: true,
      clarification_question: `Should ${label} be marked unavailable for the entire day (${dayStart}–${dayEnd}) or from a specific time?`,
      missing_fields: ['start_time', 'end_time'],
    };
  }

  return {
    parser_mode: 'demo',
    disruption_type: res.type,
    resource_name: res.name,
    start_time,
    end_time,
    date: 'today',
    scope,
    confidence: 'high',
    needs_clarification: false,
    clarification_question: null,
    missing_fields: [],
  };
}

function buildSystemPrompt(facultyList, roomList, settings) {
  const facultyNames = facultyList.map((f) => f.name).join(', ');
  const roomNames = roomList.map((r) => `${r.name} (${r.type})`).join(', ');
  const dayStart = settings.day_start || '10:00';
  const dayEnd = settings.day_end || '13:00';

  return `You are ClassRescue's natural-language disruption extractor for a college timetable system.
Today's schedule spans ${dayStart} to ${dayEnd}.
ONLY these faculty exist: [${facultyNames}].
ONLY these rooms/labs exist: [${roomNames}].
NEVER invent any faculty, room, lab, or time slot.

Extract the disruption into STRICT JSON with exactly these fields:
{
  "disruption_type": "faculty" | "classroom" | "laboratory" | "unknown",
  "resource_name": string (exact name from the lists above, or "" if unmatched),
  "start_time": "HH:MM" | null (24-hour format),
  "end_time": "HH:MM" | null (24-hour format),
  "date": "today",
  "scope": "full_day" | "remaining_day" | "period" | "ambiguous",
  "confidence": "high" | "medium" | "low",
  "needs_clarification": boolean,
  "clarification_question": string | null,
  "missing_fields": string[]
}

Rules:
- If the message says "after 11", "post 11", "from 11", start_time is "11:00" and end_time is "${dayEnd}".
- If the message says "today", "full day", "all day", "down today", "absent today", start_time is "${dayStart}" and end_time is "${dayEnd}".
- If the message says "afternoon", start_time is "12:00" and end_time is "${dayEnd}".
- If NO time / duration / "today" is specified (e.g. "Patil sir is unavailable." or "Joshi sir is unavailable."), set needs_clarification=true, start_time=null, end_time=null, and ask whether they should be marked unavailable for the entire day or from a specific time.
- Return ONLY valid JSON with no markdown fences.`;
}

async function callGeminiAPI(message, facultyList, roomList, settings) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(facultyList, roomList, settings) }],
      },
      contents: [{ role: 'user', parts: [{ text: message }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    }),
  });

  if (!resp.ok) {
    throw new Error(`Gemini API error (${resp.status}): ${await resp.text()}`);
  }
  const data = await resp.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Empty response from Gemini API');
  const parsed = JSON.parse(rawText);
  return { ...parsed, parser_mode: 'gemini' };
}

async function callOpenAIAPI(message, facultyList, roomList, settings) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildSystemPrompt(facultyList, roomList, settings) },
        { role: 'user', content: message },
      ],
    }),
  });

  if (!resp.ok) {
    throw new Error(`OpenAI API error (${resp.status}): ${await resp.text()}`);
  }
  const data = await resp.json();
  const rawText = data?.choices?.[0]?.message?.content;
  if (!rawText) throw new Error('Empty response from OpenAI API');
  const parsed = JSON.parse(rawText);
  return { ...parsed, parser_mode: 'openai' };
}

/**
 * Ensures any LLM output cannot hallucinate faculty or rooms that don't exist in the DB.
 */
function sanitizeParsedOutput(parsed, facultyList, roomList) {
  const out = { ...parsed };
  const nameLower = (out.resource_name || '').trim().toLowerCase();

  if (out.disruption_type === 'faculty') {
    const match = facultyList.find((f) => f.name.trim().toLowerCase() === nameLower);
    if (!match) {
      return {
        ...out,
        disruption_type: 'unknown',
        resource_name: '',
        needs_clarification: true,
        clarification_question: `I could not verify a configured faculty member named "${out.resource_name}". Please choose from: ${facultyList.map((f) => f.name).join(', ')}.`,
      };
    }
    out.resource_name = match.name;
  } else if (out.disruption_type === 'classroom' || out.disruption_type === 'laboratory' || out.disruption_type === 'room') {
    const match = roomList.find(
      (r) =>
        r.name.trim().toLowerCase() === nameLower ||
        `room ${r.name}`.toLowerCase() === nameLower ||
        r.name.trim().toLowerCase() === nameLower.replace(/^room\s+/i, '')
    );
    if (!match) {
      return {
        ...out,
        disruption_type: 'unknown',
        resource_name: '',
        needs_clarification: true,
        clarification_question: `I could not verify a configured room/lab named "${out.resource_name}". Please choose from: ${roomList.map((r) => r.name).join(', ')}.`,
      };
    }
    out.resource_name = match.name;
    out.disruption_type = match.type === 'Laboratory' ? 'laboratory' : 'classroom';
  }
  return out;
}

export async function parseDisruption(message, facultyList, roomList, settings = {}) {
  let result;
  let apiError = null;

  if (process.env.GEMINI_API_KEY) {
    try {
      result = await callGeminiAPI(message, facultyList, roomList, settings);
    } catch (err) {
      apiError = err.message;
    }
  } else if (process.env.OPENAI_API_KEY) {
    try {
      result = await callOpenAIAPI(message, facultyList, roomList, settings);
    } catch (err) {
      apiError = err.message;
    }
  }

  if (!result) {
    result = parseDisruptionDemo(message, facultyList, roomList, settings);
    if (apiError) {
      result.fallback_reason = `External AI API unavailable (${apiError}); used deterministic demo parser.`;
    }
  }

  return sanitizeParsedOutput(result, facultyList, roomList);
}

export function getAIStatus() {
  if (process.env.GEMINI_API_KEY) {
    return {
      mode: 'gemini',
      provider: 'Google Gemini API',
      model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
      configured: true,
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      mode: 'openai',
      provider: 'OpenAI API',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      configured: true,
    };
  }
  return {
    mode: 'demo',
    provider: 'Deterministic Demo NLP Parser',
    model: 'local-rule-engine-v1',
    configured: false,
  };
}
