import { load } from 'js-yaml';
import type { ParseWarning } from './types';

/** Result of reading the optional YAML header. */
export interface FrontmatterResult {
  /** Number of lines the header occupies, delimiters included (0 when absent). */
  lineCount: number;
  data: Record<string, unknown> | null;
  warning?: ParseWarning;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Splits and parses a leading `---` YAML block; read-only, never throws. */
export function readFrontmatter(lines: readonly string[]): FrontmatterResult {
  if (lines[0]?.trim() !== '---') return { lineCount: 0, data: null };
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    const t = lines[i]!.trim();
    if (t === '---' || t === '...') {
      end = i;
      break;
    }
  }
  if (end === -1) return { lineCount: 0, data: null };
  const lineCount = end + 1;
  const yaml = lines.slice(1, end).join('\n');
  try {
    const parsed = load(yaml);
    if (parsed === null || parsed === undefined) return { lineCount, data: {} };
    if (typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        lineCount,
        data: null,
        warning: { line: 1, code: 'yaml', detail: 'frontmatter is not a mapping' },
      };
    }
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      data[k] = v instanceof Date ? v.toISOString().slice(0, 10) : v;
    }
    if ('next_review' in data && !isValidIsoDate(data.next_review)) delete data.next_review;
    return { lineCount, data };
  } catch (e) {
    const reason = (e as { reason?: unknown }).reason;
    // The error message embeds a snippet of the YAML; keep only the reason (no note text).
    return {
      lineCount,
      data: null,
      warning: {
        line: 1,
        code: 'yaml',
        detail: typeof reason === 'string' ? reason : 'invalid YAML',
      },
    };
  }
}
