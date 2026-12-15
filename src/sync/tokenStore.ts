import * as SecureStore from 'expo-secure-store';

const KEY = 'github_read_token';

/** Reads the optional GitHub token (read-only scope); null when none is saved. */
export async function getGithubToken(): Promise<string | null> {
  const v = await SecureStore.getItemAsync(KEY);
  return v && v.trim() ? v.trim() : null;
}

/** Saves the GitHub token in the device keystore, not in MMKV or SQLite. */
export async function setGithubToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, token.trim(), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

/** Removes the saved GitHub token. */
export async function clearGithubToken(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
