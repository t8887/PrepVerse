import type { Db } from '../Db';

/** Row from the inbox table. */
export interface InboxRow {
  id: number;
  text: string;
  subject: string;
  created_at: number;
}

/** CRUD for the inbox table (§12 share-to-inbox). */
export const inboxRepo = {
  /** Saves a shared text item. Subject is the page title or empty string. */
  async add(db: Db, text: string, subject: string): Promise<void> {
    await db.run(
      `INSERT INTO inbox(text, subject) VALUES (?, ?)`,
      [text, subject],
    );
  },

  /** Returns all items, newest first. */
  async list(db: Db): Promise<InboxRow[]> {
    return db.all<InboxRow>(
      `SELECT id, text, subject, created_at FROM inbox ORDER BY id DESC`,
    );
  },

  /** Deletes an item by id. */
  async remove(db: Db, id: number): Promise<void> {
    await db.run(`DELETE FROM inbox WHERE id = ?`, [id]);
  },

  /** Formats items as a markdown document for sharing. Pure — no DB access. */
  exportMarkdown(items: InboxRow[]): string {
    if (items.length === 0) return '# PrepVerse Inbox\n\n*(empty)*\n';
    const lines = ['# PrepVerse Inbox', ''];
    for (const item of items) {
      const date = new Date(item.created_at * 1000).toISOString().slice(0, 16).replace('T', ' ');
      if (item.subject) lines.push(`## ${item.subject}`);
      lines.push(`> ${date}`);
      lines.push('');
      lines.push(item.text);
      lines.push('');
      lines.push('---');
      lines.push('');
    }
    return lines.join('\n');
  },
};
