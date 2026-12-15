import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import MarkdownIt from 'markdown-it';
import { readFrontmatter } from '../content/frontmatter';
import { resolveRelative } from '../content/links';
import { createSlugger, headingPlainText } from '../content/slug';
import { escapeHtml, sanitizeHtml } from './sanitize';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('json', json);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('python', python);
hljs.registerLanguage('java', java);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('plaintext', plaintext);
hljs.registerAliases(['shell', 'shellscript', 'sh', 'zsh'], { languageName: 'bash' });
hljs.registerAliases(['jsx', 'js'], { languageName: 'javascript' });
hljs.registerAliases(['ts', 'tsx'], { languageName: 'typescript' });
hljs.registerAliases(['yml'], { languageName: 'yaml' });

/** What `renderMarkdown` needs to know about the note. */
export interface RenderOptions {
  /** Repo path of the note, e.g. `03-NodeJS/01-event-loop.md` (resolves relative links). */
  path: string;
  /** Every synced note; links to anything else are marked missing. Omit to accept all. */
  knownPaths?: ReadonlySet<string>;
}

/** A heading in the rendered note (for the Contents sheet). */
export interface RenderedHeading {
  level: number;
  text: string;
  anchor: string;
}

/** The note body as HTML plus facts the page template needs. */
export interface RenderResult {
  html: string;
  headings: RenderedHeading[];
  hasMermaid: boolean;
}

interface Env {
  path: string;
  known: ReadonlySet<string> | undefined;
  stems: Map<string, string> | null;
  slugger: { slug(text: string): string };
  headings: RenderedHeading[];
  hasMermaid: boolean;
}

const md = new MarkdownIt({ html: true, linkify: true, typographer: false });
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

const LINE_TOKENS = new Set([
  'paragraph_open',
  'heading_open',
  'list_item_open',
  'blockquote_open',
  'table_open',
]);

function attr(token: { attrGet(name: string): string | number | null }, name: string): string {
  return String(token.attrGet(name) ?? '');
}

function envOf(env: unknown): Env {
  return env as Env;
}

function line(token: { map: [number, number] | null }): string | null {
  return token.map ? String(token.map[0] + 1) : null;
}

// --- core rules ---------------------------------------------------------------------------

md.core.ruler.push('pv_headings', (state) => {
  const env = envOf(state.env);
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length - 1; i++) {
    const t = tokens[i]!;
    if (t.type !== 'heading_open') continue;
    const text = headingPlainText(tokens[i + 1]!.content);
    const anchor = env.slugger.slug(text);
    t.attrSet('id', anchor);
    env.headings.push({ level: Number(t.tag.slice(1)), text, anchor });
  }
});

md.core.ruler.push('pv_data_line', (state) => {
  for (const t of state.tokens) {
    if (LINE_TOKENS.has(t.type) || t.type === 'fence') {
      const n = line(t);
      if (n) t.attrSet('data-line', n);
    }
  }
});

md.core.ruler.push('pv_sections', (state) => {
  const out: typeof state.tokens = [];
  let open = false;
  const close = (): void => {
    const t = new state.Token('section_close', 'section', -1);
    t.block = true;
    out.push(t);
    open = false;
  };
  for (const t of state.tokens) {
    if (t.type === 'heading_open' && t.level === 0 && (t.tag === 'h1' || t.tag === 'h2')) {
      if (open) close();
      if (t.tag === 'h2') {
        const s = new state.Token('section_open', 'section', 1);
        s.block = true;
        s.attrSet('class', 'sec');
        s.attrSet('data-anchor', t.attrGet('id') ?? '');
        out.push(s);
        open = true;
      }
    }
    out.push(t);
  }
  if (open) close();
  state.tokens = out;
});

md.core.ruler.push('pv_watch_cards', (state) => {
  for (const block of state.tokens) {
    if (block.type !== 'inline' || !block.children) continue;
    const kids = block.children;
    for (let i = 0; i + 2 < kids.length; i++) {
      const a = kids[i]!;
      const img = kids[i + 1]!;
      const z = kids[i + 2]!;
      const href = a.type === 'link_open' ? attr(a, 'href') : '';
      if (
        img.type === 'image' &&
        z.type === 'link_close' &&
        /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(href)
      ) {
        const card = new state.Token('watch_card', '', 0);
        card.attrSet('href', href);
        card.content = img.content.replace(/^\s*watch:\s*/i, '').trim() || 'Watch on YouTube';
        kids.splice(i, 3, card);
      }
    }
  }
});

// --- wikilinks ------------------------------------------------------------------------------

md.inline.ruler.before('link', 'pv_wikilink', (state, silent) => {
  const src = state.src;
  const start = state.pos;
  if (src.charCodeAt(start) !== 0x5b || src.charCodeAt(start + 1) !== 0x5b) return false;
  const end = src.indexOf(']]', start + 2);
  if (end === -1) return false;
  const inner = src.slice(start + 2, end);
  if (inner.length === 0 || inner.includes('\n') || inner.includes('[')) return false;
  if (!silent) {
    const [targetPart = '', alias] = inner.split('|');
    const target = targetPart.split('#')[0]!.trim();
    const t = state.push('wikilink', '', 0);
    t.content = (alias ?? targetPart).trim() || target;
    t.meta = { target };
  }
  state.pos = end + 2;
  return true;
});

// --- renderer rules -------------------------------------------------------------------------

