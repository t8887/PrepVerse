import {
  assertAllowedHost,
  createGithubClient,
  GithubError,
  parseRateLimit,
  rateLimitMessage,
  type DownloadFn,
  type FetchLike,
  type HttpResponse,
} from '../github';

const SHA = '7b0b69e0123456789abcdef0123456789abcdef0';
const SOURCE = { owner: 't8887', repo: 'interview-practice', branch: 'master' };

function res(
  status: number,
  body: string | object = '',
  headers: Record<string, string> = {},
): HttpResponse {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (n: string) => lower[n.toLowerCase()] ?? null },
    text: async () => text,
    json: async () => JSON.parse(text) as unknown,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
  };
}

function setup(opts: { token?: string | null; responses: (HttpResponse | Error)[] }) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const queue = [...opts.responses];
  const fetchFn: FetchLike = async (url, init) => {
    calls.push({ url, headers: init.headers });
    const next = queue.shift();
    if (!next) throw new Error('no more mocked responses');
    if (next instanceof Error) throw next;
    return next;
  };
  const sleeps: number[] = [];
  const download = jest.fn<ReturnType<DownloadFn>, Parameters<DownloadFn>>();
  const client = createGithubClient(
    {
      fetch: fetchFn,
      getToken: async () => opts.token ?? null,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      now: () => new Date('2026-12-15T10:00:00Z').getTime(),
      download,
    },
    SOURCE,
  );
  return { client, calls, sleeps, download };
}

describe('getCommitSha', () => {
  it('requests the sha media type with the required headers and returns the trimmed sha', async () => {
    const { client, calls } = setup({ responses: [res(200, SHA + '\n')] });
    await expect(client.getCommitSha()).resolves.toBe(SHA);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(
      'https://api.github.com/repos/t8887/interview-practice/commits/master',
    );
    expect(calls[0]!.headers).toMatchObject({
      Accept: 'application/vnd.github.sha',
      'User-Agent': 'PrepVerse-Android',
      'X-GitHub-Api-Version': '2022-11-28',
    });
    expect(calls[0]!.headers.Authorization).toBeUndefined();
  });

  it('sends the bearer token to the API only when one is saved', async () => {
    const { client, calls } = setup({ token: 'tok123', responses: [res(200, SHA)] });
    await client.getCommitSha();
    expect(calls[0]!.headers.Authorization).toBe('Bearer tok123');
  });

  it('rejects a body that is not a 40-char sha', async () => {
    const { client } = setup({ responses: [res(200, '<html>nope</html>')] });
    await expect(client.getCommitSha()).rejects.toMatchObject({ kind: 'bad-response' });
  });

  it('uses the configured owner, repo and branch', async () => {
    const calls: string[] = [];
    const client = createGithubClient(
      {
        fetch: async (url) => {
          calls.push(url);
          return res(200, SHA);
        },
        getToken: async () => null,
        sleep: async () => undefined,
        download: jest.fn(),
      },
      { owner: 'a', repo: 'b', branch: 'dev' },
    );
    await client.getCommitSha();
    expect(calls[0]).toBe('https://api.github.com/repos/a/b/commits/dev');
  });
});

describe('getTree', () => {
  it('keeps blobs only and reports truncation', async () => {
    const body = {
      sha: SHA,
      truncated: true,
      tree: [
        { path: '03-NodeJS', type: 'tree', sha: 'aaa' },
        { path: '03-NodeJS/01-event-loop.md', type: 'blob', sha: 'b1', size: 120 },
        { path: 'README.md', type: 'blob', sha: 'b2', size: 9 },
        { path: 'sub', type: 'commit', sha: 'c' },
      ],
    };
    const { client, calls } = setup({ responses: [res(200, body)] });
    const tree = await client.getTree(SHA);
    expect(calls[0]!.url).toBe(
      `https://api.github.com/repos/t8887/interview-practice/git/trees/${SHA}?recursive=1`,
    );
    expect(calls[0]!.headers.Accept).toBe('application/vnd.github+json');
    expect(tree.truncated).toBe(true);
    expect(tree.entries).toEqual([
      { path: '03-NodeJS/01-event-loop.md', sha: 'b1', size: 120 },
      { path: 'README.md', sha: 'b2', size: 9 },
    ]);
  });

  it('rejects a malformed tree response', async () => {
    const { client } = setup({ responses: [res(200, { nope: true })] });
    await expect(client.getTree(SHA)).rejects.toMatchObject({ kind: 'bad-response' });
  });
});

