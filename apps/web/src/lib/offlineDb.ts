import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StickerId } from '@lovesync/shared';

export interface QueuedMessage {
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

export async function saveChatDraft(text: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  if (!text) await db.delete('drafts', 'chat');
  else await db.put('drafts', text, 'chat');
}

export async function loadChatDraft(): Promise<string> {
  const db = await getDb();
  if (!db) return '';
  return (await db.get('drafts', 'chat')) ?? '';
}

export async function enqueueOfflineMessage(msg: QueuedMessage): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put('queue', msg);
}

export async function listQueuedMessages(): Promise<QueuedMessage[]> {
  const db = await getDb();
  if (!db) return [];
  const all = await db.getAll('queue');
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeQueuedMessage(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete('queue', id);
}
