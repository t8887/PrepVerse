import type { LineScan } from './lines';
import type { Link, LinkKind, ParseWarning } from './types';

/** A heading seen while walking the file, for link classification. */
export interface HeadingRef {
  line: number; // 0-based
  level: number;
  text: string;
}

const MD_LINK = /(!?)\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const WIKI = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
const SCHEME = /^([a-z][a-z0-9+.-]*:|\/\/)/i;

/** Resolves `target` against the folder of `fromPath`; null when it escapes the repo root. */
export function resolveRelative(fromPath: string, target: string): string | null {
  const parts = target.startsWith('/') ? [] : fromPath.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join('/');
}

function kindFor(h2: string | null): LinkKind {
  if (h2 === null) return 'body';
  if (/^prerequisites?$/i.test(h2)) return 'prereq';
  if (/^related\b/i.test(h2)) return 'related';
  return 'body';
}

function safeDecode(s: string): string {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

/** Collects `.md` links and wikilinks outside code, classified by the nearest H2. */
export function extractLinks(
  fromPath: string,
  lines: readonly string[],
  scan: LineScan,
  headings: readonly HeadingRef[],
  knownPaths?: ReadonlySet<string>,
): { links: Link[]; warnings: ParseWarning[] } {
  const links: Link[] = [];
  const warnings: ParseWarning[] = [];
  const seen = new Set<string>();
  let stems: Map<string, string> | null = null;
  const stemOf = (p: string): string =>
    p
      .slice(p.lastIndexOf('/') + 1)
      .replace(/\.md$/i, '')
      .toLowerCase();
  if (knownPaths) {
    stems = new Map();
    for (const p of [...knownPaths].sort()) {
      const s = stemOf(p);
      if (!stems.has(s)) stems.set(s, p);
    }
  }

  const add = (to: string, anchor: string | undefined, kind: LinkKind): void => {
    const key = `${to}|${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    links.push({ fromPath, toPath: to, ...(anchor ? { toAnchor: anchor } : {}), kind });
  };

  let h = 0;
  let h2: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    while (h < headings.length && headings[h]!.line <= i) {
      const hd = headings[h]!;
      if (hd.level === 1) h2 = null;
      else if (hd.level === 2) h2 = hd.text;
      h++;
    }
    if (scan.inFence[i]) continue;
    const text = lines[i]!.replace(/`[^`]*`/g, ' ');
    if (!text.includes('](') && !text.includes('[[')) continue;
    const kind = kindFor(h2);

    for (const m of text.matchAll(MD_LINK)) {
      if (m[1] === '!') continue;
      const url = m[2]!;
      if (url.startsWith('#') || SCHEME.test(url)) continue;
      const hash = url.indexOf('#');
      const rawPath = safeDecode(hash === -1 ? url : url.slice(0, hash));
      if (!/\.md$/i.test(rawPath)) continue;
      const anchor = hash === -1 ? undefined : url.slice(hash + 1) || undefined;
      const resolved = resolveRelative(fromPath, rawPath);
      if (resolved === null || (knownPaths && !knownPaths.has(resolved))) {
        if (knownPaths) warnings.push({ line: i + 1, code: 'unresolved-link', detail: rawPath });
        continue;
      }
      add(resolved, anchor, kind);
    }

    if (stems) {
      for (const m of text.matchAll(WIKI)) {
        const target = stems.get(m[1]!.trim().toLowerCase());
        if (target) add(target, undefined, 'wiki');
        else warnings.push({ line: i + 1, code: 'unresolved-link', detail: `[[${m[1]!.trim()}]]` });
      }
    }
  }
  return { links, warnings };
}
