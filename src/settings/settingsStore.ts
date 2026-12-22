import { MMKV } from 'react-native-mmkv';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/** MMKV instance used for settings persistence. */
const storage = new MMKV({ id: 'prepverse.settings' });

/** Zustand storage adapter backed by MMKV (§15). */
const mmkvStorage = createJSONStorage(() => ({
  getItem: (key: string) => storage.getString(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
}));

/** All user-configurable settings (§15). */
export interface Settings {
  theme: 'system' | 'dark' | 'light' | 'comic';
  showPrivate: boolean;
  autoSyncWifi: boolean;
  newCardsPerDay: number;
  reminderTime: string | null;
  defaultGenerator: string | null;
  includeMeta: boolean;
  allowMobileDataDownloads: boolean;
  /** Whether the daily reminder is enabled. */
  reminderEnabled: boolean;
  /** Hour of day for the daily reminder (0–23). */
  reminderHour: number;
  /** Minute for the daily reminder (0–59). */
  reminderMinute: number;
  /** Days of week to send the reminder: 0=Sun..6=Sat. Empty means every day. */
  reminderDays: number[];
  /** Gamification: play sounds on events (default off — user switches on manually). */
  gameSounds: boolean;
  /** Gamification: haptic feedback on events (default on). */
  gameHaptics: boolean;
  /** Gamification: show animations (default on). */
  gameAnimations: boolean;
  /** Daily XP goal (15 · 30 · 50 · 80). */
  dailyGoal: 15 | 30 | 50 | 80;
}

const defaults: Settings = {
  theme: 'system',
  showPrivate: true,
  autoSyncWifi: true,
  newCardsPerDay: 15,
  reminderTime: null,
  defaultGenerator: null,
  includeMeta: false,
  allowMobileDataDownloads: false,
  reminderEnabled: false,
  reminderHour: 20,
  gameSounds: false,
  gameHaptics: true,
  gameAnimations: true,
  dailyGoal: 30,
  reminderMinute: 30,
  reminderDays: [],
};

/** Zustand settings store, persisted to MMKV. */
export const useSettings = create<Settings>()(
  persist(() => ({ ...defaults }), {
    name: 'prepverse.settings',
    storage: mmkvStorage,
  }),
);

/** Convenience setter — merges a partial update into the store. */
export function updateSettings(partial: Partial<Settings>): void {
  useSettings.setState(partial);
}
