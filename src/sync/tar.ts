import { utf8Decode } from '../utils/text';

/** A regular file read from a tar archive; `bytes` is a view into the source buffer. */
export interface TarEntry {
  path: string;
  bytes: Uint8Array;
}

const BLOCK = 512;

function isZeroBlock(data: Uint8Array, off: number): boolean {
  for (let i = off; i < off + BLOCK; i++) if (data[i] !== 0) return false;
  return true;
}

function cString(data: Uint8Array, start: number, length: number): string {
  let end = start;
  const limit = start + length;
  while (end < limit && data[end] !== 0) end++;
  return utf8Decode(data.subarray(start, end));
}

function octal(data: Uint8Array, start: number, length: number): number {
  if (data[start]! & 0x80) throw new Error('Tar entry size uses an unsupported encoding');
  const text = cString(data, start, length).trim();
  if (text === '') return 0;
  const n = parseInt(text, 8);
  if (Number.isNaN(n)) throw new Error('Tar header has an invalid size field');
  return n;
}

/** Parses PAX records `"<len> key=value\n"`; `len` counts bytes of the whole record. */
function parsePax(payload: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {};
  let pos = 0;
  while (pos < payload.length) {
    let sp = pos;
    while (sp < payload.length && payload[sp] !== 0x20) sp++;
    const len = parseInt(utf8Decode(payload.subarray(pos, sp)), 10);
    if (!Number.isFinite(len) || len <= 0 || pos + len > payload.length) break;
    const record = utf8Decode(payload.subarray(sp + 1, pos + len)).replace(/\n$/, '');
    const eq = record.indexOf('=');
    if (eq > 0) out[record.slice(0, eq)] = record.slice(eq + 1);
    pos += len;
  }
  return out;
}

/**
 * Iterates the regular files of an uncompressed tar archive (ustar, PAX and git-archive output).
 * Directories and other entry types are skipped; `onGlobal` receives PAX global headers,
 * where GitHub stores `comment=<commit sha>`.
 */
export function* untar(
  data: Uint8Array,
  onGlobal?: (headers: Record<string, string>) => void,
): Generator<TarEntry, void, undefined> {
  let off = 0;
  let zeroBlocks = 0;
  let nextPath: string | undefined;
  while (off + BLOCK <= data.length) {
    if (isZeroBlock(data, off)) {
      zeroBlocks++;
      off += BLOCK;
      if (zeroBlocks >= 2) return;
      continue;
    }
    zeroBlocks = 0;
    const name = cString(data, off, 100);
    const size = octal(data, off + 124, 12);
    const type = data[off + 156]!;
    const ustar = cString(data, off + 257, 5) === 'ustar';
    const prefix = ustar ? cString(data, off + 345, 155) : '';
    const dataStart = off + BLOCK;
    const dataEnd = dataStart + size;
    if (dataEnd > data.length) throw new Error('Tar archive is truncated');
    const payload = data.subarray(dataStart, dataEnd);
    off = dataStart + Math.ceil(size / BLOCK) * BLOCK;

    if (type === 0x78 /* x */) {
      const pax = parsePax(payload);
      if (pax.path !== undefined) nextPath = pax.path;
      continue;
    }
    if (type === 0x67 /* g */) {
      onGlobal?.(parsePax(payload));
      continue;
    }
    const path = nextPath ?? (prefix ? `${prefix}/${name}` : name);
    nextPath = undefined;
    if (type === 0x30 /* 0 */ || type === 0) yield { path, bytes: payload };
  }
}
