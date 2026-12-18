import {chromium, expect} from '@playwright/test';
import {it} from 'vitest';
import advisory from '../packages/design-system/themes/advisory.json';

const base = process.env.CMS_TEST_URL;

it.skipIf(!base)('searches Greek article titles and body text through the local Tina index', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage();
    await page.goto(`${base}/cms/index.html#/collections/article/~`);
    await page.getByRole('button',{name:'Enter Edit Mode'}).click();
    const search = page.getByPlaceholder('Search...',{exact:true});
    const article = 'epidotisi-eos-75-gia-proslipsi-prosopikoy-meso-dypa';

    for (const term of ['Επιδότηση', 'επιδοτηση', 'μοναδιαίου']) {
      await search.fill(term);
      const [response] = await Promise.all([
        page.waitForResponse(item => new URL(item.url()).pathname === '/v2/searchIndex'),
        search.press('Enter'),
      ]);
      expect(response.ok(), term).toBe(true);
      expect(await response.text(), term).toContain(article);
      await expect(page.getByRole('row',{name:new RegExp(article)})).toBeVisible();
    }
  } finally {
    await browser.close();
  }
}, 45000);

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

it.skipIf(!base)('shows seven core colours and keeps all theme values in the native save payload', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390,height:780}});
    page.setDefaultTimeout(8000);
    const mutations: {collection:string;relativePath:string;params:{theme:typeof advisory}}[] = [];
    await page.route(/\/graphql(?:\?|$)/, async route => {
      const request = route.request();
      const payload = request.method() === 'POST' ? request.postDataJSON() : undefined;
      if (payload?.query?.includes('updateDocument(')) {
        mutations.push(payload.variables);
        await route.fulfill({
          headers:{'access-control-allow-origin':new URL(base!).origin},
          json:{data:{updateDocument:{__typename:'Theme'}}},
        });
        return;
      }
      await route.continue();
    });
    await page.goto(`${base}/cms/index.html#/collections/edit/theme/advisory`);
    await page.getByRole('button',{name:'Enter Edit Mode'}).click();
    const palette = page.getByRole('region',{name:'Παλέτα'});
    const primary = palette.locator('[data-palette-group=primary] [data-palette-color]');
    const advanced = palette.locator('[data-palette-group=advanced] [data-palette-color]');
    await expect(primary).toHaveCount(7);
    expect(await primary.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-palette-color'))))
      .toEqual(['ink','accent','canvas','surfaceSoft','line','danger','positive']);
    await expect(advanced).toHaveCount(34);
    await expect(advanced.first()).toBeHidden();
    await palette.getByText('Προχωρημένα',{exact:true}).click();
    await expect(advanced.first()).toBeVisible();
    await palette.getByText('Προχωρημένα',{exact:true}).click();

    await palette.locator('[data-palette-color=line]').getByRole('button').click();
    await page.getByPlaceholder('#000000 or color name').fill('#c9dbe3');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await expect.poll(() => mutations.length).toBe(1);
    expect(mutations[0]).toMatchObject({collection:'theme',relativePath:'advisory.json'});
    const updated = mutations[0].params.theme;
    expect(updated.primitiveColors.line.toLowerCase()).toBe('#c9dbe3');
    expect({...updated,primitiveColors:{...updated.primitiveColors,line:advisory.primitiveColors.line}}).toEqual(advisory);
  } finally {
    await browser.close();
  }
}, 45000);
