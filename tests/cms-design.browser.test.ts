import {chromium, expect} from '@playwright/test';
import {it} from 'vitest';

const base = process.env.CMS_TEST_URL;

it.skipIf(!base)('opens the branded workspace and keeps native CMS routes and the public site intact', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:950}});
    page.setDefaultTimeout(8000);
    await page.goto(`${base}/cms/index.html`);
    await page.getByRole('button',{name:'Enter Edit Mode'}).click();
    const workspace = page.getByRole('main',{name:'Διαχείριση περιεχομένου'});
    await expect(workspace).toBeVisible();
    await expect(workspace.getByRole('img',{name:'PPConsulting'})).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-pp-cms','');
    await expect(workspace.getByRole('link',{name:/Άρθρα/})).toHaveAttribute('href','#/collections/article/~');

    await page.setViewportSize({width:390,height:780});
    const columns = await workspace.locator('.cms-workspace-links').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(1);
    await expect(workspace.getByRole('link',{name:'Επεξεργασία αρχικής'})).toBeInViewport();

    await workspace.getByRole('link',{name:'Επεξεργασία αρχικής'}).click();
    await expect(page.getByRole('region',{name:'Ενότητες αρχικής'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Αποθήκευση',exact:true})).toBeVisible();

    await page.goto(`${base}/cms/index.html#/collections/page/~`);
    await expect(page.locator('#root table')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-pp-cms-view','collection');

    await page.goto(`${base}/el`);
    await expect(page.locator('html')).not.toHaveAttribute('data-pp-cms');
    await expect(page.locator('.light-split h1')).toContainText('Το επόμενο βήμα σας');
  } finally {
    await browser.close();
  }
}, 45000);