function stemIndex(env: Env): Map<string, string> | null {
  if (!env.known) return null;
  if (!env.stems) {
    env.stems = new Map();
    for (const p of [...env.known].sort()) {
      const stem = p
        .slice(p.lastIndexOf('/') + 1)
        .replace(/\.md$/i, '')
        .toLowerCase();
      if (!env.stems.has(stem)) env.stems.set(stem, p);
    }
  }
  return env.stems;
}

md.renderer.rules.wikilink = (tokens, idx, _options, env) => {
  const t = tokens[idx]!;
  const target = stemIndex(envOf(env))?.get((t.meta as { target: string }).target.toLowerCase());
  const text = escapeHtml(t.content);
  return target
    ? `<a href="#" data-note="${escapeHtml(target)}" class="wikilink">${text}</a>`
    : text;
};

md.renderer.rules.watch_card = (tokens, idx) => {
  const t = tokens[idx]!;
  return (
    `<a class="watch-card" href="${escapeHtml(attr(t, 'href'))}" data-external>` +
    `<span class="watch-play" aria-hidden="true">▶</span>` +
    `<span class="watch-title">${escapeHtml(t.content)}</span></a>`
  );
};

md.renderer.rules.link_open = (tokens, idx, _options, env) => {
  const href = attr(tokens[idx]!, 'href');
  const e = envOf(env);
  if (href.startsWith('#')) return `<a href="${escapeHtml(href)}">`;
  if (/^(https?:|mailto:)/i.test(href)) return `<a href="${escapeHtml(href)}" data-external>`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//'))
    return '<a href="#" data-missing="1">';
  const hash = href.indexOf('#');
  const rawPath = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? '' : href.slice(hash + 1);
  let decoded = rawPath;
  try {
    decoded = decodeURI(rawPath);
  } catch {
    /* keep the raw path */
  }
  if (/\.md$/i.test(decoded)) {
    const resolved = resolveRelative(e.path, decoded);
    if (resolved !== null && (!e.known || e.known.has(resolved))) {
      const anchor = fragment ? ` data-anchor="${escapeHtml(fragment)}"` : '';
      return `<a href="#" data-note="${escapeHtml(resolved)}"${anchor}>`;
    }
  }
  return '<a href="#" data-missing="1">';
};

md.renderer.rules.image = (tokens, idx, options, env) => {
  const t = tokens[idx]!;
  const alt = String(md.renderer.renderInlineAsText(t.children ?? [], options, env));
  const src = attr(t, 'src');
  const dataSrc = /^https?:\/\//i.test(src) ? ` data-src="${escapeHtml(src)}"` : '';
  return `<span class="img-placeholder" role="img" aria-label="${escapeHtml(alt)}"${dataSrc}>Image · tap to load</span>`;
};

md.renderer.rules.table_open = (tokens, idx, options, _env, self) =>
  `<div class="table-wrap">${self.renderToken(tokens, idx, options)}`;
md.renderer.rules.table_close = (tokens, idx, options, _env, self) =>
  `${self.renderToken(tokens, idx, options).trimEnd()}</div>\n`;

md.renderer.rules.fence = (tokens, idx) => {
  const t = tokens[idx]!;
  const lang = t.info.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const n = attr(t, 'data-line');
  const lineAttr = n ? ` data-line="${n}"` : '';
  if (lang === 'mermaid') {
    return `<pre class="mermaid"${lineAttr}>${escapeHtml(t.content)}</pre>\n`;
  }
  const known = lang !== '' && hljs.getLanguage(lang);
  const resolved = known ? (hljs.getLanguage(lang)!.name?.toLowerCase() ?? lang) : '';
  const code = known
    ? hljs.highlight(t.content, { language: lang, ignoreIllegals: true }).value
    : escapeHtml(t.content);
  const cls = known ? `hljs language-${resolved}` : 'hljs language-text';
  return (
    `<div class="code-block"${lineAttr}>` +
    `<button class="copy" type="button" aria-label="Copy code">Copy</button>` +
    `<pre><code class="${cls}">${code}</code></pre></div>\n`
  );
};

md.renderer.rules.html_block = (tokens, idx) => {
  const t = tokens[idx]!;
  const clean = sanitizeHtml(t.content);
  const n = line(t);
  return n ? clean.replace(/^(\s*<[a-z][a-z0-9-]*)/, `$1 data-line="${n}"`) : clean;
};

md.renderer.rules.html_inline = (tokens, idx) => sanitizeHtml(tokens[idx]!.content);

// --- entry point ----------------------------------------------------------------------------

/**
 * Renders a note's markdown to the HTML body the reader shows (SPEC §9.1): `data-line` on
 * blocks, GitHub-compatible heading ids, H2 sections, wrapped tables, highlighted code,
 * rewritten links and sanitised raw HTML. Pure: no I/O.
 */
export function renderMarkdown(text: string, options: RenderOptions): RenderResult {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const fm = readFrontmatter(lines);
  const source =
    fm.lineCount > 0
      ? [...lines.slice(0, fm.lineCount).map(() => ''), ...lines.slice(fm.lineCount)]
      : lines;
  const env: Env = {
    path: options.path,
    known: options.knownPaths,
    stems: null,
    slugger: createSlugger(),
    headings: [],
    hasMermaid: false,
  };
  const html = md.render(source.join('\n'), env as unknown as Record<string | symbol, unknown>);
  env.hasMermaid = html.includes('<pre class="mermaid"');
  return { html, headings: env.headings, hasMermaid: env.hasMermaid };
}
