import {chromium, expect} from '@playwright/test';
import {it} from 'vitest';

const base = process.env.CMS_TEST_URL;

it.skipIf(!base)('opens Greek section panels and previews content and appearance from the same form', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440, height:950}});
    page.setDefaultTimeout(8000);
    const url = `${base}/cms/index.html#/collections/edit/page/home`;
    await page.goto(url);
    await page.getByRole('button', {name:'Enter Edit Mode'}).click();
    const list = page.getByRole('region', {name:'Ενότητες αρχικής'});
    await expect(list.locator('.home-section-row > span:first-child')).toHaveText([
      'Εισαγωγή','Υπηρεσίες','Ποιοι είμαστε','Η εμπειρία μας','Άρθρα','Επικοινωνία','Η οπτική μας','Ο τρόπος μας','Συχνές ερωτήσεις',
    ]);
    await expect(page.getByRole('button',{name:'Section content',exact:true})).toHaveCount(0);
    async function section(id: string, pane: 'Περιεχόμενο' | 'Εμφάνιση') {
      const card = list.locator(`[data-section-id=${id}]`);
      const row = card.locator('.home-section-row');
      if (await row.getAttribute('aria-expanded') !== 'true') await row.click();
      await card.getByRole('button',{name:pane,exact:true}).click();
      return card;
    }
    const open = page.getByRole('button', {name:'Οπτική επεξεργασία αρχικής'});
    await open.click();

    const iframe = page.locator('iframe[title="Προεπισκόπηση αρχικής"]');
    const preview = iframe.contentFrame();
    const heading = preview.locator('.light-split h1');
    await expect(heading).toContainText('Το επόμενο βήμα σας,');
    await expect(preview.locator('.light-split .pp-growth-chart')).toBeVisible();
    await heading.click();
    const heroSettings = list.locator('[data-section-id=hero]');
    await expect(heroSettings.getByRole('button',{name:'Περιεχόμενο',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(heroSettings.getByRole('button',{name:'Εμφάνιση',exact:true})).toBeVisible();
    const title = heroSettings.locator('textarea[name$=".title"]');
    const original = await title.inputValue();
    await title.fill('Προσωρινός τίτλος\nΔεύτερη γραμμή');
    await expect(heading.locator('em')).toHaveText('Δεύτερη γραμμή');

    await section('hero','Εμφάνιση');
    const surface = heroSettings.getByRole('combobox',{name:'Επιφάνεια φόντου'});
    const layout = heroSettings.getByRole('combobox',{name:'Διάταξη'});
    const heroBand = preview.locator('[data-page-section=hero]');
    await surface.selectOption('accent');
    await expect(heroBand).toHaveAttribute('style', /--section-background-surface: var\(--color-notice-surface\)/);
    await layout.selectOption('editorial');
    await expect(heroBand.locator('.ds-hero--editorial h1 em')).toHaveText('Δεύτερη γραμμή');
    await expect(heroBand.locator('.light-split')).toHaveCount(0);
    await layout.selectOption('default');
    await expect(heroBand.locator('.hero > .wrap > h1')).toContainText('Προσωρινός τίτλος');
    await layout.selectOption('split');
    await surface.selectOption('default');
    await expect(heading.locator('em')).toHaveText('Δεύτερη γραμμή');
    await expect.poll(() => heroBand.evaluate(node => (node as HTMLElement).style.getPropertyValue('--section-background-surface'))).toBe('');

    const peopleSettings = await section('people','Εμφάνιση');
    const peopleBand = preview.locator('[data-page-section=people]');
    const initialSurface = await peopleBand.evaluate(node => getComputedStyle(node).backgroundColor);
    await peopleSettings.getByRole('combobox',{name:'Επιφάνεια φόντου'}).selectOption('default');
    await expect.poll(() => peopleBand.evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe(initialSurface);
    await peopleSettings.getByRole('combobox',{name:'Διάταξη'}).selectOption('reversed');
    await expect(peopleBand.locator('.media-text')).toHaveClass(/media-text-reversed/);
    await peopleSettings.getByRole('checkbox', {name:'Εμφάνιση ενότητας'}).uncheck();
    await expect(peopleBand).toHaveCount(0);
    await peopleSettings.getByRole('checkbox', {name:'Εμφάνιση ενότητας'}).check();
    await peopleSettings.getByRole('button', {name:'Μετακίνηση πάνω'}).click();
    await expect(preview.locator('[data-page-section=hero] + [data-page-section=people]')).toBeVisible();
    await peopleSettings.getByRole('button', {name:'Μετακίνηση κάτω'}).click();

    const copy = preview.locator('.media-text-copy .prose');
    await copy.click();
    await peopleSettings.locator('[data-home-field$=".body"] [contenteditable=true]').fill('Προσωρινό κείμενο.');
    await expect(copy).toHaveText('Προσωρινό κείμενο.');

    await preview.locator('.light-closing .ds-action').click();
    const closingSettings = list.locator('[data-section-id=closing]');
    await closingSettings.locator('input[name$=".link.label"]').fill('Στείλτε μας μήνυμα');
    await expect(preview.locator('.light-closing .ds-action')).toContainText('Στείλτε μας μήνυμα');
    const destination = closingSettings.locator('input[name$=".link.href"]');
    await expect(destination).toHaveValue('/contact');
    await destination.fill('/about');
    await expect(preview.locator('.light-closing .ds-action')).toHaveAttribute('title', '/about');

    await preview.locator('.light-split-panels figure').first().click();
    await expect(heroSettings.getByRole('button',{name:'Εμφάνιση',exact:true})).toHaveAttribute('aria-pressed','true');
    await heroSettings.locator('[data-home-field$=".appearance.backgroundImage"] img').click();
    await page.getByText('advisory-perspective.webp', {exact:true}).click();
    await page.getByRole('button', {name:'Insert', exact:true}).click();
    await expect(preview.locator('.light-split-panels figure img').first())
      .toHaveAttribute('src', /\/uploads\/advisory-perspective\.webp$/);
    await preview.locator('.media-text > figure').click();
    await expect(peopleSettings.locator('[data-section-media=people]')).toBeVisible();
    await peopleSettings.locator('input[name$=".image.alt"]').fill('Νέα περιγραφή φωτογραφίας');
    await expect(peopleBand.locator('.media-text figure img')).toHaveAttribute('alt','Νέα περιγραφή φωτογραφίας');

    await section('closing','Εμφάνιση');
    await closingSettings.getByText('Προχωρημένες ρυθμίσεις εμφάνισης', {exact:true}).click();
    const photo = preview.locator('[data-page-section=closing] .section-background');
    await expect(photo).toBeVisible();
    await closingSettings.locator('input[name$=".appearance.imageOpacity"]').fill('0.4');
    await expect(preview.locator('[data-page-section=closing]')).toHaveAttribute('style', /--section-background-opacity: 0\.4/);
    await closingSettings.locator('select[name$=".appearance.imagePosition"]').selectOption('top');
    await expect(photo.locator('img')).toHaveCSS('object-position','50% 0%');
    await closingSettings.locator('input[name$=".appearance.imageEnabled"]').uncheck();
    await expect(photo).toBeHidden();
    await closingSettings.locator('input[name$=".appearance.imageEnabled"]').check();
    await expect(photo).toBeVisible();

    await page.getByText('Στοιχεία σελίδας και SEO',{exact:true}).click();
    await page.locator('input[name="meta.title"]').fill('Νέος τίτλος SEO');
    await page.locator('[data-home-page-details] > summary').click();
    await expect(page.locator('[data-home-page-details]')).toContainText('Νέος τίτλος SEO');

    const faqSettings = await section('questions','Εμφάνιση');
    await faqSettings.getByRole('checkbox', {name:'Εμφάνιση ενότητας'}).check();
    const faq = preview.locator('[data-page-section=questions]');
    await expect(faq.locator('.ds-faq details')).toHaveCount(4);
    await section('questions','Περιεχόμενο');
    await faqSettings.getByRole('button', {name:'Προσθήκη στοιχείου'}).click();
    await expect(faq.locator('.ds-faq details')).toHaveCount(5);
    await expect(faq.locator('.ds-faq details').last()).toContainText('Νέα ερώτηση');

    await section('hero','Περιεχόμενο');
    await list.getByRole('combobox', {name:/^Προσθήκη ενότητας/}).selectOption('rich-text');
    const newSettings = list.locator('[data-section-id^=section_]');
    await newSettings.getByRole('button',{name:'Εμφάνιση',exact:true}).click();
    await newSettings.getByRole('checkbox', {name:'Εμφάνιση ενότητας'}).check();
    const newSection = preview.locator('[data-page-section^=section_]');
    await expect(newSection.locator('h2')).toHaveText('Νέα ενότητα');
    await newSettings.getByRole('button', {name:'Αφαίρεση ενότητας'}).click();
    await newSettings.getByRole('button', {name:'Επιβεβαίωση'}).click();
    await expect(newSection).toHaveCount(0);

    await page.getByRole('button', {name:'Κινητό', exact:true}).click();
    await expect(iframe).toHaveCSS('width','390px');
    await page.setViewportSize({width:390, height:780});
    await expect(iframe).toBeVisible();
    await section('hero','Εμφάνιση');
    await layout.selectOption('editorial');
    await expect(heroBand.locator('.ds-hero--editorial h1 em')).toHaveText('Δεύτερη γραμμή');
    await layout.selectOption('split');
    await page.getByRole('button', {name:'Κλείσιμο', exact:true}).click();
    await expect(iframe).toHaveCount(0);
    await open.click();
    await heading.click();
    await expect(title).toHaveValue('Προσωρινός τίτλος\nΔεύτερη γραμμή');

    const fresh = await browser.newPage();
    await fresh.goto(url);
    await fresh.getByRole('button', {name:'Enter Edit Mode'}).click();
    await fresh.getByRole('button', {name:'Οπτική επεξεργασία αρχικής'}).click();
    await fresh.frameLocator('iframe[title="Προεπισκόπηση αρχικής"]').locator('.light-split h1').click();
    await expect(fresh.locator('[data-section-id=hero] textarea[name$=".title"]')).toHaveValue(original);
  } finally {
    await browser.close();
  }
}, 60000);

it.skipIf(!base)('uses the native Home save, locates an invalid field and keeps the mobile save action visible', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:950}});
    page.setDefaultTimeout(8000);
    const mutations: {collection:string; relativePath:string; params:unknown}[] = [];
    // Let Tina run its real validation and serialization. Acknowledge the final mutation without writing a fixture.
    await page.route(/\/graphql(?:\?|$)/, async route => {
      const request = route.request();
      const payload = request.method() === 'POST' ? request.postDataJSON() : undefined;
      if (payload?.query?.includes('updateDocument(')) {
        mutations.push(payload.variables);
        await route.fulfill({
          headers:{'access-control-allow-origin':new URL(base!).origin},
          json:{data:{updateDocument:{__typename:'PageHome'}}},
        });
        return;
      }
      await route.continue();
    });
    await page.goto(`${base}/cms/index.html#/collections/edit/page/home`);
    await page.getByRole('button',{name:'Enter Edit Mode'}).click();
    const save = page.getByRole('button',{name:'Αποθήκευση',exact:true});
    const status = page.locator('.home-save-status [role=status]');
    await expect(save).toBeDisabled();
    await expect(status).toHaveText('Χωρίς εκκρεμείς αλλαγές');

    await page.locator('[data-section-id=hero] .home-section-row').click();
    const hero = page.locator('[data-section-id=hero]');
    const title = hero.locator('textarea[name$=".title"]');
    await title.fill('');
    await expect(status).toHaveText('Μη αποθηκευμένες αλλαγές');
    await page.locator('[data-section-id=people] .home-section-row').click();
    await save.click();
    await expect(title).toBeFocused();
    await expect(title).toHaveAttribute('aria-invalid','true');
    await expect(hero.getByRole('alert')).toHaveText('Συμπλήρωσε αυτό το πεδίο.');
    expect(mutations).toHaveLength(0);

    await title.fill('Προσωρινός τίτλος για έλεγχο αποθήκευσης');
    await expect(hero.getByRole('alert')).toHaveCount(0);
    const closing = page.locator('[data-section-id=closing]');
    await closing.locator('.home-section-row').click();
    const destination = closing.locator('input[name$=".link.href"]');
    const originalDestination = await destination.inputValue();
    await destination.fill('invalid address');
    await hero.locator('.home-section-row').click();
    await save.click();
    await expect(destination).toBeFocused();
    await expect(closing.getByRole('alert')).toHaveText('Βάλε έναν έγκυρο σύνδεσμο.');
    expect(mutations).toHaveLength(0);
    await destination.fill(originalDestination);

    await page.getByRole('button',{name:'Οπτική επεξεργασία αρχικής'}).click();
    await page.setViewportSize({width:390,height:780});
    await expect(save).toBeInViewport();
    await save.click();
    await expect(status).toHaveText('Οι αλλαγές αποθηκεύτηκαν');
    await expect(save).toBeDisabled();
    expect(mutations).toHaveLength(1);
    expect(mutations[0]).toMatchObject({collection:'page',relativePath:'home.json'});
    expect(JSON.stringify(mutations[0].params)).toContain('Προσωρινός τίτλος για έλεγχο αποθήκευσης');
  } finally {
    await browser.close();
  }
}, 60000);
