import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StickerId } from '@lovesync/shared';

export interface QueuedMessage {
  owner?: string;
  id: string;
  text?: string;
  stickerId?: StickerId;
  replyToId?: string;
  createdAt: string;
}

interface LoveSyncDB extends DBSchema {
  drafts: {
    key: string;
    value: string;
  };
  queue: {
    key: string;
    value: QueuedMessage;
  };
}

let dbPromise: Promise<IDBPDatabase<LoveSyncDB>> | null = null;

function getDb() {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<LoveSyncDB>('lovesync-local', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export async function saveChatDraft(text: string, owner: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  if (!text) await db.delete('drafts', owner);
  else await db.put('drafts', text, owner);
}

export async function loadChatDraft(owner: string): Promise<string> {
  const db = await getDb();
  if (!db) return '';
  return (await db.get('drafts', owner)) ?? '';
}

export async function enqueueOfflineMessage(msg: QueuedMessage): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put('queue', msg);
}

export async function listQueuedMessages(owner:string): Promise<QueuedMessage[]> {
  const db = await getDb();
  if (!db) return [];
  const all = await db.getAll('queue');
  return all.filter(item=>item.owner===owner).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeQueuedMessage(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete('queue', id);
}
