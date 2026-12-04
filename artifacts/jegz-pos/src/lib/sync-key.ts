/**
 * Device-local shop sync key.
 *
 * The key is entered by an admin on each device and never shipped in the public
 * bundle. It is exchanged at `/api/shop-session` for a Supabase session, so the
 * actual shop password stays on the server.
 */

import { localDb } from './local-db';

export const SYNC_KEY_META = 'sync.shopKey';

export async function getSyncKey(): Promise<string> {
  const row = await localDb.meta.get(SYNC_KEY_META);
  return typeof row?.value === 'string' ? row.value.trim() : '';
}

export async function setSyncKey(value: string): Promise<void> {
  const now = new Date().toISOString();
  await localDb.meta.put({
    key: SYNC_KEY_META,
    value: value.trim(),
    createdAt: now,
    updatedAt: now,
  });
}

export async function clearSyncKey(): Promise<void> {
  await localDb.meta.delete(SYNC_KEY_META);
}

export async function hasSyncKey(): Promise<boolean> {
  return Boolean(await getSyncKey());
}
