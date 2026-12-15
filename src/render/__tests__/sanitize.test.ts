import { escapeHtml, sanitizeHtml } from '../sanitize';

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('sanitizeHtml: allowed tags', () => {
  it.each([
    'details',
    'summary',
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
  ])('keeps <%s>', (tag) => {
    expect(sanitizeHtml(`<${tag}>x</${tag}>`)).toBe(`<${tag}>x</${tag}>`);
  });

  it('keeps <br> and normalises <br/>', () => {
    expect(sanitizeHtml('a<br>b')).toBe('a<br>b');
    expect(sanitizeHtml('a<br/>b')).toBe('a<br>b');
    expect(sanitizeHtml('a<br />b')).toBe('a<br>b');
  });

  it('is case-insensitive about tag names', () => {
    expect(sanitizeHtml('<DETAILS><SUMMARY>Answer</SUMMARY></DETAILS>')).toBe(
      '<details><summary>Answer</summary></details>',
    );
  });

  it('keeps the text between tags, including unbalanced open and close tags', () => {
    expect(sanitizeHtml('<details><summary>Answer</summary>')).toBe(
      '<details><summary>Answer</summary>',
    );
    expect(sanitizeHtml('</details>')).toBe('</details>');
  });
});

describe('sanitizeHtml: attributes', () => {
  it('drops every on* handler', () => {
    expect(sanitizeHtml('<b onclick="alert(1)">x</b>')).toBe('<b>x</b>');
    expect(sanitizeHtml('<div onmouseover=alert(1) ONCLICK=x>x</div>')).toBe('<div>x</div>');
    expect(sanitizeHtml("<span onload='x'>y</span>")).toBe('<span>y</span>');
  });

  it('drops style, class, id, href, src and unknown attributes', () => {
    expect(
      sanitizeHtml(
        '<span style="position:fixed" class="sec" id="x" href="javascript:1" data-x="1">t</span>',
      ),
    ).toBe('<span>t</span>');
  });

  it('keeps a small set of harmless attributes, re-quoted and escaped', () => {
    expect(sanitizeHtml('<details open>')).toBe('<details open>');
    expect(sanitizeHtml('<td colspan=2 rowspan="3" align="center">x</td>')).toBe(
      '<td colspan="2" rowspan="3" align="center">x</td>',
    );
    expect(sanitizeHtml('<span title=\'a "quoted" <b>\'>x</span>')).toBe(
      '<span title="a &quot;quoted&quot; &lt;b&gt;">x</span>',
    );
  });

  it('handles slash-separated attributes without letting a handler through', () => {
    expect(sanitizeHtml('<div/onclick=alert(1)>x</div>')).toBe('<div>x</div>');
    expect(sanitizeHtml('<b\nonclick\n=\nalert(1)>x</b>')).toBe('<b>x</b>');
  });
});

describe('sanitizeHtml: blocked content', () => {
  it('escapes script, style, iframe, object, embed, link, meta, form and svg tags', () => {
    for (const tag of [
      'script',
      'style',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
      'form',
      'svg',
      'math',
      'base',
    ]) {
      const out = sanitizeHtml(`<${tag} src="x">`);
      expect(out).not.toContain(`<${tag}`);
      expect(out).toContain(`&lt;${tag}`);
    }
  });

  it('escapes img and a, so no remote fetch or javascript: URL can appear', () => {
    expect(sanitizeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
    const a = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(a).not.toContain('<a');
    expect(a).toContain('&lt;a href=');
  });

  it('turns a script block into inert text', () => {
    const out = sanitizeHtml('<script>alert(1)</script>');
    expect(out).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('does not let nested or malformed tags reassemble into a script', () => {
    const out = sanitizeHtml('<scr<script>ipt>alert(1)</scr</script>ipt>');
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/<\/script/i);
  });

  it('drops HTML comments, CDATA and doctype entirely', () => {
    expect(sanitizeHtml('a<!-- hidden -->b')).toBe('ab');
    expect(sanitizeHtml('<!DOCTYPE html>x')).toBe('x');
    expect(sanitizeHtml('<![CDATA[x]]>y')).toBe('y');
  });

  it('escapes a lone < and unterminated tags', () => {
    expect(sanitizeHtml('1 < 2 and <b')).toBe('1 &lt; 2 and &lt;b');
  });

  it('leaves plain text and entities alone', () => {
    expect(sanitizeHtml('Fish &amp; chips, 5 > 3')).toBe('Fish &amp; chips, 5 &gt; 3');
  });

  it('never outputs an attribute named on* whatever the input', () => {
    const inputs = [
      '<b onclick=1>',
      '<b  ONmouseover = "x">',
      '<details open ontoggle=alert(1)>',
      '<summary\tonclick\t=\t1>',
      '<td/colspan=2/onclick=1>',
    ];
    for (const i of inputs) expect(sanitizeHtml(i)).not.toMatch(/\son[a-z]+\s*=/i);
  });
});
