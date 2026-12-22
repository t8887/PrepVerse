import { buildPrompt } from '../prompt';
import type { NoteForPrompt } from '../retrieval';

const makeNote = (index: number, text = 'Some note text.'): NoteForPrompt => ({
  index,
  label: `03-NodeJS › 06-mnc-frequently-asked.md › Q${index}`,
  path: `03-NodeJS/06-mnc-frequently-asked.md`,
  anchor: `q${index}`,
  line: index * 10,
  text,
});

describe('buildPrompt', () => {
  it('system message contains rules 1-5 and no note text', () => {
    const { system } = buildPrompt('What is X?', [makeNote(1)]);
    expect(system).toContain('PrepVerse');
    expect(system).toContain('NOT_IN_NOTES');
    expect(system).not.toContain('Some note text.');
  });

  it('user message lists notes with 1-based [n] labels', () => {
    const notes = [makeNote(1, 'Event loop runs phases.'), makeNote(2, 'Promises use microtasks.')];
    const { user } = buildPrompt('Explain the event loop.', notes);
    expect(user).toContain('[1]');
    expect(user).toContain('[2]');
    expect(user).toContain('Event loop runs phases.');
    expect(user).toContain('Promises use microtasks.');
  });

  it('user message contains the question', () => {
    const { user } = buildPrompt('What is a closure?', [makeNote(1)]);
    expect(user).toContain('What is a closure?');
  });

  it('user note label includes path and heading', () => {
    const { user } = buildPrompt('Q?', [makeNote(1)]);
    expect(user).toContain('03-NodeJS');
    expect(user).toContain('mnc-frequently-asked');
  });

  it('generation request uses temperature 0.2 and maxNewTokens 220 (T11 task profile)', () => {
    const req = buildPrompt('Q?', [makeNote(1)]);
    expect(req.temperature).toBe(0.2);
    expect(req.maxNewTokens).toBe(220);
  });

  it('notes are ordered by their 1-based index in the user message', () => {
    const notes = [makeNote(2, 'Second.'), makeNote(1, 'First.')];
    const { user } = buildPrompt('Q?', notes);
    const pos1 = user.indexOf('[1]');
    const pos2 = user.indexOf('[2]');
    expect(pos1).toBeLessThan(pos2);
  });
});
