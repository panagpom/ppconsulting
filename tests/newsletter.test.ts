import { expect, it } from 'vitest';
import { tokenPage } from '../worker/pages';

it('renders Greek confirmation and unsubscribe pages that require an explicit submission', async () => {
  for (const [kind, label] of [['confirm', 'Επιβεβαίωση εγγραφής'], ['unsubscribe', 'Κατάργηση εγγραφής']] as const) {
    const response = tokenPage(kind, 'some-token');
    const html = await response.text();
    expect(html).toContain('<html lang="el">');
    expect(html).toContain(label);
    expect(html).toContain(`method="post" action="/api/newsletter/${kind}"`);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Referrer-Policy')).toBe('strict-origin');
  }
});

it('shows a Greek recovery page for a missing newsletter link', async () => {
  const response = tokenPage('confirm', '');
  expect(response.status).toBe(400);
  const html = await response.text();
  expect(html).toContain('Ο σύνδεσμος δεν είναι έγκυρος ή έχει λήξει');
  expect(html).toContain('href="/el"');
  expect(html).not.toContain('<form');
});
