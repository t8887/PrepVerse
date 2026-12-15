/** Kind of a search/embedding chunk. */
export type ChunkKind = 'text' | 'qa' | 'code' | 'table';
/** Which question-line pattern produced a card (SPEC §3.4). */
export type QPattern = 'QH' | 'QD' | 'LN' | 'QB' | 'HQ';
/** Why a link exists. */
export type LinkKind = 'prereq' | 'related' | 'body' | 'wiki';

/** A heading H1-H4 with its line range and GitHub anchor. */
export interface Section {
  level: 1 | 2 | 3 | 4;
  heading: string;
  headingPath: string;
  anchor: string;
  startLine: number;
  endLine: number;
}

/** A retrievable piece of a note. */
export interface Chunk {
  kind: ChunkKind;
  headingPath: string;
  anchor: string;
  startLine: number;
  endLine: number;
  text: string;
  embedText: string;
  cardId?: string;
}

/** One question with its answer parts. */
export interface Card {
  id: string;
  path: string;
  anchor: string;
  startLine: number;
  pattern: QPattern;
  series?: string;
  question: string;
  answerMd: string;
  answerLabel?: string;
  shortAnswerMd?: string;
  difficulty?: string;
  whereAsked?: string;
  whyAsked?: string;
  tip?: string;
  followUps: string[];
  trap?: string;
  keywordFlow?: string;
  hasAnswer: boolean;
}

/** A resolved link between two notes. */
export interface Link {
  fromPath: string;
  toPath: string;
  toAnchor?: string;
  kind: LinkKind;
}

/** A non-fatal problem found while parsing a file. */
export interface ParseWarning {
  line: number;
  code: 'yaml' | 'unresolved-link' | 'empty-answer' | 'unclosed-fence' | 'unclosed-details';
  detail: string;
}

/** Everything the indexer needs from one markdown file. */
export interface ParsedFile {
  path: string;
  title: string;
  folder: string;
  folderNo: number | null;
  domain: string;
  isPrivate: boolean;
  isMeta: boolean;
  frontmatter: Record<string, unknown> | null;
  wordCount: number;
  sections: Section[];
  chunks: Chunk[];
  cards: Card[];
  links: Link[];
  warnings: ParseWarning[];
}

/** Settings the parser needs (a subset of `CONTENT`) plus an optional file index. */
export interface ParseConfig {
  privateFolders: readonly string[];
  meta: readonly RegExp[];
  domainLabels: Readonly<Record<string, string>>;
  /** Every indexed path; enables link resolution checks and wikilinks. */
  knownPaths?: ReadonlySet<string>;
}
