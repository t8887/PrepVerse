import {
  scheduleReminder,
  cancelReminder,
  REMINDER_ID,
} from '../reminder';

// ─── mock expo-notifications ──────────────────────────────────────────────────

const mockSchedule = jest.fn().mockResolvedValue(REMINDER_ID);
const mockCancel = jest.fn().mockResolvedValue(undefined);
const mockRequestPermissions = jest.fn().mockResolvedValue({ granted: true });

jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: (...args: unknown[]) => mockSchedule(...args),
  cancelScheduledNotificationAsync: (...args: unknown[]) => mockCancel(...args),
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissions(...args),
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
  setNotificationHandler: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
}));

// ─── tests ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockSchedule.mockResolvedValue(REMINDER_ID);
  mockRequestPermissions.mockResolvedValue({ granted: true });
});

test('scheduleReminder cancels old then schedules DAILY trigger', async () => {
  await scheduleReminder(20, 30, 12);

  expect(mockCancel).toHaveBeenCalledWith(REMINDER_ID);
  expect(mockSchedule).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: REMINDER_ID,
      content: expect.objectContaining({ body: '12 cards due' }),
      trigger: expect.objectContaining({ type: 'daily', hour: 20, minute: 30 }),
    }),
  );
});

test('scheduleReminder body reflects dueCount', async () => {
  await scheduleReminder(8, 0, 5);

  const call = mockSchedule.mock.calls[0]![0] as { content: { body: string } };
  expect(call.content.body).toBe('5 cards due');
});

test('scheduleReminder body for 1 card is singular', async () => {
  await scheduleReminder(8, 0, 1);

  const call = mockSchedule.mock.calls[0]![0] as { content: { body: string } };
  expect(call.content.body).toBe('1 card due');
});

test('cancelReminder calls cancelScheduledNotificationAsync with REMINDER_ID', async () => {
  await cancelReminder();

  expect(mockCancel).toHaveBeenCalledWith(REMINDER_ID);
  expect(mockSchedule).not.toHaveBeenCalled();
});

test('scheduleReminder does not schedule when permission denied', async () => {
  mockRequestPermissions.mockResolvedValue({ granted: false });

  await scheduleReminder(20, 30, 10);

  expect(mockSchedule).not.toHaveBeenCalled();
});

test('scheduleReminder title is never note text', async () => {
  await scheduleReminder(20, 30, 7);

  const call = mockSchedule.mock.calls[0]![0] as { content: { title: string; body: string } };
  // title and body must not contain slash (note paths) or multi-word technical strings
  expect(call.content.title).not.toMatch(/\//);
  expect(call.content.body).not.toMatch(/\//);
});
