const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes text for use in HTML content or a double-quoted attribute. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** Tags a note may use in raw HTML (SPEC §9.1). Everything else is shown as text. */
const ALLOWED_TAGS = new Set([
  'details',
  'summary',
  'br',
  'kbd',
  'sub',
  'sup',
  'b',
  'i',
  'em',
  'strong',
  'code',
  'mark',
  'span',
  'div',
  'p',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

/** Attributes that survive on allowed tags; no URL, style, class or id attributes. */
const ALLOWED_ATTRS = new Set(['open', 'colspan', 'rowspan', 'align', 'title']);

// One tag: name, then attributes that may contain quoted `>` characters.
const TAG = /<(\/?)([A-Za-z][A-Za-z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function cleanAttrs(raw: string): string {
  let out = '';
  for (const m of raw.matchAll(ATTR)) {
    const name = m[1]!.toLowerCase();
    if (!ALLOWED_ATTRS.has(name)) continue;
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (name === 'open') out += ' open';
    else if ((name === 'colspan' || name === 'rowspan') && /^\d{1,3}$/.test(value)) {
      out += ` ${name}="${value}"`;
    } else if (name === 'align' && /^(left|right|center)$/i.test(value)) {
      out += ` align="${value.toLowerCase()}"`;
    } else if (name === 'title') out += ` title="${escapeHtml(value)}"`;
  }
  return out;
}

function skipTo(html: string, from: number, end: string): number {
  const i = html.indexOf(end, from);
  return i === -1 ? html.length : i + end.length;
}

/**
 * Makes raw HTML from a note safe for the reader: only allow-listed tags survive, with
 * a small allow-list of attributes (so no `on*`, `style` or URL attributes); every other tag,
 * stray `<` and `>` is escaped to text; comments, CDATA and doctype are dropped.
 */
export function sanitizeHtml(html: string): string {
  let out = '';
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      out += html.slice(i).replace(/>/g, '&gt;');
      break;
    }
    out += html.slice(i, lt).replace(/>/g, '&gt;');
    if (html.startsWith('<!--', lt)) {
      i = skipTo(html, lt + 4, '-->');
      continue;
    }
    if (html.startsWith('<![CDATA[', lt)) {
      i = skipTo(html, lt + 9, ']]>');
      continue;
    }
    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      i = skipTo(html, lt + 2, '>');
      continue;
    }
    TAG.lastIndex = lt;
    const m = TAG.exec(html);
    if (!m) {
      out += '&lt;';
      i = lt + 1;
      continue;
    }
    const closing = m[1] === '/';
    const name = m[2]!.toLowerCase();
    if (!ALLOWED_TAGS.has(name) || (closing && name === 'br')) {
      out += escapeHtml(m[0]);
    } else if (closing) {
      out += `</${name}>`;
    } else {
      out += `<${name}${cleanAttrs(m[3]!)}>`;
    }
    i = lt + m[0].length;
  }
  return out;
}
