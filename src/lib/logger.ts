/**
 * Privacy-safe JSON structured logger with a bounded in-memory ring buffer.
 * Never logs transaction amounts, SMS contents, journal entries, or user secrets.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  event: string;
  meta?: Record<string, string | number | boolean | null>;
}

const MAX_LOG_ENTRIES = 100;
const logBuffer: StructuredLogEntry[] = [];

function emit(
  level: LogLevel,
  scope: string,
  event: string,
  meta?: Record<string, string | number | boolean | null>
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    ts: new Date().toISOString(),
    level,
    scope,
    event,
    ...(meta ? { meta } : {}),
  };
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOG_ENTRIES) {
    logBuffer.splice(0, logBuffer.length - MAX_LOG_ENTRIES);
  }

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  }
  return entry;
}

export const logger = {
  info: (scope: string, event: string, meta?: Record<string, string | number | boolean | null>) =>
    emit('info', scope, event, meta),
  warn: (scope: string, event: string, meta?: Record<string, string | number | boolean | null>) =>
    emit('warn', scope, event, meta),
  error: (scope: string, event: string, meta?: Record<string, string | number | boolean | null>) =>
    emit('error', scope, event, meta),
  getRecentLogs: (): StructuredLogEntry[] => [...logBuffer],
  clear: () => {
    logBuffer.length = 0;
  },
};
