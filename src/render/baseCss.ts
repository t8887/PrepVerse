import { fontSize, lineHeight, radius, space, touchTarget } from '../theme/tokens';
import { WEB_CODE_SIZE } from '../theme/webTheme';

/** Reader stylesheet. Colours come only from the CSS variables set per theme. */
export const BASE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:${fontSize.base}px;line-height:${lineHeight.body};-webkit-tap-highlight-color:transparent}
.note{max-width:68ch;margin:0 auto;padding:${space[4]}px ${space[4]}px ${space[16]}px;overflow-wrap:anywhere}
h1,h2,h3,h4,h5,h6{font-family:var(--font-display);color:var(--text);line-height:${lineHeight.tight};margin:${space[8]}px 0 ${space[3]}px;scroll-margin-top:${space[4]}px}
h1{font-size:${fontSize.display}px}
h2{font-size:${fontSize.title}px;border-top:1px solid var(--border);padding-top:${space[6]}px}
h3{font-size:${fontSize.cardTitle}px}
h4{font-size:${fontSize.lead}px}
h5,h6{font-size:${fontSize.base}px}
p,ul,ol,blockquote,table,details,.code-block,pre.mermaid{margin:0 0 ${space[4]}px}
ul,ol{padding-left:${space[6]}px}
li{margin:${space[1]}px 0}
a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
a[data-missing]{color:var(--muted);text-decoration:line-through}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
blockquote{padding:${space[1]}px ${space[4]}px;border-left:3px solid var(--border-strong);color:var(--text-soft);background:var(--surface)}
blockquote>:last-child{margin-bottom:0}
code{font-family:var(--font-mono);font-size:${WEB_CODE_SIZE}px}
:not(pre)>code{background:var(--surface-raised);border:1px solid var(--border);border-radius:${radius.sm}px;padding:1px ${space[1]}px}
.code-block{position:relative}
.code-block pre,pre.mermaid{margin:0;background:var(--surface);border:1px solid var(--border);border-radius:${radius.md}px;padding:${space[3]}px ${space[4]}px;overflow-x:auto}
pre.mermaid{font-family:var(--font-mono);font-size:${WEB_CODE_SIZE}px;white-space:pre}
pre.mermaid[data-processed]{background:transparent;border-color:var(--border)}
.code-block code{display:block;line-height:1.5;white-space:pre}
.copy{position:absolute;top:${space[1]}px;right:${space[1]}px;min-height:${touchTarget}px;min-width:${touchTarget}px;background:var(--surface-raised);color:var(--text-soft);border:1px solid var(--border);border-radius:${radius.sm}px;font-family:var(--font-mono);font-size:${fontSize.label}px;opacity:.85}
.copy[data-done]{color:var(--accent);border-color:var(--accent)}
.table-wrap{overflow-x:auto;margin:0 0 ${space[4]}px;border:1px solid var(--border);border-radius:${radius.md}px}
.table-wrap table{margin:0;border-collapse:collapse;min-width:100%}
th,td{padding:${space[2]}px ${space[3]}px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
th{background:var(--surface);font-family:var(--font-body);font-weight:600;white-space:nowrap}
tr:last-child td{border-bottom:0}
details{background:var(--surface);border:1px solid var(--border);border-radius:${radius.md}px;padding:0 ${space[4]}px}
details[open]{padding-bottom:${space[2]}px}
summary{min-height:${touchTarget}px;display:flex;align-items:center;cursor:pointer;font-weight:600;color:var(--accent)}
kbd{font-family:var(--font-mono);font-size:${fontSize.label}px;border:1px solid var(--border-strong);border-radius:${radius.sm}px;padding:0 ${space[1]}px;background:var(--surface-raised)}
mark,mark.hit{background:var(--accent-tint);color:var(--text);border-bottom:2px solid var(--accent);border-radius:2px}
mark.hit.current{background:var(--accent);color:var(--on-accent)}
mark.find{background:var(--accent-tint);color:var(--text);border-bottom:2px solid var(--accent);border-radius:2px}
mark.find.find-current{background:var(--accent);color:var(--on-accent)}
mark.highlight{background:var(--accent-tint);color:var(--text);border-bottom:2px dashed var(--accent);border-radius:2px}
.flash{animation:flash 1.2s ease-out}
@keyframes flash{from{background:var(--accent-tint)}to{background:transparent}}
.watch-card{display:flex;align-items:center;gap:${space[3]}px;min-height:${touchTarget}px;padding:${space[3]}px ${space[4]}px;margin:0 0 ${space[4]}px;background:var(--surface);border:1px solid var(--border);border-radius:${radius.md}px;color:var(--text);text-decoration:none}
.watch-play{color:var(--accent);font-size:${fontSize.lead}px}
.watch-title{font-weight:600}
.img-placeholder{display:inline-flex;align-items:center;min-height:${touchTarget}px;padding:0 ${space[3]}px;border:1px dashed var(--border-strong);border-radius:${radius.sm}px;color:var(--muted);font-size:${fontSize.sm}px}
hr{border:0;border-top:1px solid var(--border);margin:${space[8]}px 0}
section.sec{content-visibility: auto;contain-intrinsic-size: auto 900px}
.hljs{color:var(--text)}
.hljs-keyword,.hljs-selector-tag,.hljs-literal,.hljs-type{color:var(--hl-keyword)}
.hljs-string,.hljs-regexp,.hljs-attr,.hljs-attribute{color:var(--hl-string)}
.hljs-comment,.hljs-quote,.hljs-meta{color:var(--hl-comment);font-style:italic}
.hljs-number,.hljs-symbol,.hljs-bullet{color:var(--hl-number)}
.hljs-title,.hljs-section,.hljs-name{color:var(--hl-title);font-weight:600}
.hljs-built_in,.hljs-variable.language_,.hljs-tag{color:var(--hl-built-in)}
`;
