import { fontFamily, oliveDark, paper, comicBook, type Roles } from './tokens';

/** Font files shipped to the reader (copied to `web/fonts/` on first launch). */
export const WEB_FONT_FILES: readonly string[] = [
  fontFamily.display,
  fontFamily.displayRegular,
  fontFamily.body,
  fontFamily.bodyMedium,
  fontFamily.bodySemibold,
  fontFamily.mono,
  fontFamily.monoMedium,
];

/** Code size in the reader, in px (SPEC §9.2: Geist Mono 13.5). */
export const WEB_CODE_SIZE = 13.5;

/** CSS custom properties for one theme, derived from the role map. */
export function cssVariables(r: Roles): Record<string, string> {
  return {
    '--bg': r.bg,
    '--surface': r.surface,
    '--surface-raised': r.surfaceRaised,
    '--text': r.text,
    '--text-soft': r.textSoft,
    '--muted': r.textMuted,
    '--border': r.border,
    '--border-strong': r.borderStrong,
    '--accent': r.accent,
    '--on-accent': r.onAccent,
    '--accent-hover': r.accentHover,
    '--accent-tint': r.accentTint,
    '--focus': r.focus,
    '--shadow': r.shadow,
    '--font-body': `'${fontFamily.body}', system-ui, sans-serif`,
    '--font-display': `'${fontFamily.display}', Georgia, serif`,
    '--font-mono': `'${fontFamily.mono}', ui-monospace, monospace`,
    '--hl-keyword': r.accent,
    '--hl-string': r.textSoft,
    '--hl-comment': r.textMuted,
    '--hl-number': r.accentHover,
    '--hl-title': r.text,
    '--hl-built-in': r.accent,
  };
}

/** Mermaid `themeVariables` for one theme (theme `base`). */
export function mermaidThemeVariables(r: Roles): Record<string, string> {
  return {
    background: r.bg,
    primaryColor: r.surfaceRaised,
    primaryTextColor: r.text,
    primaryBorderColor: r.borderStrong,
    secondaryColor: r.surface,
    tertiaryColor: r.bg,
    lineColor: r.textMuted,
    textColor: r.text,
    mainBkg: r.surfaceRaised,
    nodeBorder: r.borderStrong,
    clusterBkg: r.surface,
    clusterBorder: r.border,
    fontFamily: fontFamily.body,
  };
}

function block(scheme: 'dark' | 'light' | 'comic', r: Roles): string {
  const extra: Record<string, string> = {};
  if (scheme === 'comic') {
    // Bangers for headings and bold ink style
    extra['--font-display'] = `'${fontFamily.comicDisplay}', Impact, sans-serif`;
    extra['--border-width'] = '2px';
  }
  const body = Object.entries({ ...cssVariables(r), ...extra })
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return `:root[data-scheme="${scheme}"]{${body}}`;
}

/** The three theme blocks; the reader switches by setting `data-scheme` on `<html>`. */
export function themeCss(): string {
  return `${block('dark', oliveDark)}\n${block('light', paper)}\n${block('comic', comicBook)}`;
}

/** Theme data for the bridge (CSS variables) and Mermaid, per scheme. */
export function themeJson(): Record<
  'dark' | 'light' | 'comic',
  { css: Record<string, string>; mermaid: Record<string, string> }
> {
  return {
    dark: { css: cssVariables(oliveDark), mermaid: mermaidThemeVariables(oliveDark) },
    light: { css: cssVariables(paper), mermaid: mermaidThemeVariables(paper) },
    comic: { css: cssVariables(comicBook), mermaid: mermaidThemeVariables(comicBook) },
  };
}
