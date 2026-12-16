import type { Db } from '../Db';

/** Row from ask_threads. */
export interface AskThreadRow {
  id: number;
  title: string | null;
  created_at: string;
}

/** Row from ask_messages. */
export interface AskMessageRow {
  id: number;
  thread_id: number;
  role: 'user' | 'assistant';
  text: string;
  citations: string | null;
  model_id: string | null;
  created_at: string;
}

/** CRUD for ask_threads and ask_messages (§10.6, §14.2). */
export const askRepo = {
  /** Creates a new thread and returns its id. */
  async createThread(db: Db, title?: string): Promise<number> {
    await db.run(
      `INSERT INTO ask_threads(title, created_at) VALUES (?, strftime('%Y-%m-%dT%H:%M:%f', 'now'))`,
      [title ?? null],
    );
    const row = await db.get<{ id: number }>(`SELECT last_insert_rowid() AS id`);
    return row!.id;
  },

  /** Saves one message to the thread. */
  async saveMessage(
    db: Db,
    threadId: number,
    role: 'user' | 'assistant',
    text: string,
    citations?: string,
    modelId?: string,
  ): Promise<void> {
    await db.run(
      `INSERT INTO ask_messages(thread_id, role, text, citations, model_id, created_at)
       VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%f', 'now'))`,
      [threadId, role, text, citations ?? null, modelId ?? null],
    );
  },

  /** Returns all messages in a thread, oldest first. */
  async listMessages(db: Db, threadId: number): Promise<AskMessageRow[]> {
    return db.all<AskMessageRow>(
      `SELECT id, thread_id, role, text, citations, model_id, created_at
       FROM ask_messages WHERE thread_id = ? ORDER BY id ASC`,
      [threadId],
    );
  },
};
