import { CONTENT } from '../config/content';
import { countWords } from '../utils/text';
import { extractParts } from './answerParts';
import { buildChunks, type BlockRange } from './chunker';
import { readFrontmatter } from './frontmatter';
import { cardId } from './ids';
import { extractLinks, type HeadingRef } from './links';
import { scanFences } from './lines';
import { detectQuestion, type QuestionMatch } from './questions';
import { createSlugger, headingPlainText } from './slug';
import type { Card, ParseConfig, ParsedFile, ParseWarning, Section } from './types';

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;

interface Heading {
  line: number; // 0-based
  level: number;
  text: string;
  anchor: string;
}

function fileTitleFromPath(path: string): string {
  const base = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');
  return base.replace(/-/g, ' ');
}

function describePath(path: string, cfg: ParseConfig) {
  const first = path.includes('/') ? path.slice(0, path.indexOf('/')) : '';
  const numbered = /^(\d{2})-(.+)$/.exec(first);
  const folder = numbered || first === '_meta' ? first : '(root)';
  const folderNo = numbered ? parseInt(numbered[1]!, 10) : null;
  const isMeta = cfg.meta.some((re) => re.test(path));
  let domain: string;
  if (cfg.domainLabels[folder]) domain = cfg.domainLabels[folder]!;
  else if (numbered) domain = numbered[2]!.replace(/-/g, ' ');
  else domain = 'Meta';
  return { folder, folderNo, domain, isMeta, isPrivate: cfg.privateFolders.includes(folder) };
}

/**
 * Parses one markdown file into sections, chunks, question cards and links (pure).
 * Line numbers are 1-based and count frontmatter lines.
 */
