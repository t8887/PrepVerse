import * as fs from 'fs';
import * as path from 'path';

const todayPath = path.resolve(__dirname, '../../app/(tabs)/index.tsx');
const inboxPath = path.resolve(__dirname, '../../app/inbox/index.tsx');
const actionRowPath = path.resolve(__dirname, '../../src/ui/ActionRow.tsx');

const today = fs.readFileSync(todayPath, 'utf8');
const inbox = fs.readFileSync(inboxPath, 'utf8');
const actionRow = fs.readFileSync(actionRowPath, 'utf8');

describe('T01 — ActionRow and Inbox Export (B01, B02)', () => {
  test('B01: ActionRow label has flex: 1 and flexShrink: 1', () => {
    expect(actionRow).toMatch(/flex:\s*1/);
    expect(actionRow).toMatch(/flexShrink:\s*1/);
  });

  test('B01: ActionRow button has flexShrink: 0 so it never squeezes', () => {
    expect(actionRow).toMatch(/flexShrink:\s*0/);
  });

  test('B01: Today STAR row uses ActionRow (not raw reviewRow)', () => {
    expect(today).toMatch(/ActionRow/);
    expect(today).toMatch(/STAR Stories/);
  });

  test('B01: Today Inbox row uses ActionRow', () => {
    const inboxSection = today.slice(today.indexOf('Inbox'));
    expect(inboxSection).toMatch(/ActionRow/);
  });

  test('B02: Inbox Export button is hidden when items are empty', () => {
    // Export button is conditional on items.length > 0
    expect(inbox).toMatch(/items\.length\s*>\s*0/);
    // Export must not have disabled prop passed when items empty
    expect(inbox).not.toMatch(/disabled=\{items\.length === 0\}/);
  });
});
