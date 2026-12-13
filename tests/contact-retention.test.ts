import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { expect, it } from 'vitest';
import { contactRetentionCutoff, purgeContactRequests } from '../worker/contact-retention';
import type { Env } from '../worker/types';

it('keeps the anniversary day and clamps it in short months', () => {
  expect(contactRetentionCutoff(Date.UTC(2026, 8, 30), 6)).toBe(Date.UTC(2026, 2, 30));
  expect(contactRetentionCutoff(Date.UTC(2026, 9, 1), 6)).toBe(Date.UTC(2026, 3, 1));
  expect(contactRetentionCutoff(Date.UTC(2026, 6, 31), 6)).toBe(Date.UTC(2026, 0, 31));
  expect(contactRetentionCutoff(Date.UTC(2026, 7, 1), 6)).toBe(Date.UTC(2026, 1, 1));
});

it('purges expired enquiries and their queued copies in bounded batches', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const migration = '0008_contact_retention.sql';
    for (const file of readdirSync('migrations').filter(name => name.endsWith('.sql') && name < migration).sort()) {
      db.exec(readFileSync(`migrations/${file}`, 'utf8'));
    }
    const inquiry = db.prepare(`INSERT INTO inquiry(id,request_key,name,email,message,privacy_version,created_at)
      VALUES(?,?,'Synthetic','visitor@example.com','Test enquiry','test',?)`);
    const notification = db.prepare(`INSERT INTO email_job(id,dedupe_key,kind,payload_json,available_at,created_at)
      VALUES(?,?,?,'{}',0,0)`);
    const at = Date.UTC(2026, 9, 1);
    const boundary = Date.UTC(2025, 9, 1);
    for (const [id, createdAt] of [['oldest', boundary - 2], ['expired', boundary - 1], ['current', boundary]] as const) {
      inquiry.run(id, id, createdAt);
      notification.run(id, `inquiry:${id}`, 'inquiry');
    }
    notification.run('newsletter', 'newsletter:test', 'confirmation');
    db.exec(`INSERT INTO email_capture VALUES ('capture','oldest','operator@example.com','Test','Test','Test',0)`);
    db.exec(readFileSync(`migrations/${migration}`, 'utf8'));

    const bind = (sql: string, args: SQLInputValue[]) => ({run: () => db.prepare(sql).run(...args)});
    const prepare = (sql: string) => ({bind: (...args: SQLInputValue[]) => bind(sql, args)});
    const env = {DB: {prepare, batch: async (statements: ReturnType<typeof bind>[]) => {
      db.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }}} as unknown as Env;
    db.exec("CREATE TABLE retained_reference (id TEXT REFERENCES inquiry(id)); INSERT INTO retained_reference VALUES ('oldest');");
    await expect(purgeContactRequests(env, at, 12, 1)).rejects.toThrow('FOREIGN KEY');
    expect(db.prepare("SELECT id FROM email_job WHERE id='oldest'").get()?.id).toBe('oldest');
    expect(db.prepare('SELECT id FROM email_capture').get()?.id).toBe('capture');
    db.exec('DELETE FROM retained_reference');
    await purgeContactRequests(env, at, 12, 1);
    expect(db.prepare('SELECT id FROM inquiry ORDER BY id').all().map(row => row.id)).toEqual(['current', 'expired']);
    expect(db.prepare('SELECT id FROM email_capture').all()).toEqual([]);
    await purgeContactRequests(env, at, 12, 100);
    expect(db.prepare('SELECT id FROM inquiry').all().map(row => row.id)).toEqual(['current']);
    expect(db.prepare('SELECT id FROM email_job ORDER BY id').all().map(row => row.id)).toEqual(['current', 'newsletter']);
  } finally {
    db.close();
  }
});
