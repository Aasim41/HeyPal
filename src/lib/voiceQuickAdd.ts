'use client';

import { db, generateId, nowISO, toLocalDateStr, type DBReminder, type DBTask } from './db';
import { formatTriggerPreview, makeNumericId, scheduleAlarmWithResult } from './koraNotifications';
import { emitDataUpdated } from './dataEvents';

export interface ParsedVoiceResult {
  kind: 'alarm' | 'task';
  title: string;
  timeHHMM?: string;
  dateISO?: string;
  repeat?: DBReminder['repeat'];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function cleanTitle(raw: string): string {
  let t = raw.trim();
  t = t
    .replace(/^(hey\s+pal[,.\s]*)?/i, '')
    .replace(/^(please\s+)?(remind me to|set an alarm to|set alarm to|set alarm for|alarm for|add task|add a task|task)\s+/i, '')
    .replace(/\b(every\s*day|daily|weekdays?|on weekdays?|tomorrow|today|tonight)\b/gi, '')
    .replace(/\b(in\s+\d+\s*(min|mins|minute|minutes|hr|hrs|hour|hours))\b/gi, '')
    .replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/gi, '')
    .replace(/\bat\s+\d{1,2}(:\d{2})?\b/gi, '')
    .replace(/\b(morning|afternoon|evening|night)\b/gi, '')
    .replace(/\s+(at|on|for|by|to)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!t) return raw.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Parses natural spoken phrases offline (e.g. "Call Mom tomorrow at 7 PM" -> Alarm,
 * "Buy milk and eggs" -> Task). Zero API keys or cloud calls.
 */
export function parseVoiceQuickCommand(rawText: string): ParsedVoiceResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const now = new Date();

  let repeat: DBReminder['repeat'] = 'none';
  if (/\b(every\s*day|daily)\b/.test(lower)) repeat = 'daily';
  else if (/\bweekdays?\b/.test(lower)) repeat = 'weekdays';

  let targetDate = new Date(now);
  if (/\btomorrow\b/.test(lower)) {
    targetDate.setDate(targetDate.getDate() + 1);
  }

  let hasTime = false;
  let hh = 9;
  let mm = 0;

  // Relative phrases: "in 30 minutes", "in 2 hours"
  const relMatch = lower.match(/\bin\s+(\d+)\s*(min|mins|minute|minutes|hr|hrs|hour|hours)\b/);
  if (relMatch) {
    const qty = parseInt(relMatch[1], 10);
    const isHr = relMatch[2].startsWith('h');
    targetDate = new Date(now.getTime() + qty * (isHr ? 3600000 : 60000));
    hh = targetDate.getHours();
    mm = targetDate.getMinutes();
    hasTime = true;
  }

  // Absolute time: "7 PM", "7:30 am", "at 19:00", "at 8"
  if (!hasTime) {
    const ampmMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/);
    if (ampmMatch) {
      let parsedH = parseInt(ampmMatch[1], 10);
      const parsedM = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
      const isPm = ampmMatch[3].startsWith('p');
      if (isPm && parsedH < 12) parsedH += 12;
      if (!isPm && parsedH === 12) parsedH = 0;
      if (parsedH >= 0 && parsedH <= 23 && parsedM >= 0 && parsedM <= 59) {
        hh = parsedH;
        mm = parsedM;
        hasTime = true;
      }
    } else {
      const atMatch = lower.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/);
      if (atMatch) {
        let parsedH = parseInt(atMatch[1], 10);
        const parsedM = atMatch[2] ? parseInt(atMatch[2], 10) : 0;
        if (parsedH >= 1 && parsedH <= 11 && /\b(evening|night|tonight|pm)\b/.test(lower)) {
          parsedH += 12;
        }
        if (parsedH >= 0 && parsedH <= 23 && parsedM >= 0 && parsedM <= 59) {
          hh = parsedH;
          mm = parsedM;
          hasTime = true;
        }
      }
    }
  }

  const alarmIntent = /\b(remind|alarm|wake|medicine|call)\b/.test(lower) || hasTime || repeat !== 'none' || /\btomorrow\b/.test(lower);

  if (alarmIntent && (hasTime || repeat !== 'none' || /\b(alarm|remind)\b/.test(lower))) {
    if (!hasTime) {
      if (/\b(evening|night|tonight)\b/.test(lower)) {
        hh = 20;
        mm = 0;
      } else if (/\bafternoon\b/.test(lower)) {
        hh = 14;
        mm = 0;
      } else {
        hh = 9;
        mm = 0;
      }
    }
    const timeHHMM = `${pad2(hh)}:${pad2(mm)}`;
    const dateISO = toLocalDateStr(targetDate);
    return {
      kind: 'alarm',
      title: cleanTitle(text) || 'Voice alarm',
      timeHHMM,
      dateISO,
      repeat,
    };
  }

  return {
    kind: 'task',
    title: cleanTitle(text) || text,
  };
}

/**
 * Saves and schedules the parsed spoken command automatically — returning a plain toast message.
 */
export async function executeVoiceQuickAdd(rawText: string): Promise<{ kind: 'alarm' | 'task'; message: string }> {
  const parsed = parseVoiceQuickCommand(rawText);

  if (parsed.kind === 'alarm' && parsed.timeHHMM) {
    const dateISO = parsed.dateISO || toLocalDateStr(new Date());
    const rem: DBReminder = {
      id: generateId(),
      title: parsed.title,
      timeHHMM: parsed.timeHHMM,
      dateISO: parsed.repeat === 'none' ? dateISO : undefined,
      remindAt: new Date(`${dateISO}T${parsed.timeHHMM}:00`).toISOString(),
      repeat: parsed.repeat || 'none',
      advanceMinutes: 0,
      enabled: true,
      notifId: makeNumericId(),
      completed: false,
      created_at: nowISO(),
    };
    await db.reminders.put(rem);
    const res = await scheduleAlarmWithResult(rem);
    emitDataUpdated('reminders');
    const preview = formatTriggerPreview(rem.timeHHMM, 0);
    if (!res.scheduled && res.reason === 'permission_denied') {
      return { kind: 'alarm', message: `Alarm "${rem.title}" saved (${preview}). Allow notifications to ring.` };
    }
    return {
      kind: 'alarm',
      message: `Alarm set: ${rem.title} at ${preview}${rem.repeat !== 'none' ? ` (${rem.repeat})` : ''}`,
    };
  }

  const task: DBTask = {
    id: generateId(),
    title: parsed.title,
    priority: 'medium',
    category: 'personal',
    completed: false,
    created_at: nowISO(),
  };
  await db.tasks.put(task);
  emitDataUpdated('tasks');
  return { kind: 'task', message: `Task added: ${task.title}` };
}
