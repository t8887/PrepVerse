import { CONTENT } from '../config/content';

/** Hosts the sync code may contact (SPEC R4). */
const ALLOWED_HOSTS: readonly string[] = [
  'api.github.com',
  'codeload.github.com',
  'raw.githubusercontent.com',
];

const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const USER_AGENT = 'PrepVerse-Android';
const API_VERSION = '2022-11-28';
/** Waits before retries 1, 2 and 3 (SPEC §6.5). */
const BACKOFF_MS: readonly number[] = [2000, 8000, 30000];

/** Minimal response shape the client needs; the global `Response` satisfies it. */
export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Minimal `fetch` signature the client needs. */
export type FetchLike = (
  url: string,
  init: { headers: Record<string, string>; signal?: AbortSignal },
) => Promise<HttpResponse>;

/** Streams a URL to a local file, reporting bytes received (implemented with expo-file-system). */
export type DownloadFn = (
  url: string,
  destUri: string,
  options: {
    headers: Record<string, string>;
    onProgress?: (bytesWritten: number, totalBytes: number) => void;
    signal?: AbortSignal;
  },
) => Promise<void>;

/** Everything the client needs from the platform, injected so it stays pure. */
export interface GithubDeps {
  fetch: FetchLike;
  getToken: () => Promise<string | null>;
  sleep: (ms: number) => Promise<void>;
  download: DownloadFn;
  now?: () => number;
}

/** Which repository to read. */
export interface RepoSource {
  owner: string;
  repo: string;
  branch: string;
}

/** Why a GitHub call failed. */
export type GithubErrorKind =
  'network' | 'rate-limit' | 'not-found' | 'http' | 'bad-response' | 'aborted';

/** A failed GitHub call; messages never contain response bodies. */
export class GithubError extends Error {
  readonly kind: GithubErrorKind;
  readonly status?: number;
  readonly resetAt?: Date;
  readonly retryable: boolean;

  constructor(
    kind: GithubErrorKind,
    message: string,
    extra: { status?: number; resetAt?: Date; retryable?: boolean } = {},
  ) {
    super(message);
    this.name = 'GithubError';
    this.kind = kind;
    this.retryable = extra.retryable ?? false;
    if (extra.status !== undefined) this.status = extra.status;
    if (extra.resetAt) this.resetAt = extra.resetAt;
  }
}

/** One blob in the repository tree. */
export interface TreeEntry {
  path: string;
  sha: string;
  size?: number;
}

/** The recursive tree for a commit, blobs only. */
export interface RepoTree {
  sha: string;
  truncated: boolean;
  entries: TreeEntry[];
}

