import { clearLogs, log, recentLogs } from '../log';

describe('log', () => {
  beforeEach(clearLogs);

  it('records event codes with numeric fields', () => {
    log('index.done', { files: 141, ok: true });
    expect(recentLogs()).toHaveLength(1);
    expect(recentLogs()[0]).toMatchObject({
      event: 'index.done',
      fields: { files: 141, ok: true },
    });
  });

  it('keeps only the newest 200 lines', () => {
    for (let i = 0; i < 250; i++) log('tick', { i });
    expect(recentLogs()).toHaveLength(200);
    expect(recentLogs()[0]!.fields.i).toBe(50);
  });

  it('replaces event names that could carry free text', () => {
    log('Some note text: What is a closure?');
    expect(recentLogs()[0]!.event).toBe('invalid-event');
  });
});