export function parseFile(
  path: string,
  text: string,
  config: Partial<ParseConfig> = {},
): ParsedFile {
  const cfg: ParseConfig = {
    privateFolders: config.privateFolders ?? CONTENT.privateFolders,
    meta: config.meta ?? CONTENT.meta,
    domainLabels: config.domainLabels ?? CONTENT.domainLabels,
    ...(config.knownPaths ? { knownPaths: config.knownPaths } : {}),
  };
  const normalized = text.replace(/\r\n?/g, '\n');
  const all = normalized.split('\n');
  const warnings: ParseWarning[] = [];

  const fm = readFrontmatter(all);
  if (fm.warning) warnings.push(fm.warning);
  const lines = fm.lineCount > 0 ? all.map((l, i) => (i < fm.lineCount ? '' : l)) : all;
  const n = lines.length;
  const scan = scanFences(lines);

  for (const f of scan.fences) {
    if (!f.closed)
      warnings.push({ line: f.start + 1, code: 'unclosed-fence', detail: f.lang || 'fence' });
  }

  // Details balance (outside fences).
  const openDetails: number[] = [];
  for (let i = 0; i < n; i++) {
    if (scan.inFence[i]) continue;
    const l = lines[i]!;
    if (!l.includes('<')) continue;
    for (let k = (l.match(/<details\b/gi) ?? []).length; k > 0; k--) openDetails.push(i);
    for (let k = (l.match(/<\/details>/gi) ?? []).length; k > 0; k--) openDetails.pop();
  }
  for (const line of openDetails) {
    warnings.push({ line: line + 1, code: 'unclosed-details', detail: '<details>' });
  }

  // Headings H1-H6 -> slugger in document order; H1-H4 become sections.
  const slugger = createSlugger();
  const headings: Heading[] = [];
  for (let i = 0; i < n; i++) {
    if (scan.inFence[i]) continue;
    const m = HEADING.exec(lines[i]!);
    if (!m) continue;
    const text = headingPlainText(m[2] ?? '');
    headings.push({ line: i, level: m[1]!.length, text, anchor: slugger.slug(text) });
  }
  const sections: Section[] = [];
  const stack: { level: number; text: string }[] = [];
  const small = headings.filter((h) => h.level <= 4);
  small.forEach((h, idx) => {
    while (stack.length && stack[stack.length - 1]!.level >= h.level) stack.pop();
    stack.push({ level: h.level, text: h.text });
    let endLine = n;
    for (let k = idx + 1; k < small.length; k++) {
      if (small[k]!.level <= h.level) {
        endLine = small[k]!.line; // 1-based line before the next heading
        break;
      }
    }
    sections.push({
      level: h.level as Section['level'],
      heading: h.text,
      headingPath: stack.map((s) => s.text).join(' › '),
      anchor: h.anchor,
      startLine: h.line + 1,
      endLine,
    });
  });

  // Questions.
  interface Q {
    line: number;
    match: QuestionMatch;
  }
  const headingAt = new Map<number, Heading>();
  for (const h of headings) headingAt.set(h.line, h);
  const questions: Q[] = [];
  for (let i = 0; i < n; i++) {
    if (scan.inFence[i]) continue;
    const l = lines[i]!;
    if (l.length < 4) continue;
    const c0 = l.trimStart()[0];
    if (c0 !== '#' && c0 !== '*') continue;
    const match = detectQuestion(l);
    if (match) questions.push({ line: i, match });
  }

  const cards: Card[] = [];
  const blocks: BlockRange[] = [];
  const idCount = new Map<string, number>();
  let hp = 0; // pointer into `small` for the nearest preceding section
  let nh = 0; // pointer into `headings` for the next heading after the question line
  questions.forEach((q, qi) => {
    const limit = q.match.level === 0 ? 4 : q.match.level;
    while (nh < headings.length && headings[nh]!.line <= q.line) nh++;
    let end = qi + 1 < questions.length ? questions[qi + 1]!.line : n;
    for (let k = nh; k < headings.length && headings[k]!.line < end; k++) {
      if (headings[k]!.level <= limit) {
        end = headings[k]!.line;
        break;
      }
    }
    let last = end - 1;
    while (last > q.line && lines[last]!.trim() === '') last--;
    const parts = extractParts(lines, scan, q.line + 1, end);

    const own = headingAt.get(q.line);
    while (hp + 1 < small.length && small[hp + 1]!.line <= q.line) hp++;
    const nearest = small.length && small[hp]!.line <= q.line ? small[hp]!.anchor : '';
    const anchor = own && q.match.level > 0 ? own.anchor : nearest;

    const key = `${path}\n${q.match.question}`;
    const occ = idCount.get(key) ?? 0;
    idCount.set(key, occ + 1);

    const card: Card = {
      id: cardId(path, q.match.question, occ),
      path,
      anchor,
      startLine: q.line + 1,
      pattern: q.match.pattern,
      ...(q.match.series ? { series: q.match.series } : {}),
      question: q.match.question,
      answerMd: parts.answerMd,
      ...(parts.answerLabel ? { answerLabel: parts.answerLabel } : {}),
      ...(parts.shortAnswerMd ? { shortAnswerMd: parts.shortAnswerMd } : {}),
      ...(q.match.difficulty ? { difficulty: q.match.difficulty } : {}),
      ...(parts.whereAsked ? { whereAsked: parts.whereAsked } : {}),
      ...(parts.whyAsked ? { whyAsked: parts.whyAsked } : {}),
      ...(parts.tip ? { tip: parts.tip } : {}),
      followUps: parts.followUps,
      ...(parts.trap ? { trap: parts.trap } : {}),
      ...(parts.keywordFlow ? { keywordFlow: parts.keywordFlow } : {}),
      hasAnswer: parts.hasAnswer,
    };
    if (!card.hasAnswer) {
      warnings.push({ line: card.startLine, code: 'empty-answer', detail: card.pattern });
    }
    cards.push(card);
    blocks.push({ start: q.line, end, last, card });
  });

  const chunks = buildChunks(lines, scan, sections, blocks);

  const refs: HeadingRef[] = headings.map((h) => ({ line: h.line, level: h.level, text: h.text }));
  const linkResult = extractLinks(path, lines, scan, refs, cfg.knownPaths);
  warnings.push(...linkResult.warnings);

  const h1 = headings.find((h) => h.level === 1);
  const topic = fm.data?.topic;
  const title = (typeof topic === 'string' && topic.trim()) || h1?.text || fileTitleFromPath(path);

  warnings.sort((a, b) => a.line - b.line);
  return {
    path,
    title,
    ...describePath(path, cfg),
    frontmatter: fm.data,
    wordCount: countWords(normalized),
    sections,
    chunks,
    cards,
    links: linkResult.links,
    warnings,
  };
}
