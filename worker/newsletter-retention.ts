import type { Env } from './types';
import { newsletterAddressKey } from './security';

export const confirmationLifetime = 48 * 60 * 60 * 1000;

function retentionExpiry(timestamp: number) {
  const date = new Date(timestamp);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return date.getTime();
}

export async function maintainNewsletterRetention(env: Env, at: number) {
  await env.DB.prepare(`DELETE FROM subscriber WHERE id IN (
    SELECT id FROM subscriber WHERE status='pending' AND last_requested_at<=? ORDER BY last_requested_at,id LIMIT 100
  )`).bind(at - confirmationLifetime).run();

  const inactive = await env.DB.prepare(`SELECT id, generation, email_key, COALESCE(deactivated_at, (
    SELECT MAX(created_at) FROM consent_record WHERE subscriber_id=subscriber.id AND action='withdrawn'
  ), ?) AS deactivated_at FROM subscriber WHERE status IN ('unsubscribed','suppressed')
    ORDER BY COALESCE(subscriber.deactivated_at,last_requested_at),id LIMIT 1`)
    .bind(at).first<{id:string; generation:number; email_key:string; deactivated_at:number}>();
  if (!inactive) return;

  const key = await newsletterAddressKey(env, inactive.email_key);
  const expiry = retentionExpiry(inactive.deactivated_at);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO newsletter_retention(address_key,status,requested_at,confirmed_at,deactivated_at,consent_version,expires_at)
      SELECT ?,status,last_requested_at,confirmed_at,?,consent_version,? FROM subscriber
      WHERE id=? AND generation=? AND status IN ('unsubscribed','suppressed') AND ?>?
      ON CONFLICT(address_key) DO UPDATE SET status=excluded.status, requested_at=excluded.requested_at,
        confirmed_at=excluded.confirmed_at, deactivated_at=excluded.deactivated_at,
        consent_version=excluded.consent_version, expires_at=excluded.expires_at
      WHERE newsletter_retention.deactivated_at<=excluded.deactivated_at`)
      .bind(key, inactive.deactivated_at, expiry, inactive.id, inactive.generation, expiry, at),
    env.DB.prepare(`DELETE FROM subscriber WHERE id=? AND generation=? AND status IN ('unsubscribed','suppressed')`)
      .bind(inactive.id, inactive.generation),
  ]);
}

export async function purgeNewsletterRetention(env: Env, at: number) {
  await env.DB.prepare(`DELETE FROM newsletter_retention WHERE address_key IN (
    SELECT address_key FROM newsletter_retention WHERE expires_at<=? ORDER BY expires_at,address_key LIMIT 100
  )`).bind(at).run();
}
