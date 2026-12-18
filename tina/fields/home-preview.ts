import {isSafeLink, renderInlineRichText, renderRichText} from '../../packages/content/rich-text.mjs';
import {appearanceSchema, sectionAppearanceDeclarations} from '../../packages/design-system/presentation.mjs';
import {markdown} from '../validation';
import {previewImage, previewStyles} from './article-visual-editor';

export async function loadHome(locale: string, signal: AbortSignal) {
  const [response, layouts, presentation] = await Promise.all([
    fetch('/' + encodeURIComponent(locale), {signal}),
    fetch('/home-editor-layouts', {signal}),
    fetch('/presentation.css', {signal}),
  ]);
  if (!response.ok || !layouts.ok || !presentation.ok) throw Error('Home preview could not be loaded');
  const parser = new DOMParser();
  const source = parser.parseFromString(await response.text(), 'text/html');
  const variants = parser.parseFromString(await layouts.text(), 'text/html');
  const main = source.querySelector('main:has([data-page-id="home"])');
  if (!main) throw Error('Home preview is missing the home template');
  const frame = document.implementation.createHTMLDocument('Προεπισκόπηση αρχικής');
  for (const {name, value} of Array.from(source.documentElement.attributes))
    frame.documentElement.setAttribute(name, value);
  frame.documentElement.dataset.motion = 'off';
  const presentationStyle = frame.createElement('style');
  // The draft supplies these generated rules. Keep the rest of the site's presentation CSS.
  presentationStyle.textContent = (await presentation.text()).replace(/\[data-page-id="home"\]\[data-page-section="[a-z0-9_]+"\]\{[^{}]*\}/g, '');
  source.querySelectorAll('head :is(meta[name=viewport], link[rel=stylesheet], style[data-vite-dev-id])')
    .forEach(node => frame.head.appendChild(node.getAttribute('href') === '/presentation.css'
      ? presentationStyle : node.cloneNode(true)));
  const styles = frame.createElement('style');
  styles.textContent = previewStyles + `
    .home-composition [data-home-hidden] { display:none !important; }
    .home-editor-photo { position:absolute; inset:auto .75rem .75rem auto; z-index:2; padding:.45rem .7rem;
      border:1px solid var(--color-control-border); border-radius:var(--radius-control);
      background:var(--color-surface); color:var(--color-text-primary); }
  `;
  frame.head.appendChild(styles);
  const header = source.querySelector('.header-shell');
  if (header) {
    const clone = header.cloneNode(true) as HTMLElement;
    clone.inert = true;
    clone.querySelector('[data-menu-open]')?.removeAttribute('hidden');
    frame.body.appendChild(clone);
  }
  frame.body.appendChild(main.cloneNode(true));
  makePreviewInert(frame.body);
  variants.querySelectorAll('template[data-home-layout], template[data-home-action-icon]')
    .forEach(template => frame.body.appendChild(template.cloneNode(true)));
  return '<!doctype html>' + frame.documentElement.outerHTML;
}

function makePreviewInert(element: HTMLElement) {
  element.querySelectorAll('script, iframe, form').forEach(node => node.remove());
  element.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
}

export type Target = {sectionId:string; scope:'copy'|'appearance'|'media'; path:string; label:string};
type Kind = 'heading'|'text'|'inline'|'rich'|'link'|'image'|'destination';
type Binding = {element:HTMLElement; target:Target; kind:Kind; value?:unknown};
type Layout = {
  band:HTMLElement;
  variant:string;
  fields:Binding[];
  itemList?:HTMLElement;
  itemTemplate?:HTMLElement;
  items:Map<string, {element:HTMLElement; fields:Binding[]}>;
};
export type HomePreview = {
  composition:HTMLElement;
  sections:Map<string, Layout>;
  templates:Map<string, HTMLElement>;
  icons:Map<string, SVGElement>;
};

function bind(fields: Binding[], sectionId: string, element: HTMLElement | null, kind: Kind, path: string, label: string, scope: Target['scope'] = 'copy') {
  if (!element) return;
  if (label) {
    element.dataset.previewField = path;
    element.tabIndex = 0;
  }
  fields.push({element, kind, target:{sectionId, scope, path, label}});
}

