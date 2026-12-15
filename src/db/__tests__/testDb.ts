import { migrate } from '../migrate';
import { openNodeDb, type NodeDb } from '../nodeDb';

/** A fresh in-memory database with every migration applied. */
export async function openMigratedDb(): Promise<NodeDb> {
  const db = await openNodeDb();
  await migrate(db);
  return db;
}
