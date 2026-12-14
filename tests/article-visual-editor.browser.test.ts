import {chromium, expect} from '@playwright/test';
import {it} from 'vitest';

const base = process.env.CMS_TEST_URL;

it.skipIf(!base)('previews unsaved article edits and focuses their native CMS fields', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440, height:950}});
    const url = `${base}/cms/index.html#/collections/edit/article/a-good-start`;
    await page.goto(url);
    await page.getByRole('button', {name:'Enter Edit Mode'}).click();
    const title = page.locator('input[name=title]');
    const original = await title.inputValue();
    await page.getByRole('button', {name:'Οπτική επεξεργασία'}).click();
    const iframe = page.locator('iframe[title="Προεπισκόπηση άρθρου"]');
    const preview = iframe.contentFrame();
    await expect(preview.locator('h1')).toHaveText(original);
    await expect(preview.locator('.interior-detail-photo img')).toBeVisible();
    await expect(preview.locator('.interior-detail-photo img')).toHaveCSS('object-fit', 'cover');
    await page.locator('select[name=imagePosition]').selectOption('left center');
    await expect(preview.locator('.interior-detail-photo img')).toHaveCSS('object-position', '0% 50%');

    await title.fill('Δοκιμή ζωντανής προεπισκόπησης');
    await expect(preview.locator('h1')).toHaveText('Δοκιμή ζωντανής προεπισκόπησης');
    await preview.locator('h1').click();
    await expect(title).toBeFocused();

    const prose = page.locator('[data-article-editor-field=body] [contenteditable=true]');
    await preview.locator('.prose').click();
    await expect(prose).toBeFocused();
    await prose.fill('Προσωρινή παράγραφος.');
    await expect(preview.locator('.prose')).toHaveText('Προσωρινή παράγραφος.');

    await page.getByRole('button', {name:'Κινητό', exact:true}).click();
    await expect(iframe).toHaveCSS('width', '390px');
    await page.setViewportSize({width:390, height:780});
    await expect(iframe).toBeVisible();
    await page.getByRole('button', {name:'Κλείσιμο', exact:true}).click();
    await expect(iframe).toHaveCount(0);
    await expect(title).toHaveValue('Δοκιμή ζωντανής προεπισκόπησης');

    const fresh = await browser.newPage();
    await fresh.goto(url);
    await fresh.getByRole('button', {name:'Enter Edit Mode'}).click();
    await expect(fresh.locator('input[name=title]')).toHaveValue(original);
  } finally {
    await browser.close();
  }
}, 45000);
