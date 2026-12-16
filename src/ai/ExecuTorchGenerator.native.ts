import { AppState, type AppStateStatus } from 'react-native';
import { createLLMChatSession, defaultWorkletRuntime, models } from 'react-native-executorch';
import type { GenerateRequest, GenerateResult, Generator } from './ExecuTorchGenerator';

export type { GenerateRequest, GenerateResult, Generator };

type LLMSession = Awaited<ReturnType<typeof createLLMChatSession>>;

const IDLE_MS = 5 * 60 * 1000;
const MODEL_NAME = 'Qwen3 1.7B';

let session: LLMSession | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function resetIdleTimer(): void {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    unloadSession();
  }, IDLE_MS);
}

function unloadSession(): void {
  clearIdleTimer();
  session?.dispose();
  session = null;
}

// Unload when app goes to background (§10.3).
AppState.addEventListener('change', (state: AppStateStatus) => {
  if (state !== 'active') unloadSession();
});

async function ensureSession(): Promise<LLMSession> {
  if (session) return session;
  // DEFAULT resolves to XNNPACK_8DA4W on Android (no QNN/Vulkan export for Qwen3). See D-079.
  session = await createLLMChatSession(
    models.llm.QWEN3_1_7B.DEFAULT,
    {
      generationConfig: { enableThinking: false },
      stopRegex: /^NOT_IN_NOTES/,
    },
    defaultWorkletRuntime,
  );
  return session;
}

/** Loads the Qwen3 1.7B session lazily; returns a Generator handle. */
export async function loadGenerator(): Promise<Generator> {
  await ensureSession();
  // Qwen3 1.7B context is 32 K; cap at 4 096 to match the retrieval note budget.
  return { name: MODEL_NAME, contextTokens: 4096, generate };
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
  const sess = await ensureSession();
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
    // Combine system context + user question in a single user turn.
    // Append " /no_think" for Qwen3 non-thinking mode (§10.5).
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
