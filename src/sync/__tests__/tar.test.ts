import fs from 'fs';
import path from 'path';
import { ungzip } from 'pako';
import { utf8Decode, utf8DecodeFallback, utf8Encode } from '../../utils/text';
import { gitBlobSha } from '../blobSha';
import { untar, type TarEntry } from '../tar';
import { buildTar, paxRecord } from './tarBuilder';

const FIXTURE = path.join(__dirname, '../../../test/fixtures/git-archive.tar.gz');
const COMMIT = '66d5f3668dd1c97883a13b443c37f5c28654746e';
const TOP = 't8887-interview-practice-66d5f36/';

function collect(bytes: Uint8Array) {
  const globals: Record<string, string>[] = [];
  const entries: TarEntry[] = [];
  for (const e of untar(bytes, (g) => globals.push(g))) entries.push(e);
  return { entries, globals };
}

describe('untar: real `git archive` output', () => {
  const tar = ungzip(new Uint8Array(fs.readFileSync(FIXTURE)));
  const { entries, globals } = collect(tar);
  const byPath = new Map(entries.map((e) => [e.path, e]));

  it('exposes the PAX global header comment (the commit sha)', () => {
    expect(globals).toHaveLength(1);
    expect(globals[0]!.comment).toBe(COMMIT);
  });

  it('yields only files, with full paths', () => {
    expect(entries.map((e) => e.path).sort()).toEqual(
      [
        '.claude/settings.md',
        '01-JavaScript/' + 'a'.repeat(60) + '/' + 'b'.repeat(60) + '/prefix-split.md',
        '03-NodeJS/01-event-loop.md',
        '03-NodeJS/multi-block.md',
        '03-NodeJS/not-markdown.js',
        '03-NodeJS/unicode-é.md',
        '12-Company/acme.md',
        'CLAUDE.md',
        'README.md',
        '_meta/NOTES.md',
      ].map((p) => TOP + p),
    );
  });

  it('returns exact bytes: git blob shas match `git ls-tree`', () => {
    const sha = (p: string) => gitBlobSha(byPath.get(TOP + p)!.bytes);
    expect(sha('03-NodeJS/01-event-loop.md')).toBe('75c5f2ff2e8c62312a182c6cf8997b6a8e48307b');
    expect(sha('03-NodeJS/multi-block.md')).toBe('09a7c012bc75c11de6c6bdb92805491d289cb74c');
    expect(sha('README.md')).toBe('f3954314c1026028e77ea3a765aadefa67b45195');
    expect(sha('03-NodeJS/unicode-é.md')).toBe('9bfce1989cdf2cb2425a24bced845e2cdefaf13d');
    expect(byPath.get(TOP + '03-NodeJS/multi-block.md')!.bytes.length).toBe(1300);
  });

  it('decodes UTF-8 content and names', () => {
    expect(utf8Decode(byPath.get(TOP + '03-NodeJS/unicode-é.md')!.bytes)).toBe('# Héllo ✓\n');
  });
});

describe('untar: hand-built archives', () => {
  it('joins the ustar prefix and name', () => {
    const { entries } = collect(
      buildTar([{ prefix: 'top/' + 'p'.repeat(120), name: 'file.md', data: 'x' }]),
    );
    expect(entries[0]!.path).toBe('top/' + 'p'.repeat(120) + '/file.md');
  });

  it('uses a PAX `path` record for the next entry only', () => {
    const longPath = 'top/' + 'q'.repeat(300) + '/é.md';
    const { entries } = collect(
      buildTar([
        { name: 'PaxHeader', type: 'x', data: paxRecord('path', longPath) },
        { name: 'short-name.md', data: 'one' },
        { name: 'next.md', data: 'two' },
      ]),
    );
    expect(entries.map((e) => e.path)).toEqual([longPath, 'next.md']);
    expect(utf8Decode(entries[0]!.bytes)).toBe('one');
  });

  it('reads global headers and does not apply them to entries', () => {
    const { entries, globals } = collect(
      buildTar([
        { name: 'pax_global_header', type: 'g', data: paxRecord('comment', 'abc123') },
        { name: 'a.md', data: 'A' },
      ]),
    );
    expect(globals).toEqual([{ comment: 'abc123' }]);
    expect(entries.map((e) => e.path)).toEqual(['a.md']);
  });

  it.each([0, 1, 511, 512, 513, 1024, 1500])(
    'handles file size %i around block padding',
    (size) => {
      const data = new Uint8Array(size).map((_, i) => i % 251);
      const { entries } = collect(
        buildTar([
          { name: 'first.bin', data },
          { name: 'second.md', data: 'after' },
        ]),
      );
      expect(entries).toHaveLength(2);
      expect(Array.from(entries[0]!.bytes)).toEqual(Array.from(data));
      expect(utf8Decode(entries[1]!.bytes)).toBe('after');
    },
  );

  it('skips directories and unknown entry types but keeps data aligned', () => {
    const { entries } = collect(
      buildTar([
        { name: 'dir/', type: '5' },
        { name: 'link', type: '2' },
        { name: 'blob.bin', type: '3', data: 'x'.repeat(600) },
        { name: 'real.md', data: 'ok' },
      ]),
    );
    expect(entries.map((e) => e.path)).toEqual(['real.md']);
  });

  it('treats a NUL type flag as a file', () => {
    const tar = buildTar([{ name: 'nul.md', data: 'z' }]);
    tar[156] = 0;
    expect(collect(tar).entries.map((e) => e.path)).toEqual(['nul.md']);
  });

  it('stops at the two zero blocks and ignores trailing bytes', () => {
    const junk = new Uint8Array(2048).fill(7);
    const trailing = new Uint8Array(1024 + junk.length);
    trailing.set(junk, 1024);
    const { entries } = collect(buildTar([{ name: 'a.md', data: 'A' }], trailing));
    expect(entries.map((e) => e.path)).toEqual(['a.md']);
  });

  it('handles an archive with no end blocks', () => {
    const tar = buildTar([{ name: 'a.md', data: 'A' }], new Uint8Array(0));
    expect(collect(tar).entries).toHaveLength(1);
  });

  it('throws when the data is truncated', () => {
    const tar = buildTar([{ name: 'a.md', data: 'x'.repeat(2000) }]);
    expect(() => collect(tar.slice(0, 1200))).toThrow(/truncated/i);
  });

  it('returns views of the source, not copies', () => {
    const tar = buildTar([{ name: 'a.md', data: 'hello' }]);
    const { entries } = collect(tar);
    expect(entries[0]!.bytes.buffer).toBe(tar.buffer);
  });
});

describe('utf8', () => {
  const s = 'plain é ✓ 🔴 → ';
  it('round-trips multi-byte text', () => {
    expect(utf8Decode(utf8Encode(s))).toBe(s);
  });

  it('the fallback decoder agrees and survives invalid bytes', () => {
    expect(utf8DecodeFallback(utf8Encode(s))).toBe(s);
    expect(utf8DecodeFallback(new Uint8Array([0x61, 0xff, 0xc3, 0x62]))).toBe('a��b');
    expect(utf8DecodeFallback(new Uint8Array([0xe2, 0x9c]))).toBe('�');
  });
});
