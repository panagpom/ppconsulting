import {chromium, expect} from '@playwright/test';
import {it} from 'vitest';

const base = process.env.CMS_TEST_URL;

it.skipIf(!base)('edits home copy, links and photos through the existing Tina page form', async () => {
  const browser = await chromium.launch({executablePath:process.env.CMS_TEST_CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440, height:950}});
    page.setDefaultTimeout(8000);
    const url = `${base}/cms/index.html#/collections/edit/page/home`;
    await page.goto(url);
    await page.getByRole('button', {name:'Enter Edit Mode'}).click();
    const open = page.getByRole('button', {name:'Οπτική επεξεργασία αρχικής'});
    await open.click();

    const iframe = page.locator('iframe[title="Προεπισκόπηση αρχικής"]');
    const preview = iframe.contentFrame();
    const heading = preview.locator('.light-split h1');
    await expect(heading).toContainText('Το επόμενο βήμα σας,');
    await expect(preview.locator('.light-split .pp-growth-chart')).toBeVisible();
    await heading.click();
    const editor = page.locator('[data-home-editor-field]');
    const title = editor.locator('textarea');
    const original = await title.inputValue();
    await title.fill('Προσωρινός τίτλος\nΔεύτερη γραμμή');
    await expect(heading.locator('em')).toHaveText('Δεύτερη γραμμή');

    const heroSettings = page.locator('[data-section-id=hero]');
    const [surface, layout] = await heroSettings.locator('select').all();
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

    const peopleSettings = page.locator('[data-section-id=people]');
    const peopleBand = preview.locator('[data-page-section=people]');
    const initialSurface = await peopleBand.evaluate(node => getComputedStyle(node).backgroundColor);
    await peopleSettings.locator('select').first().selectOption('default');
    await expect.poll(() => peopleBand.evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe(initialSurface);
    await peopleSettings.locator('select').nth(1).selectOption('reversed');
    await expect(peopleBand.locator('.media-text')).toHaveClass(/media-text-reversed/);
    await peopleSettings.getByRole('checkbox', {name:'Show section'}).uncheck();
    await expect(peopleBand).toHaveCount(0);
    await peopleSettings.getByRole('checkbox', {name:'Show section'}).check();
    await peopleSettings.getByRole('button', {name:'Move people up'}).click();
    await expect(preview.locator('[data-page-section=hero] + [data-page-section=people]')).toBeVisible();
    await peopleSettings.getByRole('button', {name:'Move people down'}).click();

    const copy = preview.locator('.media-text-copy .prose');
    await copy.click();
    await editor.locator('[contenteditable=true]').fill('Προσωρινό κείμενο.');
    await expect(copy).toHaveText('Προσωρινό κείμενο.');

    await preview.locator('.light-closing .ds-action').click();
    await editor.getByRole('textbox').first().fill('Στείλτε μας μήνυμα');
    await expect(preview.locator('.light-closing .ds-action')).toContainText('Στείλτε μας μήνυμα');
    await expect(editor.getByRole('textbox').last()).toHaveValue('/contact');
    await editor.getByRole('textbox').last().fill('/about');
    await expect(preview.locator('.light-closing .ds-action')).toHaveAttribute('title', '/about');

    await preview.locator('.light-split-panels figure').first().click();
    await expect(editor).toHaveAttribute('data-home-editor-field', 'backgroundImage');
    await editor.locator('img').click();
    await page.getByText('advisory-perspective.webp', {exact:true}).click();
    await page.getByRole('button', {name:'Insert', exact:true}).click();
    await expect(preview.locator('.light-split-panels figure img').first())
      .toHaveAttribute('src', /\/uploads\/advisory-perspective\.webp$/);
    await preview.locator('.media-text > figure').click();
    await expect(editor.locator('[data-section-media=people]')).toBeVisible();
    await editor.locator('input[name$=".image.alt"]').fill('Νέα περιγραφή φωτογραφίας');
    await expect(peopleBand.locator('.media-text figure img')).toHaveAttribute('alt','Νέα περιγραφή φωτογραφίας');

    const closingSettings = page.locator('[data-section-id=closing]');
    await closingSettings.getByText('Background colour and image', {exact:true}).click();
    const photo = preview.locator('[data-page-section=closing] .section-background');
    await expect(photo).toBeVisible();
    await closingSettings.locator('input[name$=".appearance.imageOpacity"]').fill('0.4');
    await expect(preview.locator('[data-page-section=closing]')).toHaveAttribute('style', /--section-background-opacity: 0\.4/);
    await closingSettings.locator('select[name$=".appearance.imagePosition"]').selectOption('top');
    await expect(photo.locator('img')).toHaveCSS('object-position','50% 0%');
    await closingSettings.getByRole('checkbox', {name:'Show background image'}).uncheck();
    await expect(photo).toBeHidden();
    await closingSettings.getByRole('checkbox', {name:'Show background image'}).check();
    await expect(photo).toBeVisible();

    const editGroup = page.getByLabel('Πεδία στην προεπισκόπηση');
    await editGroup.selectOption('meta');
    await page.locator('input[name="meta.title"]').fill('Νέος τίτλος SEO');
    await page.locator('[data-home-page-details] > summary').click();
    await expect(page.locator('[data-home-page-details]')).toContainText('Νέος τίτλος SEO');

    const faqSettings = page.locator('[data-section-id=questions]');
    await faqSettings.getByRole('checkbox', {name:'Show section'}).check();
    const faq = preview.locator('[data-page-section=questions]');
    await expect(faq.locator('.ds-faq details')).toHaveCount(4);
    await faqSettings.getByRole('button', {name:'Add item to questions'}).click();
    await expect(faq.locator('.ds-faq details')).toHaveCount(5);
    await expect(faq.locator('.ds-faq details').last()).toContainText('Νέα ερώτηση');

    await heroSettings.getByRole('combobox', {name:'Add section after hero'}).selectOption('rich-text');
    const newSettings = page.locator('fieldset[data-section-id^=section_]');
    await newSettings.getByRole('checkbox', {name:'Show section'}).check();
    const newSection = preview.locator('[data-page-section^=section_]');
    await expect(newSection.locator('h2')).toHaveText('Νέα ενότητα');
    await newSettings.getByRole('button', {name:/^Remove section_/}).click();
    await newSettings.getByRole('button', {name:'Confirm removal'}).click();
    await expect(newSection).toHaveCount(0);

    await page.getByRole('button', {name:'Κινητό', exact:true}).click();
    await expect(iframe).toHaveCSS('width','390px');
    await page.setViewportSize({width:390, height:780});
    await expect(iframe).toBeVisible();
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
    await expect(fresh.locator('[data-home-editor-field] textarea')).toHaveValue(original);
  } finally {
    await browser.close();
  }
}, 60000);
