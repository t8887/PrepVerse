import { utf8Encode } from '../../utils/text';

/** One entry for the test tar builder. */
export interface BuildEntry {
  /** Header `name` field (≤ 100 bytes). */
  name: string;
  /** ustar `prefix` field (≤ 155 bytes). */
  prefix?: string;
  /** Type flag; default '0' (file). */
  type?: string;
  data?: string | Uint8Array;
}

function field(target: Uint8Array, offset: number, length: number, value: string): void {
  const bytes = utf8Encode(value);
  if (bytes.length > length) throw new Error(`field too long: ${value}`);
  target.set(bytes, offset);
}

function octal(n: number, length: number): string {
  return n.toString(8).padStart(length - 1, '0') + '\0';
}

/** Builds one 512-byte header block plus padded data. */
function block(entry: BuildEntry): Uint8Array {
  const data =
    typeof entry.data === 'string' ? utf8Encode(entry.data) : (entry.data ?? new Uint8Array(0));
  const header = new Uint8Array(512);
  field(header, 0, 100, entry.name);
  field(header, 100, 8, octal(0o644, 8));
  field(header, 108, 8, octal(0, 8));
  field(header, 116, 8, octal(0, 8));
  field(header, 124, 12, octal(data.length, 12));
  field(header, 136, 12, octal(0, 12));
  header.fill(0x20, 148, 156);
  header[156] = (entry.type ?? '0').charCodeAt(0);
  field(header, 257, 6, 'ustar\0');
  field(header, 263, 2, '00');
  if (entry.prefix) field(header, 345, 155, entry.prefix);
  let sum = 0;
  for (const b of header) sum += b;
  field(header, 148, 8, sum.toString(8).padStart(6, '0') + '\0 ');
  const padded = Math.ceil(data.length / 512) * 512;
  const out = new Uint8Array(512 + padded);
  out.set(header, 0);
  out.set(data, 512);
  return out;
}

/** A PAX record `"<len> key=value\n"` where len counts bytes including itself. */
export function paxRecord(key: string, value: string): string {
  const body = ` ${key}=${value}\n`;
  let len = utf8Encode(body).length + 1;
  while (utf8Encode(String(len) + body).length !== len) len++;
  return String(len) + body;
}

/** Concatenates entries into a tar archive ending with two zero blocks. */
export function buildTar(entries: BuildEntry[], trailing = new Uint8Array(1024)): Uint8Array {
  const parts = entries.map(block);
  const total = parts.reduce((n, p) => n + p.length, 0) + trailing.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  out.set(trailing, off);
  return out;
}
