import type { Env } from './types';

export function contactRetentionCutoff(at: number, months: number) {
  // Keep the entire UTC anniversary day, clamping anniversaries to the end of shorter months.
  const yesterday = new Date(at);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const year = yesterday.getUTCFullYear();
  const month = yesterday.getUTCMonth();
  const day = yesterday.getUTCDate();
  const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const sourceMonth = month - months;
  const sourceMonthEnd = new Date(Date.UTC(year, sourceMonth + 1, 0)).getUTCDate();
  const lastExpiredDay = day === monthEnd ? sourceMonthEnd : Math.min(day, sourceMonthEnd);
  return Date.UTC(year, sourceMonth, lastExpiredDay + 1);
}

export async function purgeContactRequests(env: Env, at: number, months: number, limit: number) {
  const cutoff = contactRetentionCutoff(at, months);
  const expired = `SELECT id, request_key FROM inquiry INDEXED BY inquiry_retention_order
    WHERE created_at < ? ORDER BY created_at, id LIMIT ?`;
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM email_job WHERE kind = 'inquiry' AND dedupe_key IN (
      SELECT 'inquiry:' || request_key FROM (${expired})
    )`).bind(cutoff, limit),
    env.DB.prepare(`DELETE FROM inquiry WHERE id IN (
      SELECT id FROM (${expired})
    )`).bind(cutoff, limit),
  ]);
}
