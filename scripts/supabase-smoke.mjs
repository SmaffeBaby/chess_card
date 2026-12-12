import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const env = Object.fromEntries(readFileSync(new URL('../infra/supabase/runtime/.env', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#') && l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const base = 'https://localhost:8443';
const adminHeaders = { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const email = `smoke-${randomUUID()}@example.com`;
const password = randomUUID() + 'aA1!';
let id;
try {
  const created = await fetch(`${base}/auth/v1/admin/users`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ email, password, email_confirm: true }) });
  assert.equal(created.status, 200, 'create temporary user');
  id = (await created.json()).id;
  const signedIn = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(signedIn.status, 200, 'sign in with publishable key');
  const { access_token } = await signedIn.json();
  const me = await fetch('https://localhost:3443/api/me', { headers: { Authorization: `Bearer ${access_token}` } });
  assert.equal(me.status, 200, 'Rust verifies Supabase JWT');
  assert.equal((await me.json()).sub, id);
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' };
  const profile = await fetch(`${base}/rest/v1/profiles?id=eq.${id}`, { method: 'PATCH', headers, body: JSON.stringify({ display_name: 'Smoke test' }) });
  assert.equal(profile.status, 204, 'own profile update via RLS');
  const forbidden = await fetch(`${base}/rest/v1/profiles`, { method: 'POST', headers, body: JSON.stringify({ id: randomUUID(), display_name: 'Forbidden' }) });
  assert.equal(forbidden.status, 403, 'foreign profile blocked by RLS');
  assert.equal((await fetch('https://localhost:3443/api/ready')).status, 200, 'SQLx database readiness');
  console.log('Supabase Auth, Rust JWT, PostgreSQL, profile RLS: OK');
} finally {
  if (id) {
    const deleted = await fetch(`${base}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: adminHeaders });
    assert.ok(deleted.ok, 'temporary user cleanup');
  }
}