/** Throws unless `url` is https on an allowlisted host. */
export function assertAllowedHost(url: string): void {
  const m = /^https:\/\/([^/?#:]+)(?::\d+)?(?:[/?#]|$)/i.exec(url);
  if (!m || !ALLOWED_HOSTS.includes(m[1]!.toLowerCase())) {
    throw new GithubError('http', 'Host is not allowed by the network allowlist');
  }
}

/** Reads GitHub's `x-ratelimit-*` and `retry-after` headers. */
export function parseRateLimit(headers: { get(name: string): string | null }): {
  remaining?: number;
  limit?: number;
  resetAt?: Date;
  retryAfterSeconds?: number;
} {
  const num = (name: string): number | undefined => {
    const v = headers.get(name);
    if (v === null || v.trim() === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const out: ReturnType<typeof parseRateLimit> = {};
  const remaining = num('x-ratelimit-remaining');
  const limit = num('x-ratelimit-limit');
  const reset = num('x-ratelimit-reset');
  const retryAfter = num('retry-after');
  if (remaining !== undefined) out.remaining = remaining;
  if (limit !== undefined) out.limit = limit;
  if (reset !== undefined) out.resetAt = new Date(reset * 1000);
  if (retryAfter !== undefined) out.retryAfterSeconds = retryAfter;
  return out;
}

/** User-facing rate-limit text with the local retry time. */
export function rateLimitMessage(resetAt: Date | undefined): string {
  if (!resetAt) return 'GitHub limit reached · try again later';
  const hh = String(resetAt.getHours()).padStart(2, '0');
  const mm = String(resetAt.getMinutes()).padStart(2, '0');
  return `GitHub limit reached · try after ${hh}:${mm}`;
}

/** The read-only GitHub operations the sync needs. */
export interface GithubClient {
  /** Latest commit SHA of the configured branch. */
  getCommitSha(): Promise<string>;
  /** Included blobs with their SHAs for a commit. */
  getTree(sha: string): Promise<RepoTree>;
  /** One file's bytes at a commit, from raw.githubusercontent.com. */
  getRaw(sha: string, path: string): Promise<Uint8Array>;
  /** Downloads the commit's tarball to `destUri`, retrying interrupted downloads. */
  downloadTarball(
    sha: string,
    destUri: string,
    onProgress?: (bytesWritten: number, totalBytes: number) => void,
    signal?: AbortSignal,
  ): Promise<void>;
}

function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}

/** Builds a client; `source` defaults to the repo in `CONTENT`. */
export function createGithubClient(deps: GithubDeps, source: RepoSource = CONTENT): GithubClient {
  const now = deps.now ?? Date.now;
  const base = `${API}/repos/${source.owner}/${source.repo}`;

  async function apiHeaders(accept: string): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: accept,
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': API_VERSION,
    };
    const token = await deps.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  function fromResponse(r: HttpResponse): GithubError {
    if (r.status === 404) {
      return new GithubError('not-found', 'GitHub returned 404 (check owner, repo and branch)', {
        status: 404,
      });
    }
    if (r.status === 403 || r.status === 429) {
      const rl = parseRateLimit(r.headers);
      if (rl.remaining === 0 || rl.retryAfterSeconds !== undefined || r.status === 429) {
        const resetAt =
          rl.resetAt ??
          (rl.retryAfterSeconds !== undefined
            ? new Date(now() + rl.retryAfterSeconds * 1000)
            : undefined);
        return new GithubError('rate-limit', 'GitHub rate limit reached', {
          status: r.status,
          ...(resetAt ? { resetAt } : {}),
        });
      }
    }
    return new GithubError('http', `GitHub request failed (HTTP ${r.status})`, {
      status: r.status,
      retryable: r.status >= 500,
    });
  }

  function fromDownloadError(e: unknown): GithubError {
    if (isAbort(e)) return new GithubError('aborted', 'Download cancelled');
    const msg = e instanceof Error ? e.message : '';
    const m =
      /(?:status(?: code)?|HTTP)\D{0,12}(\d{3})/i.exec(msg) ?? /\b(404|403|429|5\d\d)\b/.exec(msg);
    const status = m ? Number(m[1]) : undefined;
    if (status === 404) return new GithubError('not-found', 'Tarball not found', { status });
    if (status === 403 || status === 429) {
      return new GithubError('rate-limit', 'GitHub rate limit reached', { status });
    }
    if (status !== undefined && status >= 500) {
      return new GithubError('http', `GitHub request failed (HTTP ${status})`, {
        status,
        retryable: true,
      });
    }
    if (status !== undefined) {
      return new GithubError('http', `GitHub request failed (HTTP ${status})`, { status });
    }
    return new GithubError('network', 'Network error during download', { retryable: true });
  }

  async function withRetry<T>(
    attempt: () => Promise<T>,
    classify: (e: unknown) => GithubError,
  ): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await attempt();
      } catch (e) {
        const err = e instanceof GithubError ? e : classify(e);
        if (!err.retryable || i >= BACKOFF_MS.length) throw err;
        await deps.sleep(BACKOFF_MS[i]!);
      }
    }
  }

  function request(url: string, headers: Record<string, string>): Promise<HttpResponse> {
    assertAllowedHost(url);
    return withRetry(
      async () => {
        const r = await deps.fetch(url, { headers });
        if (!r.ok) throw fromResponse(r);
        return r;
      },
      (e) =>
        isAbort(e)
          ? new GithubError('aborted', 'Request cancelled')
          : new GithubError('network', 'Network error', { retryable: true }),
    );
  }

  return {
    async getCommitSha() {
      const r = await request(
        `${base}/commits/${encodeURIComponent(source.branch)}`,
        await apiHeaders('application/vnd.github.sha'),
      );
      const sha = (await r.text()).trim();
      if (!/^[0-9a-f]{40}$/i.test(sha)) {
        throw new GithubError('bad-response', 'Unexpected commit response');
      }
      return sha;
    },

    async getTree(sha) {
      const r = await request(
        `${base}/git/trees/${encodeURIComponent(sha)}?recursive=1`,
        await apiHeaders('application/vnd.github+json'),
      );
      const body = (await r.json().catch(() => null)) as {
        sha?: unknown;
        truncated?: unknown;
        tree?: unknown;
      } | null;
      if (!body || !Array.isArray(body.tree)) {
        throw new GithubError('bad-response', 'Unexpected tree response');
      }
      const entries: TreeEntry[] = [];
      for (const raw of body.tree as Record<string, unknown>[]) {
        if (raw.type !== 'blob' || typeof raw.path !== 'string' || typeof raw.sha !== 'string') {
          continue;
        }
        entries.push({
          path: raw.path,
          sha: raw.sha,
          ...(typeof raw.size === 'number' ? { size: raw.size } : {}),
        });
      }
      return {
        sha: typeof body.sha === 'string' ? body.sha : sha,
        truncated: body.truncated === true,
        entries,
      };
    },

    async getRaw(sha, path) {
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const r = await request(`${RAW}/${source.owner}/${source.repo}/${sha}/${encoded}`, {
        'User-Agent': USER_AGENT,
      });
      return new Uint8Array(await r.arrayBuffer());
    },

    async downloadTarball(sha, destUri, onProgress, signal) {
      const url = `${base}/tarball/${encodeURIComponent(sha)}`;
      assertAllowedHost(url);
      const headers = await apiHeaders('application/vnd.github+json');
      await withRetry(
        () =>
          deps.download(url, destUri, {
            headers,
            ...(onProgress ? { onProgress } : {}),
            ...(signal ? { signal } : {}),
          }),
        fromDownloadError,
      );
    },
  };
}
