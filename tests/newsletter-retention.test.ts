import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { maintainNewsletterRetention, purgeNewsletterRetention, confirmationLifetime } from '../worker/newsletter-retention';
import { recordSubscription } from '../worker/newsletter';
import { newsletterAddressKey } from '../worker/security';
import type { Env } from '../worker/types';

vi.mock('../worker/deployment', () => ({ newsletterRetentionEnabled: true, newsletterCommissioning: false }));

it('expires pending signups, removes identifying details on withdrawal, and enforces retained suppression', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const migrations = readdirSync('migrations').filter(name => name.endsWith('.sql')).sort();
    const retentionMigration = '0007_newsletter_retention.sql';
    expect(migrations).toContain(retentionMigration);
    for (const migration of migrations.filter(name => name < retentionMigration)) {
      db.exec(readFileSync(`migrations/${migration}`, 'utf8'));
    }
    db.exec(`INSERT INTO subscriber (id,email,email_key,status,created_at,last_requested_at,consent_version)
      VALUES ('legacy','legacy@example.com','legacy@example.com','unsubscribed',1,1,'informational-v1');
      INSERT INTO consent_record VALUES ('legacy-withdrawal','legacy','withdrawn','informational-v1',2,'unsubscribe');`);
    db.exec(readFileSync(`migrations/${retentionMigration}`, 'utf8'));
    expect(db.prepare("SELECT deactivated_at FROM subscriber WHERE id='legacy'").get()?.deactivated_at).toBe(2);
    const prepare = (sql: string, args: SQLInputValue[] = []) => ({
      bind: (...values: SQLInputValue[]) => prepare(sql, values),
      first: async () => db.prepare(sql).get(...args) ?? null,
      run: async () => db.prepare(sql).run(...args),
    });
    const env = { ENVIRONMENT: 'local', DB: {
      prepare,
      batch: async (statements: ReturnType<typeof prepare>[]) => {
        db.exec('BEGIN');
        try {
          const results = [];
          for (const statement of statements) results.push(await statement.run());
          db.exec('COMMIT');
          return results;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
    } } as unknown as Env;
    const now = Date.now();
    const seed = db.prepare(`INSERT INTO subscriber (id,email,email_key,name,status,created_at,last_requested_at,consent_version,deactivated_at)
      VALUES (?, ?, ?, 'Synthetic subscriber', ?, ?, ?, 'newsletter-v1', ?)`);
    for (const [id, status, requested, deactivated] of [
      ['expired', 'pending', now - confirmationLifetime, null],
      ['fresh', 'pending', now - confirmationLifetime + 1, null],
      ['active', 'active', 1, null],
      ['withdrawn', 'unsubscribed', 1, now - 1000],
      ['blocked', 'suppressed', 1, now],
    ] as const) seed.run(id, `${id}@example.com`, `${id}@example.com`, status, requested, requested, deactivated);
    db.exec(`INSERT INTO email_job(id,dedupe_key,kind,subscriber_id,payload_json,available_at,created_at,provider_message_id)
      VALUES ('job','key','confirmation','withdrawn','{}',1,1,'provider');
      INSERT INTO email_event VALUES ('event','provider','Delivery',1);`);

    await maintainNewsletterRetention(env, now);
    await maintainNewsletterRetention(env, now);
    await maintainNewsletterRetention(env, now);
    expect(db.prepare('SELECT id FROM subscriber ORDER BY id').all().map(row => row.id)).toEqual(['active', 'fresh']);
    expect(db.prepare('SELECT id FROM email_job').all()).toEqual([]);
    expect(db.prepare('SELECT id FROM email_event').all()).toEqual([]);
    const retained = db.prepare('SELECT address_key,status,expires_at FROM newsletter_retention ORDER BY status').all();
    expect(retained.map(row => row.status)).toEqual(['suppressed', 'unsubscribed']);
    expect(retained[0].address_key).toBe(await newsletterAddressKey(env, 'blocked@example.com'));

    for (const id of ['blocked', 'withdrawn']) {
      await recordSubscription(env, {
        requestKey: crypto.randomUUID(), email: `${id}@example.com`, consent: true, interest: 'updates', subscriberType: 'business',
      });
    }
    expect(db.prepare("SELECT email FROM subscriber WHERE email IN ('blocked@example.com','withdrawn@example.com')").all().map(row => row.email))
      .toEqual(['withdrawn@example.com']);

    await purgeNewsletterRetention(env, Number(retained[1].expires_at));
    expect(db.prepare('SELECT status FROM newsletter_retention').all().map(row => row.status)).toEqual(['suppressed']);
    await purgeNewsletterRetention(env, Number(retained[0].expires_at));
    expect(db.prepare('SELECT status FROM newsletter_retention').all()).toEqual([]);
  } finally { db.close(); }
});
