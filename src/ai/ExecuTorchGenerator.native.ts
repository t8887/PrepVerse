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
}

// Unload when app goes to background (§10.3).
AppState.addEventListener('change', (state: AppStateStatus) => {
  if (state !== 'active') unloadSession();
});

async function ensureSession(): Promise<{ session: LLMSession; modelId: string }> {
  const defaultId = useSettings.getState().defaultGenerator;
  const chosenId = useModelStore.getState().pickGeneratorId(defaultId);
  if (!chosenId) throw new Error('No generator downloaded. Download a model in Settings › Models.');

  // Reload if the model changed.
  if (session && sessionModelId === chosenId) return { session, modelId: chosenId };
  if (session) unloadSession();

  const rawConfig = getExecuTorchConfig(chosenId);
  if (!rawConfig) throw new Error(`Unknown model: ${chosenId}`);

  // download() resolves URLs to local paths without re-fetching cached files (D-083).
  const { download } = await import('react-native-executorch');
  const localConfig = await download(rawConfig as Parameters<typeof download>[0]);

  session = await createLLMChatSession(
    localConfig as Parameters<typeof createLLMChatSession>[0],
    { generationConfig: { enableThinking: false }, stopRegex: /^NOT_IN_NOTES/ },
    defaultWorkletRuntime,
  );
  sessionModelId = chosenId;
  return { session, modelId: chosenId };
}

/** Loads the best available generator. Returns name + context budget. */
export async function loadGenerator(): Promise<Generator> {
  const { modelId } = await ensureSession();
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
  const { session: sess } = await ensureSession();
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
    const message = `${req.system}\n\nQuestion: ${req.user} /no_think`;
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
