import type { Embedder } from '../ai/embeddingJob';
import type { KeyPoint } from './keypoints';

/** Result of scoring a drill transcript against key points. */
export interface DrillScore {
  /** Key points whose content appeared in the transcript. */
  covered: KeyPoint[];
  /** Key points not found in the transcript. */
  missed: KeyPoint[];
  /** 0–100 integer percentage of key points covered. */
  score: number;
}

/** Cosine similarity between two float vectors. Returns 0 if either is zero-norm. */
function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/**
 * Returns true when at least 50% of a key point's keywords appear
 * (case-insensitive substring) in the transcript.
 */
function keywordsMatch(transcript: string, keywords: readonly string[]): boolean {
  if (keywords.length === 0) return false;
  const lower = transcript.toLowerCase();
  const hits = keywords.filter(k => lower.includes(k)).length;
  return hits >= Math.ceil(keywords.length * 0.5);
}

/** Splits text into sentences for embedding comparison. */
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length >= 5);
}

/**
 * Scores a Whisper transcript against extracted key points per SPEC §12.
 * A point is covered if keyword match succeeds OR (when embedder provided)
 * embedding cosine similarity with any transcript sentence is ≥ 0.6.
 * Awards +5 XP via xpForDrill (caller's responsibility to record XP).
 */
export async function scoreDrill(
  transcript: string,
  keyPoints: KeyPoint[],
  embedder?: Embedder,
): Promise<DrillScore> {
  if (keyPoints.length === 0) return { covered: [], missed: [], score: 100 };

  const sentences = splitSentences(transcript);

  // Pre-embed all transcript sentences once to avoid re-embedding per key point
  let sentenceVecs: Float32Array[] | undefined;
  if (embedder && sentences.length > 0) {
    sentenceVecs = await Promise.all(sentences.map(s => embedder.embed(s)));
  }

  const covered: KeyPoint[] = [];
  const missed: KeyPoint[] = [];

  for (const kp of keyPoints) {
    if (keywordsMatch(transcript, kp.keywords)) {
      covered.push(kp);
      continue;
    }

    if (sentenceVecs && sentenceVecs.length > 0) {
      const kpVec = await embedder!.embed(kp.text);
      const maxSim = Math.max(...sentenceVecs.map(sv => cosine(sv, kpVec)));
      if (maxSim >= 0.6) {
        covered.push(kp);
        continue;
      }
    }

    missed.push(kp);
  }

  const score = Math.round((covered.length / keyPoints.length) * 100);
  return { covered, missed, score };
}
