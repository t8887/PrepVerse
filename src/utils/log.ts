/** Numbers and flags only: log lines can never carry note text (SPEC R5). */
export type LogFields = Record<string, number | boolean>;

/** One recorded line. */
export interface LogLine {
  at: number;
  event: string;
  fields: LogFields;
}

const MAX_LINES = 200;
const EVENT = /^[a-z0-9][a-z0-9._-]*$/;
const lines: LogLine[] = [];

/** Records an event code with numeric fields in a 200-line ring buffer (for the dev log screen). */
export function log(event: string, fields: LogFields = {}): void {
  lines.push({
    at: Date.now(),
    event: EVENT.test(event) ? event : 'invalid-event',
    fields: { ...fields },
  });
  if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);
}

/** The most recent log lines, oldest first. */
export function recentLogs(): readonly LogLine[] {
  return lines;
}

/** Empties the buffer. */
export function clearLogs(): void {
  lines.length = 0;
}
