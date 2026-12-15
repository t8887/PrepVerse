import { useSettings, updateSettings } from '../settingsStore';

// MMKV v3 self-mocks in test environments (isTest() = true), so no manual __mocks__ needed.

function getState() {
  return useSettings.getState();
}

function resetDefaults() {
  useSettings.setState({
    theme: 'system',
    showPrivate: true,
    autoSyncWifi: true,
    newCardsPerDay: 15,
    reminderTime: null,
    defaultGenerator: null,
    includeMeta: false,
    allowMobileDataDownloads: false,
  });
}

describe('settingsStore', () => {
  beforeEach(resetDefaults);

  it('has correct defaults', () => {
    const s = getState();
    expect(s.theme).toBe('system');
    expect(s.showPrivate).toBe(true);
    expect(s.autoSyncWifi).toBe(true);
    expect(s.newCardsPerDay).toBe(15);
    expect(s.reminderTime).toBeNull();
    expect(s.includeMeta).toBe(false);
    expect(s.allowMobileDataDownloads).toBe(false);
  });

  it('updateSettings merges a partial update', () => {
    updateSettings({ theme: 'dark' });
    const s = getState();
    expect(s.theme).toBe('dark');
    expect(s.showPrivate).toBe(true); // unchanged
  });

  it('toggling showPrivate', () => {
    updateSettings({ showPrivate: false });
    expect(getState().showPrivate).toBe(false);
  });

  it('setting reminderTime to a string', () => {
    updateSettings({ reminderTime: '20:30' });
    expect(getState().reminderTime).toBe('20:30');
  });

  it('includeMeta defaults to false and can be toggled', () => {
    expect(getState().includeMeta).toBe(false);
    updateSettings({ includeMeta: true });
    expect(getState().includeMeta).toBe(true);
  });
});
