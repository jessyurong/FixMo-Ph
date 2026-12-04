/**
 * Vercel serverless session broker.
 *
 * The shop email/password live only in server-side env vars (no VITE_ prefix),
 * so they are never shipped to the browser. A device must present the shared
 * `SYNC_KEY` (entered once by an admin in Settings -> Cloud sync) before this
 * endpoint will exchange it for a short-lived Supabase session.
 *
 * Required server env vars:
 *   SUPABASE_URL, SUPABASE_ANON_KEY,
 *   SUPABASE_SHOP_EMAIL, SUPABASE_SHOP_PASSWORD,
 *   SYNC_KEY
 */

const crypto = require('node:crypto');

function timingSafeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedKey = process.env.SYNC_KEY || '';
  const providedKey = req.headers['x-sync-key'] || '';
  if (!expectedKey || !timingSafeEqual(providedKey, expectedKey)) {
    return res.status(401).json({ error: 'Invalid sync key' });
  }

  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  const email = process.env.SUPABASE_SHOP_EMAIL || '';
  const password = process.env.SUPABASE_SHOP_PASSWORD || '';

  if (!url || !anonKey || !email || !password) {
    return res.status(500).json({ error: 'Sync server is not configured' });
  }

  let upstream;
  try {
    upstream = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return res.status(502).json({ error: 'Could not reach Supabase' });
  }

  let data = {};
  try {
    data = await upstream.json();
  } catch {
    data = {};
  }

  if (!upstream.ok) {
    const message =
      data.error_description || data.msg || data.error || 'Shop sign-in failed';
    return res.status(upstream.status === 400 ? 401 : upstream.status).json({ error: message });
  }

  if (!data.access_token || !data.refresh_token) {
    return res.status(502).json({ error: 'Supabase returned an invalid session' });
  }

  return res.status(200).json({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at,
    token_type: data.token_type,
  });
};