describe('getRaw', () => {
  it('encodes every path segment, uses the raw host, and never sends the token', async () => {
    const { client, calls } = setup({ token: 'secret', responses: [res(200, 'hello')] });
    const bytes = await client.getRaw(SHA, '03-NodeJS/my file #1.md');
    expect(new TextDecoder().decode(bytes)).toBe('hello');
    expect(calls[0]!.url).toBe(
      `https://raw.githubusercontent.com/t8887/interview-practice/${SHA}/03-NodeJS/my%20file%20%231.md`,
    );
    expect(calls[0]!.headers.Authorization).toBeUndefined();
    expect(calls[0]!.headers['User-Agent']).toBe('PrepVerse-Android');
  });
});

describe('errors', () => {
  it('403 with remaining 0 is a rate limit with the reset time, and is not retried', async () => {
    const reset = Math.floor(new Date('2026-12-15T10:42:00Z').getTime() / 1000);
    const { client, calls, sleeps } = setup({
      responses: [
        res(
          403,
          { message: 'API rate limit exceeded' },
          {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(reset),
          },
        ),
      ],
    });
    const err = await client.getCommitSha().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GithubError);
    expect(err).toMatchObject({ kind: 'rate-limit', status: 403 });
    expect((err as GithubError).resetAt?.toISOString()).toBe('2026-12-15T10:42:00.000Z');
    expect(calls).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  it('429 with retry-after is a rate limit whose reset is now + retry-after', async () => {
    const { client } = setup({ responses: [res(429, '', { 'retry-after': '90' })] });
    const err = (await client.getCommitSha().catch((e: unknown) => e)) as GithubError;
    expect(err.kind).toBe('rate-limit');
    expect(err.resetAt?.toISOString()).toBe('2026-12-15T10:01:30.000Z');
  });

  it('403 without rate-limit headers is a plain http error', async () => {
    const { client } = setup({
      responses: [res(403, 'forbidden', { 'x-ratelimit-remaining': '41' })],
    });
    await expect(client.getCommitSha()).rejects.toMatchObject({ kind: 'http', status: 403 });
  });

  it('404 is not-found and is not retried', async () => {
    const { client, calls, sleeps } = setup({ responses: [res(404, { message: 'Not Found' })] });
    await expect(client.getCommitSha()).rejects.toMatchObject({ kind: 'not-found', status: 404 });
    expect(calls).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  it('retries network errors with 2 s, 8 s and 30 s backoff, then fails as network', async () => {
    const boom = new TypeError('Network request failed');
    const { client, calls, sleeps } = setup({ responses: [boom, boom, boom, boom] });
    await expect(client.getCommitSha()).rejects.toMatchObject({ kind: 'network' });
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([2000, 8000, 30000]);
  });

  it('recovers when a retry succeeds', async () => {
    const { client, calls, sleeps } = setup({
      responses: [new TypeError('Network request failed'), res(502), res(200, SHA)],
    });
    await expect(client.getCommitSha()).resolves.toBe(SHA);
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([2000, 8000]);
  });

  it('does not put response bodies in error messages', async () => {
    const { client } = setup({
      responses: [res(500, 'SECRET NOTE TEXT'), res(500), res(500), res(500)],
    });
    const err = (await client.getCommitSha().catch((e: unknown) => e)) as GithubError;
    expect(err.message).not.toContain('SECRET');
  });
});

describe('downloadTarball', () => {
  it('downloads the tarball URL with API headers and reports progress', async () => {
    const { client, download } = setup({ token: 'tok', responses: [] });
    download.mockImplementation(async (_url, _dest, o) => {
      o.onProgress?.(100, 1000);
      o.onProgress?.(1000, 1000);
    });
    const seen: [number, number][] = [];
    await client.downloadTarball(SHA, 'file:///cache/repo.tar.gz', (b, t) => seen.push([b, t]));
    expect(download).toHaveBeenCalledTimes(1);
    const [url, dest, opts] = download.mock.calls[0]!;
    expect(url).toBe(`https://api.github.com/repos/t8887/interview-practice/tarball/${SHA}`);
    expect(dest).toBe('file:///cache/repo.tar.gz');
    expect(opts.headers).toMatchObject({
      Authorization: 'Bearer tok',
      'User-Agent': 'PrepVerse-Android',
      'X-GitHub-Api-Version': '2022-11-28',
    });
    expect(seen).toEqual([
      [100, 1000],
      [1000, 1000],
    ]);
  });

  it('maps status codes in the download error message', async () => {
    const a = setup({ responses: [] });
    a.download.mockRejectedValue(new Error('UnableToDownload: HTTP status 404'));
    await expect(a.client.downloadTarball(SHA, 'f')).rejects.toMatchObject({ kind: 'not-found' });
    expect(a.download).toHaveBeenCalledTimes(1);

    const b = setup({ responses: [] });
    b.download.mockRejectedValue(new Error('UnableToDownload: HTTP status 403'));
    await expect(b.client.downloadTarball(SHA, 'f')).rejects.toMatchObject({ kind: 'rate-limit' });
    expect(b.download).toHaveBeenCalledTimes(1);
  });

  it('retries interrupted downloads with the same backoff', async () => {
    const { client, download, sleeps } = setup({ responses: [] });
    download
      .mockRejectedValueOnce(new Error('Software caused connection abort'))
      .mockRejectedValueOnce(new Error('HTTP status 503'))
      .mockResolvedValueOnce(undefined);
    await client.downloadTarball(SHA, 'f');
    expect(download).toHaveBeenCalledTimes(3);
    expect(sleeps).toEqual([2000, 8000]);
  });

  it('gives up after three retries', async () => {
    const { client, download, sleeps } = setup({ responses: [] });
    download.mockRejectedValue(new Error('Software caused connection abort'));
    await expect(client.downloadTarball(SHA, 'f')).rejects.toMatchObject({ kind: 'network' });
    expect(download).toHaveBeenCalledTimes(4);
    expect(sleeps).toEqual([2000, 8000, 30000]);
  });

  it('does not retry an abort', async () => {
    const { client, download } = setup({ responses: [] });
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    download.mockRejectedValue(abort);
    await expect(client.downloadTarball(SHA, 'f')).rejects.toMatchObject({ kind: 'aborted' });
    expect(download).toHaveBeenCalledTimes(1);
  });
});

describe('helpers', () => {
  it('parseRateLimit reads the x-ratelimit headers', () => {
    const r = parseRateLimit(
      res(200, '', {
        'x-ratelimit-remaining': '12',
        'x-ratelimit-limit': '60',
        'x-ratelimit-reset': '1800000000',
      }).headers,
    );
    expect(r).toMatchObject({ remaining: 12, limit: 60 });
    expect(r.resetAt?.getTime()).toBe(1800000000 * 1000);
    expect(parseRateLimit(res(200).headers)).toEqual({});
  });

  it('rateLimitMessage shows the local HH:MM of the reset', () => {
    const d = new Date(2026, 11, 15, 9, 5);
    expect(rateLimitMessage(d)).toBe('GitHub limit reached · try after 09:05');
    expect(rateLimitMessage(undefined)).toBe('GitHub limit reached · try again later');
  });

  it('assertAllowedHost accepts only the allowlisted hosts over https', () => {
    expect(() => assertAllowedHost('https://api.github.com/x')).not.toThrow();
    expect(() => assertAllowedHost('https://codeload.github.com/x')).not.toThrow();
    expect(() => assertAllowedHost('https://raw.githubusercontent.com/x')).not.toThrow();
    expect(() => assertAllowedHost('https://example.com/x')).toThrow(/not allowed/);
    expect(() => assertAllowedHost('http://api.github.com/x')).toThrow(/not allowed/);
    expect(() => assertAllowedHost('https://api.github.com.evil.com/x')).toThrow(/not allowed/);
  });
});
