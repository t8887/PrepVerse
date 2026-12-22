/**
 * Task profiles for every AI generation task.
 * One place to tune budgets, temperature and model preference.
 * Pure module — no React Native imports.
 */

/** How the model's raw output is interpreted. */
export type OutputFormat = 'markdown' | 'line-quiz' | 'json' | 'score';

/** A fully-specified generation profile for one task. */
export interface TaskProfile {
  /** Display name used in logs and speed labels. */
  name: string;
  /** System prompt path — actual string lives in src/ai/prompts/. */
  systemPromptKey: string;
  /** Input token budget for notes (approximate; 1 token ≈ 0.75 words). */
  notesBudget: number;
  /** Output token cap. */
  maxNewTokens: number;
  /** Sampling temperature. */
  temperature: number;
  /**
   * Model preference.
   * 'default' = Qwen3 1.7B (or whatever is downloaded as the main model).
   * 'lfm2.5-1.2b' = LFM2.5 1.2B if available, else fall back to default.
   */
  modelPreference: 'default' | 'lfm2.5-1.2b';
  /** How to parse the raw output string. */
  outputFormat: OutputFormat;
}

/** All registered task profiles, keyed by task id. */
export const TASK_PROFILES = {
  ask: {
    name: 'Ask',
    systemPromptKey: 'ask',
    notesBudget: 900,
    maxNewTokens: 220,
    temperature: 0.2,
    modelPreference: 'default',
    outputFormat: 'markdown',
  },
  quiz: {
    name: 'Quiz',
    systemPromptKey: 'quiz',
    notesBudget: 600,
    maxNewTokens: 360,
    temperature: 0.4,
    modelPreference: 'lfm2.5-1.2b',
    outputFormat: 'line-quiz',
  },
  'second-why': {
    name: 'Second why',
    systemPromptKey: 'second-why',
    notesBudget: 400,
    maxNewTokens: 120,
    temperature: 0.3,
    modelPreference: 'default',
    outputFormat: 'markdown',
  },
  'drill-grading': {
    name: 'Drill grading',
    systemPromptKey: 'drill-grading',
    notesBudget: 500,
    maxNewTokens: 200,
    temperature: 0.1,
    modelPreference: 'default',
    outputFormat: 'score',
  },
} as const satisfies Record<string, TaskProfile>;

export type TaskId = keyof typeof TASK_PROFILES;
