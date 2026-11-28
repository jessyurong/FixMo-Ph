/**
 * App-level workspace isolation.
 *
 * Admin (and logged-out background jobs) see every record. Staff only see rows
 * stamped with their own `ownerSyncId`. This is UI/service-layer separation,
 * not database-level security — see SUPABASE_FULL_SYNC.md for details.
 */

import { localDb } from './local-db';
import { flushSyncOutbox, queueSyncRecord } from './sync-engine';
import { newSyncId } from './sync-id';
import type { CurrentUser } from './auth-context';
import type { SyncTableName } from './db-types';

/** `null` means unrestricted (admin). */
let scopeOwnerSyncId: string | null = null;

export function setDataScope(user: Pick<CurrentUser, 'role' | 'syncId'> | null): void {
  scopeOwnerSyncId =
    user && user.role !== 'admin' && user.syncId ? user.syncId : null;
}

export function getDataScopeOwnerSyncId(): string | null {
  return scopeOwnerSyncId;
}

export function isVisibleRecord(row: { ownerSyncId?: string } | null | undefined): boolean {
  if (!row) return false;
  if (scopeOwnerSyncId === null) return true;
  return row.ownerSyncId === scopeOwnerSyncId;
}

export function visibleRecords<T extends { ownerSyncId?: string }>(rows: T[]): T[] {
  if (scopeOwnerSyncId === null) return rows;
  return rows.filter((row) => row.ownerSyncId === scopeOwnerSyncId);
}

/** Guard service mutations against cross-workspace ids. */
export function assertVisibleRecord<T extends { ownerSyncId?: string } | null | undefined>(
  row: T,
  label = 'Record',
): asserts row is NonNullable<T> {
  if (!isVisibleRecord(row)) throw new Error(`${label} not found`);
}

/** Stamp new rows with the current staff owner. Admin rows stay unowned (= admin). */
export function withOwner<T extends Record<string, unknown>>(row: T): T {
  if (scopeOwnerSyncId && !row.ownerSyncId) {
    return { ...row, ownerSyncId: scopeOwnerSyncId } as T;
  }
  return row;
}

const OWNED_TABLES: SyncTableName[] = [
  'products',
  'services',
  'technicians',
  'transactions',
  'transactionItems',
  'preOrders',
  'cashDrawerEntries',
  'gcashDrawerEntries',
  'defectiveItems',
  'backjobs',
];

/** Ensure a user has a stable cloud id (older local users may not have one). */
export async function ensureUserSyncId(id: number): Promise<string | undefined> {
  const user = await localDb.users.get(id);
  if (!user) return undefined;
  if (user.syncId) return user.syncId;
  const syncId = newSyncId();
  await localDb.users.update(id, { syncId } as any);
  await queueSyncRecord('users', id, { flush: false });
  return syncId;
}

/**
 * One-time-ish (idempotent) backfill: records created before workspaces existed
 * all belong to the seeded admin. Never overwrites an existing owner.
 */
export async function ensureRecordOwnership(): Promise<void> {
  const admin = await localDb.users
    .filter((u) => u.role === 'admin')
    .first();
  if (!admin) return;
  const adminSyncId = admin.syncId || (await ensureUserSyncId(admin.id as number));
  if (!adminSyncId) return;

  let touched = 0;
  for (const table of OWNED_TABLES) {
    const rows = await (localDb as any)[table]
      .filter((row: { ownerSyncId?: string }) => !row.ownerSyncId)
      .toArray();
    for (const row of rows) {
      await (localDb as any)[table].update(row.id, { ownerSyncId: adminSyncId });
      await queueSyncRecord(table, row.id, { flush: false });
      touched += 1;
    }
  }
  if (touched > 0) void flushSyncOutbox();
}

/** Resolve an ownerSyncId to a display name; admin-owned rows show "Admin". */
export async function ownerNamesBySyncId(): Promise<Map<string, string>> {
  const users = await localDb.users.toArray();
  const map = new Map<string, string>();
  for (const user of users) {
    if (user.syncId) map.set(user.syncId, user.username || 'User');
  }
  return map;
}

export function ownerLabel(ownerSyncId?: string, names?: Map<string, string>): string {
  if (!ownerSyncId) return 'Admin';
  return names?.get(ownerSyncId) || 'User';
}
