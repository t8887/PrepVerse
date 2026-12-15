import fs from 'fs';
import path from 'path';

/** Reads a committed excerpt from test/fixtures/excerpts. */
export function excerpt(name: string): string {
  return fs.readFileSync(path.join(__dirname, '../../../test/fixtures/excerpts', name), 'utf8');
}

/** 1-based line number of the first line starting with `prefix`. */
export function lineOf(text: string, prefix: string): number {
  return text.split('\n').findIndex((l) => l.startsWith(prefix)) + 1;
}

/** `n` words of filler, deterministic. */
export function words(n: number, tag = 'w'): string {
  return Array.from({ length: n }, (_, i) => `${tag}${i}`).join(' ');
}
