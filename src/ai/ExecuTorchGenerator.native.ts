import { AppState, type AppStateStatus } from 'react-native';
import { createLLMChatSession, defaultWorkletRuntime } from 'react-native-executorch';
import type { GenerateRequest, GenerateResult, Generator } from './ExecuTorchGenerator';
import { getExecuTorchConfig } from './modelFiles';
import { useModelStore } from './modelStore';
import { CATALOG } from './catalog';
import { useSettings } from '../settings/settingsStore';

export type { GenerateRequest, GenerateResult, Generator };

type LLMSession = Awaited<ReturnType<typeof createLLMChatSession>>;

const IDLE_MS = 5 * 60 * 1000;

let session: LLMSession | null = null;
let sessionModelId: string | null = null;
let sessionSystemPrompt: string | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function clearIdleTimer(): void {
  if (idleTimer !== null) { clearTimeout(idleTimer); idleTimer = null; }
}

function resetIdleTimer(): void {
  clearIdleTimer();
  idleTimer = setTimeout(unloadSession, IDLE_MS);
}

function unloadSession(): void {
  clearIdleTimer();
  session?.dispose();
  session = null;
  sessionModelId = null;
  sessionSystemPrompt = null;
}

// Unload when app goes to background (§10.3).
AppState.addEventListener('change', (state: AppStateStatus) => {
  if (state !== 'active') unloadSession();
});

async function ensureSession(
  systemPrompt: string,
): Promise<{ session: LLMSession; modelId: string }> {
  const defaultId = useSettings.getState().defaultGenerator;
  const chosenId = useModelStore.getState().pickGeneratorId(defaultId);
  if (!chosenId) throw new Error('No generator downloaded. Download a model in Settings › Models.');

  // Reload if the model or system prompt changed.
  if (session && sessionModelId === chosenId && sessionSystemPrompt === systemPrompt) {
    return { session, modelId: chosenId };
  }
  if (session) unloadSession();

  const rawConfig = getExecuTorchConfig(chosenId);
  if (!rawConfig) throw new Error(`Unknown model: ${chosenId}`);

  // download() resolves URLs to local paths without re-fetching cached files (D-083).
  const { download } = await import('react-native-executorch');
  const localConfig = await download(rawConfig as Parameters<typeof download>[0]);

  // Pass the system prompt as an initial system message (B12 fix — D-107).
  session = await createLLMChatSession(
    localConfig as Parameters<typeof createLLMChatSession>[0],
    {
      generationConfig: { enableThinking: false },
      stopRegex: /^NOT_IN_NOTES/,
      initialMessages: [{ role: 'system', content: systemPrompt }],
    },
    defaultWorkletRuntime,
  );
  sessionModelId = chosenId;
  sessionSystemPrompt = systemPrompt;
  return { session, modelId: chosenId };
}

/** Loads the best available generator. Returns name + context budget. */
export async function loadGenerator(): Promise<Generator> {
  // Use an empty system prompt for initial load; the real prompt is set per request.
  const { modelId } = await ensureSession('');
  const entry = CATALOG.find(e => e.id === modelId);
  const name = entry?.label ?? modelId;
  return { name, contextTokens: 4096, generate };
}

/** Disposes the session and cancels the idle timer. */
export function disposeGenerator(): void {
  unloadSession();
}

async function generate(
  req: GenerateRequest,
  onToken: (t: string) => void,
  signal?: AbortSignal,
): Promise<GenerateResult> {
  // Ensure session has the correct system prompt (reloads if changed — D-107).
  const { session: sess } = await ensureSession(req.system);
  sess.reset();
  resetIdleTimer();

  const startMs = Date.now();
  let firstTokenMs = 0;
  let tokenCount = 0;

  const handleToken = (token: string): void => {
    if (firstTokenMs === 0) firstTokenMs = Date.now() - startMs;
    tokenCount += 1;
    onToken(token);
  };

  const abortHandler = (): void => { sess.stop(); };
  signal?.addEventListener('abort', abortHandler);

  try {
    // Send only the user message; system prompt is in initialMessages (B12 fix).
    // Qwen3 needs /no_think to suppress chain-of-thought (D-107).
    const message = `${req.user} /no_think`;
    const result = await sess.sendMessage(message, handleToken, {
      temperature: req.temperature,
      maxNewTokens: req.maxNewTokens,
      enableThinking: false,
    });

    const assistantMsg = result.messages.find((m) => m.role === 'assistant');
    const text = typeof assistantMsg?.content === 'string' ? assistantMsg.content : '';
    const totalMs = Date.now() - startMs;
    return { text, tokens: tokenCount, ms: totalMs, firstTokenMs };
  } finally {
    signal?.removeEventListener('abort', abortHandler);
  }
}
