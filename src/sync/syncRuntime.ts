import * as Network from 'expo-network';
import type { Db } from '../db/Db';
import { createDeviceContentFs } from './contentFsRuntime';
import { createDeviceContentStore } from './contentStoreRuntime';
import { createDeviceGithubClient } from './githubRuntime';
import { createDeviceContentSource } from './indexRuntime';
import { createDeviceRenderPort } from './renderRuntime';
import type { SyncRunnerDeps } from './syncRunner';

/** True when the device reports a connection (and the internet is not known to be unreachable). */
export async function isOnline(): Promise<boolean> {
  const s = await Network.getNetworkStateAsync();
  return s.isConnected === true && s.isInternetReachable !== false;
}

/** True on Wi-Fi, the only network the daily background sync uses. */
export async function isOnWifi(): Promise<boolean> {
  const s = await Network.getNetworkStateAsync();
  return s.isConnected === true && s.type === Network.NetworkStateType.WIFI;
}

/** Everything `runSync` needs, wired to the device. */
export function createDeviceSyncDeps(db: Db): SyncRunnerDeps {
  return {
    github: createDeviceGithubClient(),
    fs: createDeviceContentFs(),
    store: createDeviceContentStore(),
    db,
    source: createDeviceContentSource(),
    render: createDeviceRenderPort(),
    isOnline,
  };
}
