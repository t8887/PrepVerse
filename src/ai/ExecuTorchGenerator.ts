/** Request passed to Generator.generate(). */
export interface GenerateRequest {
  system: string;
  user: string;
  temperature: number;
  maxNewTokens: number;
}

/** Result returned by Generator.generate(). */
export interface GenerateResult {
  text: string;
  /** Approximate total tokens (prefill + generate). */
  tokens: number;
  /** Wall-clock ms for the whole call. */
  ms: number;
  /** Wall-clock ms to the first streamed token. */
  firstTokenMs: number;
}

/** Stateless text-generation provider. */
export interface Generator {
  /** Human-readable model name shown in the UI (e.g. "Qwen3 1.7B"). */
  name: string;
  /** Maximum context tokens this generator supports (used by retrieval budget). */
  contextTokens: number;
  generate(
    req: GenerateRequest,
    onToken: (t: string) => void,
    signal?: AbortSignal,
  ): Promise<GenerateResult>;
}

/** Not supported outside the Android build. */
export function loadGenerator(): Promise<never> {
  return Promise.reject(new Error('ExecuTorchGenerator requires the Android build'));
}

/** No-op on web. */
export function disposeGenerator(): void {}
