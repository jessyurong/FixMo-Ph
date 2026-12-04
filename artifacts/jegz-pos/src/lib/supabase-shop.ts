/**
 * Shared authenticated Supabase client for shop-side writes.
 *
 * The shop login is no longer embedded in the client bundle. Instead, the app
 * asks a same-origin server endpoint (`/api/shop-session`) to exchange the
 * admin-managed sync key for a Supabase session. The password stays on the
 * server; the browser only receives short-lived tokens.
 *
 * The public tracking page uses an anonymous client; the POS uses one shared
 * shop session so token refresh is not raced between modules.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from './tracking-config';
import { getSyncKey } from './sync-key';

const AUTH_FAILURE_BACKOFF_MS = 30_000;
const SHOP_SESSION_ENDPOINT = '/api/shop-session';

let shopClient: SupabaseClient | null = null;
let lastAuthFailureAt = 0;
let lastAuthSuccessAt = 0;
let lastAuthError = '';

function getShopClient(): SupabaseClient {
  if (!shopClient) {
    shopClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'fixmo-tracking-shop-auth',
      },
    });
  }
  return shopClient;
}

interface ShopSessionTokens {
  access_token: string;
  refresh_token: string;
}

async function requestShopSession(syncKey: string): Promise<ShopSessionTokens> {
  let response: Response;
  try {
    response = await fetch(SHOP_SESSION_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sync-key': syncKey,
      },
    });
  } catch {
    throw new Error('Could not reach the sync server. Check your connection.');
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message =
      typeof body?.error === 'string' ? body.error : `Sync server returned ${response.status}`;
    throw new Error(message);
  }

  if (typeof body?.access_token !== 'string' || typeof body?.refresh_token !== 'string') {
    throw new Error('Sync server returned an invalid session.');
  }

  return {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
  };
}

/** Use the persisted shop session, or trade the sync key for a fresh one. */
export async function getAuthenticatedShopClient(force = false): Promise<SupabaseClient> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured');
  }

  if (!force && lastAuthFailureAt && Date.now() - lastAuthFailureAt < AUTH_FAILURE_BACKOFF_MS) {
    throw new Error(lastAuthError || 'Shop authentication is temporarily paused');
  }

  const client = getShopClient();
  const { data, error } = await client.auth.getSession();
  if (error) {
    lastAuthFailureAt = Date.now();
    lastAuthError = error.message;
    throw error;
  }
  if (data.session) {
    lastAuthSuccessAt = Date.now();
    return client;
  }

  const syncKey = await getSyncKey();
  if (!syncKey) {
    const missing =
      'Sync key is not set on this device. An admin can add it in Settings → Cloud sync.';
    lastAuthFailureAt = Date.now();
    lastAuthError = missing;
    throw new Error(missing);
  }

  try {
    const tokens = await requestShopSession(syncKey);
    const { error: sessionError } = await client.auth.setSession(tokens);
    if (sessionError) throw sessionError;
    lastAuthFailureAt = 0;
    lastAuthSuccessAt = Date.now();
    lastAuthError = '';
    return client;
  } catch (sessionError) {
    lastAuthFailureAt = Date.now();
    lastAuthError = supabaseErrorMessage(sessionError);
    throw sessionError;
  }
}

/** Drop the cached session so the next sync exchanges the sync key again. */
export async function resetShopSession(): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const client = getShopClient();
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // Best-effort; a stale session will be replaced on the next sign-in.
    }
  }
  lastAuthFailureAt = 0;
  lastAuthError = '';
}

export interface ShopAuthSnapshot {
  configured: boolean;
  hasCredentials: boolean;
  lastError: string | null;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
}

/** Last known shop-login state for the Settings diagnostics card. */
export async function getShopAuthSnapshot(): Promise<ShopAuthSnapshot> {
  const syncKey = await getSyncKey();
  return {
    configured: isSupabaseConfigured(),
    hasCredentials: Boolean(syncKey),
    lastError: lastAuthError || null,
    lastFailureAt: lastAuthFailureAt ? new Date(lastAuthFailureAt).toISOString() : null,
    lastSuccessAt: lastAuthSuccessAt ? new Date(lastAuthSuccessAt).toISOString() : null,
  };
}

export function supabaseErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const parts = [record.message, record.details, record.hint, record.code]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0);
    if (parts.length > 0) return parts.join(' — ');
    try {
      return JSON.stringify(error);
    } catch {
      // Fall through to the generic string conversion.
    }
  }
  return String(error || 'Unknown sync error');
}
