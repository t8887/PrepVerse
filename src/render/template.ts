import { readFrontmatter } from '../content/frontmatter';
import { themeCss, themeJson, WEB_FONT_FILES } from '../theme/webTheme';
import { BASE_CSS } from './baseCss';
import { renderMarkdown } from './markdownIt';
import { escapeHtml } from './sanitize';

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' file:",
  "style-src 'unsafe-inline' file:",
  'font-src file:',
  'img-src file: data:',
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function fontFaces(): string {
  return WEB_FONT_FILES.map(
    (name) =>
      `@font-face{font-family:'${name}';src:url('../web/fonts/${name}.ttf') format('truetype');font-display:swap}`,
  ).join('\n');
}

/** Options for `renderPage`. */
export interface PageOptions {
  title: string;
  hasMermaid: boolean;
}

/**
 * Wraps a rendered body in the reader page (SPEC §9.2): viewport, CSP, fonts and both
 * themes (switched by `data-scheme`), theme JSON for the bridge, and the local scripts.
 * Assets are referenced relative to `render/` (`../web/...`).
 */
export function renderPage(body: string, options: PageOptions): string {
  const themeData = JSON.stringify(themeJson()).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en" data-scheme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(options.title)}</title>
<style>
${fontFaces()}
${themeCss()}
${BASE_CSS}
</style>
</head>
<body>
<main class="note">
${body}</main>
<script id="theme-vars" type="application/json">${themeData}</script>
${options.hasMermaid ? '<script src="../web/mermaid.min.js"></script>\n' : ''}<script src="../web/bridge.js"></script>
</body>
</html>
`;
}

function titleFor(path: string, text: string, firstH1: string | undefined): string {
  const fm = readFrontmatter(text.replace(/\r\n?/g, '\n').split('\n'));
  const topic = fm.data?.topic;
  if (typeof topic === 'string' && topic.trim()) return topic.trim();
  if (firstH1) return firstH1;
  return path
    .slice(path.lastIndexOf('/') + 1)
    .replace(/\.md$/i, '')
    .replace(/-/g, ' ');
}

/**
 * Renders a markdown fragment (e.g. a card answer) to a self-contained HTML page that uses
 * system fonts so it works with WebView `source={{ html }}` without file:// access.
 */
export function renderFragment(md: string): string {
  const { html } = renderMarkdown(md, { path: '' });
  return `<!DOCTYPE html>
<html lang="en" data-scheme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${themeCss()}
${BASE_CSS}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:16px 20px}
</style>
</head>
<body><main class="note">${html}</main></body>
</html>`;
}

/** Renders a whole note to a standalone HTML page. */
export function renderNote(path: string, text: string, knownPaths?: ReadonlySet<string>): string {
  const r = renderMarkdown(text, { path, ...(knownPaths ? { knownPaths } : {}) });
  const h1 = r.headings.find((h) => h.level === 1)?.text;
  return renderPage(r.html, { title: titleFor(path, text, h1), hasMermaid: r.hasMermaid });
}
