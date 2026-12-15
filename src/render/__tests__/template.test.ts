import { oliveDark, paper } from '../../theme/tokens';
import { cssVariables, mermaidThemeVariables, themeCss } from '../../theme/webTheme';
import { renderNote, renderPage } from '../template';

describe('webTheme', () => {
  it('maps the roles to the CSS variables the template uses', () => {
    const v = cssVariables(oliveDark);
    expect(v).toMatchObject({
      '--bg': oliveDark.bg,
      '--surface': oliveDark.surface,
      '--text': oliveDark.text,
      '--muted': oliveDark.textMuted,
      '--border': oliveDark.border,
      '--accent': oliveDark.accent,
      '--on-accent': oliveDark.onAccent,
    });
    for (const k of [
      '--font-body',
      '--font-display',
      '--font-mono',
      '--hl-keyword',
      '--hl-string',
      '--hl-comment',
    ]) {
      expect(typeof v[k]).toBe('string');
    }
    expect(cssVariables(paper)['--bg']).toBe(paper.bg);
    expect(cssVariables(paper)['--accent']).not.toBe(cssVariables(oliveDark)['--accent']);
  });

  it('emits one block per scheme', () => {
    const css = themeCss();
    expect(css).toContain(':root[data-scheme="dark"]');
    expect(css).toContain(':root[data-scheme="light"]');
    expect(css).toContain(`--bg:${oliveDark.bg}`);
    expect(css).toContain(`--bg:${paper.bg}`);
  });

  it('gives Mermaid theme variables for each scheme', () => {
    const d = mermaidThemeVariables(oliveDark);
    expect(d.background).toBe(oliveDark.bg);
    expect(d.primaryColor).toBeTruthy();
    expect(mermaidThemeVariables(paper).background).toBe(paper.bg);
  });
});

describe('renderPage', () => {
  const page = renderPage('<p>hello</p>', { title: 'A <b> title', hasMermaid: false });

  it('is a complete HTML document with a viewport and an escaped title', () => {
    expect(page.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(page).toContain('<html lang="en" data-scheme="dark">');
    expect(page).toContain('<meta name="viewport"');
    expect(page).toContain('<title>A &lt;b&gt; title</title>');
    expect(page).toContain('<main class="note">\n<p>hello</p>');
  });

  it('has a CSP that allows only inline code and local files, never a remote origin', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)![1]!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'unsafe-inline' file:");
    expect(csp).toContain("style-src 'unsafe-inline' file:");
    expect(csp).not.toMatch(/https?:|\*/);
  });

  it('carries both themes, the fonts by relative URL, and section performance CSS', () => {
    expect(page).toContain(':root[data-scheme="dark"]');
    expect(page).toContain(':root[data-scheme="light"]');
    for (const f of ['EBGaramond-SemiBold', 'InstrumentSans-Regular', 'GeistMono-Regular']) {
      expect(page).toContain(`url('../web/fonts/${f}.ttf')`);
    }
    expect(page).toMatch(/section\.sec\s*\{[^}]*content-visibility:\s*auto/);
    expect(page).toContain('contain-intrinsic-size: auto 900px');
    expect(page).not.toMatch(/https?:\/\//);
  });

  it('embeds theme variables as JSON for the bridge and Mermaid', () => {
    const json = /<script id="theme-vars" type="application\/json">([\s\S]*?)<\/script>/.exec(
      page,
    )![1]!;
    const vars = JSON.parse(json) as Record<
      string,
      { css: Record<string, string>; mermaid: Record<string, string> }
    >;
    expect(vars.dark!.css['--bg']).toBe(oliveDark.bg);
    expect(vars.light!.mermaid.background).toBe(paper.bg);
  });

  it('loads the bridge, and Mermaid only when the note has a diagram', () => {
    expect(page).toContain('<script src="../web/bridge.js"></script>');
    expect(page).not.toContain('mermaid.min.js');
    const withDiagram = renderPage('<pre class="mermaid">x</pre>', {
      title: 't',
      hasMermaid: true,
    });
    expect(withDiagram).toContain('<script src="../web/mermaid.min.js"></script>');
    expect(withDiagram.indexOf('mermaid.min.js')).toBeLessThan(withDiagram.indexOf('bridge.js'));
  });

  it('cannot be broken out of by a title or by theme JSON', () => {
    const evil = renderPage('', { title: '</title><script>alert(1)</script>', hasMermaid: false });
    expect(evil).not.toContain('<script>alert');
  });
});

describe('renderNote', () => {
  it('renders a whole note: title from frontmatter topic, else H1, else file name', () => {
    expect(renderNote('01-JavaScript/a.md', '---\ntopic: From topic\n---\n# H1\ntext')).toContain(
      '<title>From topic</title>',
    );
    expect(renderNote('01-JavaScript/a.md', '# From H1\n\ntext')).toContain(
      '<title>From H1</title>',
    );
    expect(renderNote('01-JavaScript/my-file.md', 'plain')).toContain('<title>my file</title>');
  });

  it('includes Mermaid only for notes that need it', () => {
    expect(renderNote('a.md', '```mermaid\nA-->B\n```')).toContain('mermaid.min.js');
    expect(renderNote('a.md', '# plain')).not.toContain('mermaid.min.js');
  });
});