function homeFields(band: HTMLElement, type: string, variant: string, id: string) {
  const fields: Binding[] = [];
  const find = (selector: string) => band.querySelector<HTMLElement>(selector);
  const field = (selector: string, kind: Kind, path: string, label: string, scope?: Target['scope']) =>
    bind(fields, id, find(selector), kind, path, label, scope);
  const heading = find('.ds-heading, section > .wrap > h1, section > .wrap > h2, section > .wrap > [data-motion-reveal] > h2');
  bind(fields, id, heading, heading?.classList.contains('ds-heading') ? 'heading' : 'text', 'title', 'Τίτλος');
  field('.light-kicker, .ds-hero-copy .eyebrow, .section-heading .eyebrow', 'inline', 'eyebrow', 'Υπέρτιτλος');
  field('.light-split-intro .description, .light-support-intro, .light-digest header .description, .light-closing .description, .ds-section-description, .ds-hero-copy .description, section > .wrap > .description, section > .wrap > [data-motion-reveal] > .description', 'inline', 'description', 'Εισαγωγικό κείμενο');
  field('.media-text-copy .prose, .editorial-statement .description, section > .wrap > .prose, .reading', 'rich', 'body', 'Κείμενο');
  field('.media-text-copy .button, .light-closing .ds-action, .light-digest header .light-text-link, .light-split-content > .button, .support-360-bottom a, .section-heading > .ds-action, .hero > .wrap > .button, .ds-section--editorial > .ds-action, .faq-contact .ds-action', 'link', 'link.label', 'Κουμπί ή σύνδεσμος');
  field('.faq-contact-title', 'inline', 'contactTitle', 'Τίτλος επικοινωνίας');
  field('.media-text > .section-image', 'image', 'src', 'Φωτογραφία ενότητας', 'media');
  field('.media-text > .section-image figcaption', 'inline', 'image.caption', 'Λεζάντα φωτογραφίας');

  band.querySelectorAll<HTMLElement>('.light-split-panels > article').forEach((panel, index) => {
    bind(fields, id, panel.querySelector('h2'), 'text', `actions.${index}.label`, `Σύνδεσμος υπηρεσίας ${index + 1}`);
    bind(fields, id, panel.querySelector(':scope > p'), 'text', `actions.${index}.caption`, `Λεζάντα υπηρεσίας ${index + 1}`);
    bind(fields, id, panel.querySelector('.section-image'), 'image', index === 0 ? 'backgroundImage' : 'secondaryImage',
      `Φωτογραφία υπηρεσίας ${index + 1}`, 'appearance');
    bind(fields, id, panel.querySelector('.light-split-arrow'), 'destination', `actions.${index}.href`, `Σύνδεσμος υπηρεσίας ${index + 1}`);
  });
  band.querySelectorAll<HTMLElement>('.home-hero-actions .ds-action').forEach((action, index) => {
    bind(fields, id, action, 'link', `actions.${index}.label`, `Σύνδεσμος υπηρεσίας ${index + 1}`);
  });
  band.querySelectorAll<HTMLElement>('[data-orbit-node]').forEach(node => {
    const path = `orbit.${node.dataset.orbitNode}`;
    bind(fields, id, node.querySelector('h3 a'), 'link', path + '.label', 'Σύνδεσμος υπηρεσίας');
    bind(fields, id, node.querySelector('p'), 'text', path + '.description', 'Περιγραφή υπηρεσίας');
  });

  const background = find(':scope > .section-background, .ds-hero-media .hero-background');
  if (background) {
    const button = band.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'home-editor-photo';
    button.textContent = 'Φωτογραφία φόντου';
    band.appendChild(button);
    bind(fields, id, button, 'destination', 'backgroundImage', 'Φωτογραφία φόντου', 'appearance');
    bind(fields, id, background, 'image', 'backgroundImage', '', 'appearance');
  }
  // The actual renderers supply a single row to clone for unsaved additions.
  const lists: Record<string,string> = {faq:'.ds-faq, .faq-items', steps:'.axia-steps, .steps, .light-metrics ul', gallery:'.gallery'};
  const listSelector = lists[type];
  const itemList = listSelector ? find(listSelector) ?? undefined : undefined;
  const itemTemplate = itemList?.firstElementChild as HTMLElement | undefined;
  itemTemplate?.remove();
  return {band, variant, fields, itemList, itemTemplate, items:new Map()} satisfies Layout;
}

function templateKey(type: string, variant: string, id?: string) {
  return `${type}/${variant}/${id ?? 'preview_section'}`;
}

