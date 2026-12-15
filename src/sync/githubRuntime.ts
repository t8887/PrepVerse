import { File } from 'expo-file-system';
import { createGithubClient, type DownloadFn, type GithubClient, type RepoSource } from './github';
import { getGithubToken } from './tokenStore';

const download: DownloadFn = async (url, destUri, { headers, onProgress, signal }) => {
  await File.downloadFileAsync(url, new File(destUri), {
    headers,
    idempotent: true,
    ...(signal ? { signal } : {}),
    ...(onProgress ? { onProgress: (d) => onProgress(d.bytesWritten, d.totalBytes) } : {}),
  });
};

/** A GitHub client wired to the device: global fetch, secure-store token, expo-file-system. */
export function createDeviceGithubClient(source?: RepoSource): GithubClient {
  return createGithubClient(
    {
      fetch: (url, init) => fetch(url, init),
      getToken: getGithubToken,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      download,
    },
    source,
  );
}
