import { randomInt, randomUUID } from 'node:crypto';
import { chromium, expect as browserExpect } from '@playwright/test';
import { expect, it } from 'vitest';

const base = process.env.NEWSLETTER_LOCAL_TEST_URL;
const localHosts = ['127.0.0.1', 'localhost', '[::1]'];

it.skipIf(!base)('completes the Greek newsletter flow on desktop and mobile using local email capture', async () => {
  expect(new URL(base!).hostname).toBe('127.0.0.1');
  const browser = await chromium.launch({ executablePath: process.env.NEWSLETTER_BROWSER_PATH });
  try {
    for (const width of [1440, 390]) {
      const email = `newsletter-${randomUUID()}@example.com`;
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
      const start = new Date();
      await page.clock.install({ time: start });
      await page.clock.pauseAt(new Date(start.getTime() + 1000));
      await page.goto(`${base}/el`);
      // Require the worker's local-only capture route before submitting a synthetic address.
      const inbox = await page.request.get(`${base}/api/local/emails`);
      expect(inbox.ok()).toBe(true);
      expect(Array.isArray((await inbox.json()).emails)).toBe(true);

      const footer = page.locator('footer');
      const panel = footer.getByRole('region', {name:'Ενημερώσεις για ΕΣΠΑ και την επιχείρησή σας'});
      const automatic = page.locator('[data-newsletter-dialog]');
      const emailField = panel.getByRole('textbox', { name: 'Email' });
      await browserExpect(panel).toBeVisible();
      await browserExpect(emailField).toBeVisible();
      const preview = footer.getByRole('button', {name:'Προεπισκόπηση modal newsletter'});
      await browserExpect(preview).toBeVisible();
      await page.clock.fastForward(25000);
      await browserExpect(automatic).toBeHidden();
      if (width === 390) {
        await page.evaluate(() => window.scrollBy(0, 300));
        await page.clock.runFor(250);
      } else {
        await page.mouse.move(20, 200);
      }
      await page.clock.fastForward(2500);
      await browserExpect(automatic).toBeHidden();
      await page.clock.fastForward(500);
      const heading = automatic.getByRole('heading');
      await browserExpect(heading).toBeFocused();
      await browserExpect(heading).toHaveCSS('outline-style', 'none');
      await page.keyboard.press('Escape');
      await browserExpect(automatic).toBeHidden();
      await page.clock.resume();
      if (width === 1440) {
        await preview.click();
        await browserExpect(automatic).toBeVisible();
        await page.keyboard.press('Escape');
        await browserExpect(preview).toBeFocused();
      }
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      const submit = panel.getByRole('button', { name: 'Εγγραφή στο newsletter', exact: true });
      await browserExpect(panel.getByRole('checkbox')).toHaveCount(0);
      await browserExpect(panel.getByRole('button', {name:'Προτιμήσεις απορρήτου'})).toHaveCount(0);
      await browserExpect(panel.locator('.newsletter-legal')).toHaveText('Με την εγγραφή σας, συμφωνείτε με τους Όρους Χρήσης και την Πολιτική Απορρήτου.');
      await browserExpect(panel.getByRole('link', {name:'Όρους Χρήσης'})).toHaveAttribute('href','/el/terms');
      await browserExpect(panel.getByRole('link', {name:'Πολιτική Απορρήτου'})).toHaveAttribute('href','/el/privacy');
      if(width===1440){
        const terms = await page.request.get(`${base}/el/terms`);
        expect(terms.ok()).toBe(true);
        expect(await terms.text()).toContain('Εγγραφή και ενημερώσεις');
      }
      const emailBounds = (await emailField.boundingBox())!;
      const submitBounds = (await submit.boundingBox())!;
      if (width === 390) {
        expect(submitBounds.y).toBeGreaterThanOrEqual(emailBounds.y + emailBounds.height);
      } else {
        expect(submitBounds.y).toBe(emailBounds.y);
        expect(submitBounds.height).toBe(emailBounds.height);
      }
      await emailField.fill(email);
      await submit.click();
      const validationMessage = panel.getByText('Συμπληρώστε έγκυρο email', { exact: false });
      await browserExpect(validationMessage).toBeVisible();
      await browserExpect(validationMessage).toHaveCSS('border-inline-start-width', '3px');
      await panel.getByRole('radio', { name: width === 390 ? 'Ιδιώτης' : 'Επιχείρηση' }).check();
      await emailField.fill('not-an-email');
      await submit.click();
      await browserExpect(validationMessage).toBeVisible();
      await browserExpect(emailField).toBeFocused();
      expect(await emailField.evaluate(input => (input as HTMLInputElement).validity.typeMismatch)).toBe(true);
      await emailField.fill(email);
      // Give each local run an independent simulated client for the Worker's IP rate limit.
      const clientIp = `198.18.${randomInt(256)}.${randomInt(1,255)}`;
      await page.route('**/api/newsletter/subscribe', route => route.continue({
        headers: {...route.request().headers(),'cf-connecting-ip':clientIp},
      }));
      await page.route('**/api/newsletter/subscribe', route => {
        expect(route.request().postDataJSON()).toMatchObject({email, consent:true});
        return route.fulfill({ status: 503 });
      }, { times: 1 });
      await submit.click();
      await browserExpect(panel.getByText('Δεν ολοκληρώθηκε το αίτημα', { exact: false })).toBeVisible();
      await browserExpect(emailField).toHaveValue(email);
      await submit.click();

      const receipt = panel.getByRole('group', { name: 'Ελέγξτε το email σας' });
      await browserExpect(receipt).toBeFocused();
      await browserExpect(submit).toBeHidden();
      await page.clock.fastForward(25000);
      await browserExpect(automatic).toBeHidden();
      await browserExpect(footer.getByRole('button', {name:'Προτιμήσεις απορρήτου'})).toBeVisible();

      let captured: { subject: string; html: string; text: string } | undefined;
      await expect.poll(async () => {
        const response = await page.request.get(`${base}/api/local/emails`);
        captured = (await response.json()).emails.find((message: { recipient: string }) => message.recipient === email);
        return captured?.subject;
      }).toContain('Επιβεβαιώστε την εγγραφή σας');
      const emailPage = await browser.newPage({ viewport: { width, height: 800 } });
      const emailPreview = `${base}/email-preview`;
      await emailPage.route(emailPreview, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: captured!.html }));
      await emailPage.goto(emailPreview);
      const logo = emailPage.getByRole('img', { name: 'PPConsulting' });
      await browserExpect(logo).toBeVisible();
      await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await browserExpect(emailPage.getByRole('heading', { name: 'Επιβεβαιώστε την εγγραφή σας' })).toBeVisible();
      const confirmLink = emailPage.getByRole('link', { name: 'Επιβεβαίωση εγγραφής' });
      await browserExpect(confirmLink).toHaveCSS('background-color', 'rgb(8, 115, 134)');
      const privacyLink = emailPage.getByRole('link', { name: 'Πολιτική Απορρήτου' });
      const unsubscribeLink = emailPage.getByRole('link', { name: 'Κατάργηση εγγραφής' });
      const links = await Promise.all([confirmLink, unsubscribeLink, privacyLink].map(async link => new URL((await link.getAttribute('href'))!)));
      expect(links.map(link => link.pathname)).toEqual(['/newsletter/confirm', '/newsletter/unsubscribe', '/el/privacy']);
      expect(links.every(link => localHosts.includes(link.hostname))).toBe(true);
      for (const link of links) expect(captured!.text).toContain(link.href);
      expect((await emailPage.request.get(links[2].href)).ok()).toBe(true);
      expect(await emailPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await emailPage.close();

      await page.goto(links[0].href);
      await page.getByRole('button', { name: 'Επιβεβαίωση εγγραφής' }).click();
      await browserExpect(page.getByRole('heading', { name: 'Η εγγραφή σας επιβεβαιώθηκε' })).toBeVisible();
      await page.goto(links[1].href);
      await browserExpect(page.getByRole('heading', { name: 'Κατάργηση εγγραφής' })).toBeVisible();
      await page.getByRole('button', { name: 'Κατάργηση εγγραφής' }).click();
      await browserExpect(page.getByRole('heading', { name: 'Η εγγραφή σας καταργήθηκε' })).toBeVisible();
      await page.goto(links[0].href);
      await page.getByRole('button', { name: 'Επιβεβαίωση εγγραφής' }).click();
      await browserExpect(page.getByRole('heading', { name: 'Ο σύνδεσμος δεν είναι έγκυρος ή έχει λήξει' })).toBeVisible();
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 90000);