export function setupHome(frame: Document, select: (target: Target) => void): HomePreview | undefined {
  const composition = frame.querySelector<HTMLElement>('.home-composition');
  if (!composition) return;
  composition.querySelectorAll(':scope > [data-page-section]').forEach(band => band.remove());
  const sections = new Map<string, Layout>();
  const templates = new Map<string, HTMLElement>();
  const icons = new Map<string, SVGElement>();
  frame.querySelectorAll<HTMLTemplateElement>('template[data-home-layout]').forEach(template => {
    const {homeType, homeLayout, homeSection} = template.dataset;
    const band = template.content.querySelector<HTMLElement>('[data-page-section]');
    if (homeType && homeLayout && band) templates.set(templateKey(homeType, homeLayout, homeSection), band);
  });
  frame.querySelectorAll<HTMLTemplateElement>('template[data-home-action-icon]').forEach(template => {
    const icon = template.content.querySelector('svg');
    if (icon) icons.set(template.dataset.homeActionIcon!, icon);
  });
  function onSelect(event: MouseEvent | KeyboardEvent) {
    if (event.type === 'keydown' && !['Enter',' '].includes((event as KeyboardEvent).key)) return;
    const node = event.target as Element | null;
    const element = node?.closest?.<HTMLElement>('[data-preview-field]');
    const id = element?.closest<HTMLElement>('[data-page-section]')?.dataset.pageSection;
    const layout = id ? sections.get(id) : undefined;
    const item = element?.closest<HTMLElement>('[data-preview-item]')?.dataset.previewItem;
    const field = (item ? layout?.items.get(item)?.fields : layout?.fields)?.find(binding => binding.element === element);
    if (field) {
      event.preventDefault();
      if (field.target.path.endsWith('.question')) element?.closest('details')?.setAttribute('open','');
      select({...field.target});
    }
  }
  frame.addEventListener('click', onSelect);
  frame.addEventListener('keydown', onSelect);
  return {composition, sections, templates, icons};
}

function getLayout(preview: HomePreview, reference: any) {
  const {id, variant} = reference;
  const saved = preview.sections.get(id);
  if (saved?.variant === variant) return saved;
  const type = reference._template.replaceAll('_','-');
  const source = preview.templates.get(templateKey(type, variant, id)) ?? preview.templates.get(templateKey(type, variant));
  if (!source) return;
  const band = preview.composition.ownerDocument.importNode(source, true);
  makePreviewInert(band);
  band.dataset.pageSection = id;
  band.querySelectorAll<HTMLElement>('[id="preview_section"], [aria-labelledby="preview_section"]').forEach(node => {
    if (node.id === 'preview_section') node.id = id;
    if (node.getAttribute('aria-labelledby') === 'preview_section') node.setAttribute('aria-labelledby',id);
  });
  const layout = homeFields(band, type, variant, id);
  saved?.band.replaceWith(band);
  preview.sections.set(id, layout);
  return layout;
}

const hidden = (element: Element | null | undefined, hide: boolean) => element?.toggleAttribute('data-home-hidden',hide);
const setText = (element: HTMLElement, value: string) => {
  if (element.textContent !== value) element.textContent = value;
};

function renderBinding(binding: Binding, value: any) {
  if (Object.hasOwn(binding, 'value') && Object.is(binding.value,value)) return;
  const {element, kind} = binding;
  const doc = element.ownerDocument;
  if (kind === 'image') {
    const img = element.querySelector('img');
    const src = previewImage(value);
    hidden(element, !src);
    if (img) {
      element.querySelectorAll('source').forEach(source => source.remove());
      img.removeAttribute('srcset');
      if (src) img.src = src;
      else img.removeAttribute('src');
    }
  } else if (kind === 'destination') {
    if (binding.target.scope === 'copy') element.title = typeof value === 'string' && isSafeLink(value) ? value : '';
  } else if (kind === 'inline' || kind === 'rich') {
    const inline = kind === 'inline';
    const render = inline ? renderInlineRichText : renderRichText;
    const text = markdown(value ?? '', inline);
    element.innerHTML = render(text);
    element.querySelectorAll('a').forEach(link => {
      link.title = link.getAttribute('href') ?? '';
      link.removeAttribute('href');
    });
    hidden(element, !element.textContent?.trim());
  } else if (kind === 'heading') {
    const lines = String(value ?? '').split('\n');
    element.replaceChildren(...lines.flatMap<Node>((line, index) => {
      const text = doc.createTextNode(line);
      if (!index) return [text];
      if (index === lines.length - 1 && !element.closest('.light-closing')) {
        const em = doc.createElement('em');
        em.appendChild(text);
        return [doc.createElement('br'), em];
      }
      return [doc.createElement('br'), text];
    }));
  } else if (kind === 'link') {
    const labels = element.querySelectorAll<HTMLElement>('.link-label__text, .link-label__measure');
    if (labels.length) labels.forEach(label => setText(label, value ?? ''));
    else {
      const text = Array.from(element.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
      if (text) text.textContent = (value ?? '') + ' ';
      else element.insertBefore(doc.createTextNode((value ?? '') + ' '), element.firstChild);
    }
    hidden(element, !value);
  } else {
    setText(element, value ?? '');
    hidden(element, !value);
  }
  binding.value = value;
}

export function editorPath(target: Target, values: any) {
  if (target.scope !== 'copy') return target.path;
  const [group, id, key] = target.path.split('.');
  if (group !== 'orbit' && group !== 'items') return target.path;
  const section = values.copy?.sections?.find((item: any) => item.id === target.sectionId);
  const index = section?.[group]?.findIndex((item: any) => item[group === 'orbit' ? 'icon' : 'id'] === id) ?? -1;
  return index < 0 ? '' : `${group}.${index}.${key}`;
}

function updateFields(fields: Binding[], reference: any, copy: any, values: any, actions: any[]) {
  for (const binding of fields) {
    const {target, kind, element} = binding;
    const [group, key] = target.path.split('.');
    const media = group === 'items' ? reference.items?.find((item: any) => item.id === key)?.media : reference.media;
    const appearance = reference.appearance;
    const root = group === 'actions' ? {...copy, actions} : copy;
    const path = editorPath(target, values);
    const text = path.split('.').reduce((value, part) => value?.[part], root);
    const value = target.scope === 'media' ? media?.src
      : target.scope === 'appearance' ? (appearance?.imageEnabled ? appearance[target.path] : undefined)
      : text;
    try {
      const answerChanged = target.path.endsWith('.answer') && Object.hasOwn(binding,'value') && binding.value !== value;
      renderBinding(binding,value);
      if (answerChanged) element.closest('details')?.setAttribute('open','');
      if (kind === 'image' && target.scope === 'media') {
        const img = element.querySelector('img');
        if (img) {
          img.className = 'crop-' + (media?.crop ?? 'center');
          img.alt = (group === 'items' ? copy?.items?.find((item: any) => item.id === key)?.alt : copy?.image?.alt) ?? '';
        }
      }
      if (kind === 'link') {
        const parent = path.split('.').slice(0,-1).reduce((item, part) => item?.[part],root);
        element.title = isSafeLink(parent?.href ?? '') ? parent.href : '';
      }
    } catch { /* Leave the last valid preview while the native field is incomplete. */ }
  }
}

function syncItems(layout: Layout, reference: any, copy: any, values: any) {
  const {itemList, itemTemplate, items} = layout;
  if (!itemList || !itemTemplate) return;
  const active = new Set<string>();
  let cursor = itemList.firstElementChild;
  for (const item of reference.items ?? []) {
    active.add(item.id);
    let row = items.get(item.id);
    if (!row) {
      const element = itemTemplate.cloneNode(true) as HTMLElement;
      element.dataset.previewItem = item.id;
      if (element.hasAttribute('data-gallery-item')) element.dataset.galleryItem = item.id;
      const fields: Binding[] = [];
      const add = (selector: string, kind: Kind, path: string, label: string, scope?: Target['scope']) =>
        bind(fields, reference.id, element.querySelector(selector), kind, `items.${item.id}.${path}`, label, scope);
      if (reference._template === 'faq') {
        const question = element.querySelector<HTMLElement>('.ds-faq-question, summary, h3');
        bind(fields, reference.id, question, 'text', `items.${item.id}.question`, 'Ερώτηση');
        add('.description, .prose', 'rich', 'answer', 'Απάντηση');
      } else if (reference._template === 'gallery') {
        add('.section-image', 'image', 'src', 'Φωτογραφία', 'media');
        add('figcaption', 'inline', 'caption', 'Λεζάντα');
      } else {
        add('h3, strong', 'text', 'title', 'Τίτλος');
        add('.description, .prose', 'rich', 'body', 'Κείμενο');
      }
      row = {element, fields};
      items.set(item.id,row);
    }
    if (row.element !== cursor) itemList.insertBefore(row.element,cursor);
    cursor = row.element.nextElementSibling;
    updateFields(row.fields, reference, copy, values, []);
  }
  for (const [id,row] of items) {
    if (active.has(id)) continue;
    row.element.remove();
    items.delete(id);
  }
  hidden(itemList, !active.size);
  if (layout.variant === 'metrics') hidden(layout.band, !active.size);
}

function syncActions(layout: Layout, copy: any, actions: any[], icons: HomePreview['icons']) {
  const {band} = layout;
  band.querySelectorAll<HTMLElement>('.light-split-panels > article, .home-hero-actions .ds-action').forEach((action,index) => {
    hidden(action,!actions[index]?.label);
    const name = actions[index]?.icon ?? 'conversation';
    const icon = icons.get(name);
    if (icon && action.matches('.ds-action') && action.dataset.previewIcon !== name) {
      action.querySelector(':scope > svg')?.replaceWith(icon.cloneNode(true));
      action.dataset.previewIcon = name;
    }
  });
  hidden(band.querySelector('.home-hero-actions'), !actions.length);
  hidden(band.querySelector('.faq-contact'), !copy?.link?.label);
  const orbit = band.querySelector('.support-orbit');
  if (orbit) {
    const nodes = Array.from(orbit.querySelectorAll<HTMLElement>('[data-orbit-node]'));
    const ordered = (copy?.orbit ?? []).flatMap((item: any) => nodes.filter(node => node.dataset.orbitNode === item.icon));
    for (const node of nodes) hidden(node,!ordered.includes(node));
    const last = nodes.filter(node => !node.hasAttribute('data-home-hidden'));
    if (last.some((node,index) => node !== ordered[index])) ordered.forEach((node: HTMLElement) => orbit.appendChild(node));
  }
}

function setAppearance(layout: Layout, reference: any) {
  const {band} = layout;
  const {backgroundImage, secondaryImage, ...values} = reference.appearance ?? {};
  const appearance = appearanceSchema.safeParse({surface:'default', ...values});
  if (!appearance.success) return;
  const {surface, colorScheme, imageEnabled} = appearance.data;
  band.style.cssText = sectionAppearanceDeclarations(appearance.data);
  band.dataset.sectionColorScheme = colorScheme ?? 'auto';
  band.classList.toggle('home-section-band--muted', layout.variant === 'editorial' && surface === 'muted');
  const hasBackground = imageEnabled && !!previewImage(backgroundImage);
  hidden(band.querySelector('.home-editor-photo'), !imageEnabled);
  const hero = reference._template === 'hero';
  band.classList.toggle('home-section-band--photographic',
    layout.variant === 'editorial' ? !hero && hasBackground : imageEnabled);
  band.querySelector(':scope > section[data-surface]')?.setAttribute('data-surface', surface);
  band.querySelector('.media-text')?.classList.toggle('media-text-with-image', !!previewImage(reference.media?.src));
}

export function updateHome(preview: HomePreview, values: any) {
  const visible = new Set<string>();
  let cursor = preview.composition.firstElementChild;
  let split = false;
  for (const reference of values.sections ?? []) {
    if (reference.enabled === false) continue;
    const copy = values.copy?.sections?.find((entry: any) => entry.id === reference.id);
    if (!copy) continue;
    const previous = preview.sections.get(reference.id)?.band;
    const layout = getLayout(preview, reference);
    if (!layout) continue;
    if (previous && cursor === previous) cursor = layout.band;
    if (layout.band !== cursor) preview.composition.insertBefore(layout.band,cursor);
    cursor = layout.band.nextElementSibling;
    visible.add(reference.id);
    split ||= layout.variant === 'split';
    setAppearance(layout,reference);
    const actions = layout.variant === 'editorial' && reference._template === 'hero' && !copy.actions?.length && copy.link
      ? [copy.link] : copy.actions ?? [];
    updateFields(layout.fields, reference, copy, values, actions);
    syncActions(layout,copy,actions,preview.icons);
    syncItems(layout,reference,copy,values);
    const section = layout.band.querySelector(':scope > section[aria-label]');
    if (section) section.setAttribute('aria-label',(copy.title ?? '').replaceAll('\n',' '));
  }
  for (const [id,layout] of preview.sections) if (!visible.has(id)) layout.band.remove();
  preview.composition.classList.toggle('light-home',split);
}
