import {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {parseMediaSource} from '../../packages/content/media.mjs';
import {renderInlineRichText, renderRichText} from '../../packages/content/rich-text.mjs';
import {markdown} from '../validation';
import {RegisteredFields, useValues} from './composition';

type FieldProps = {tinaForm: any; field: {name: string; fields?: any[]}};
type Draft = {
  title?: string; description?: unknown; body?: unknown; category?: string; publishAt?: string;
  image?: {src?: string; crop?: string}; imageAlt?: string; imagePosition?: string;
};

export const previewStyles = `
[data-preview-field] { cursor:pointer; outline-offset:4px; }
[data-preview-field]:is(:focus-visible,:hover) { outline:2px solid var(--color-focus); }
[data-preview-empty] { color:var(--color-text-muted); }
`;

const targets = {
  title: 'h1',
  description: '.interior-detail-intro .description',
  body: '.interior-detail-body > .prose',
  category: '.interior-detail-meta > span',
  image: '.interior-detail-photo',
} as const;
type Target = keyof typeof targets;

async function loadPreview(signal: AbortSignal) {
  const response = await fetch('/article-editor-preview', {signal});
  if (!response.ok) throw Error('Article preview is unavailable');
  const source = new DOMParser().parseFromString(await response.text(), 'text/html');
  const article = source.querySelector('.article-detail');
  if (!article) throw Error('Article preview is missing its template');
  const frame = document.implementation.createHTMLDocument('Προεπισκόπηση άρθρου');
  for (const {name, value} of Array.from(source.documentElement.attributes)) frame.documentElement.setAttribute(name, value);
  const viewport = source.querySelector('meta[name=viewport]');
  if (viewport) frame.head.appendChild(viewport.cloneNode(true));
  source.querySelectorAll('link[rel=stylesheet]').forEach(link => frame.head.appendChild(link.cloneNode(true)));
  source.querySelectorAll('head style[data-vite-dev-id]').forEach(style => {
    const inline = frame.createElement('style');
    inline.textContent = style.textContent;
    frame.head.appendChild(inline);
  });
  const style = frame.createElement('style');
  style.textContent = previewStyles;
  frame.head.appendChild(style);
  const main = frame.createElement('main');
  main.className = 'light-interior';
  main.appendChild(article.cloneNode(true));
  frame.body.appendChild(main);
  frame.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
  for (const [field, selector] of Object.entries(targets)) {
    const element = frame.querySelector<HTMLElement>(selector);
    if (!element) throw Error('Article preview is missing ' + field);
    element.dataset.previewField = field;
    element.tabIndex = 0;
  }
  return '<!doctype html>' + frame.documentElement.outerHTML;
}

export function previewImage(value: string | undefined) {
  if (!value) return '';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin === window.location.origin) return parseMediaSource(url.pathname).src;
    if (url.protocol === 'https:' && ['assets.tina.io', 'assets.tinajs.io'].includes(url.hostname) && !url.username && !url.password) return url.href;
  } catch { /* Invalid or incomplete media selections have no preview. */ }
  return '';
}

function updatePreview(frame: Document, values: Draft) {
  const title = frame.querySelector(targets.title)!;
  const lines = (values.title || 'Τίτλος άρθρου').split('\n');
  title.replaceChildren(...lines.flatMap<Node>((line, index) => {
    const text = frame.createTextNode(line);
    if (!index) return [text];
    if (index !== lines.length - 1) return [frame.createElement('br'), text];
    const accent = frame.createElement('em');
    accent.appendChild(text);
    return [frame.createElement('br'), accent];
  }));
  const meta = frame.querySelector<HTMLElement>('.interior-detail-meta')!;
  const category = meta.querySelector('span')!;
  const time = meta.querySelector('time')!;
  category.textContent = values.category || '';
  const date = new Date(values.publishAt || '');
  const validDate = !Number.isNaN(date.getTime());
  time.textContent = validDate ? date.toLocaleDateString(frame.documentElement.lang, {dateStyle:'long', timeZone:'UTC'}) : '';
  meta.style.display = values.category || validDate ? '' : 'none';

  for (const field of ['description', 'body'] as const) {
    const element = frame.querySelector(targets[field])!;
    const text = markdown(values[field] ?? '', field === 'description');
    const render = field === 'description' ? renderInlineRichText : renderRichText;
    element.innerHTML = render(text);
    element.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
    const empty = !element.textContent?.trim();
    element.toggleAttribute('data-preview-empty', empty);
    if (empty) element.textContent = field === 'description' ? 'Σύντομη εισαγωγή' : 'Κείμενο άρθρου';
  }

  const photo = frame.querySelector<HTMLElement>(targets.image)!;
  const image = photo.querySelector('img')!;
  const source = previewImage(values.image?.src);
  photo.hidden = !source;
  if (source && image.getAttribute('src') !== source) image.setAttribute('src', source);
  if (!source) image.removeAttribute('src');
  image.alt = values.imageAlt || '';
  const crop = values.image?.crop;
  image.className = ['top', 'bottom'].includes(crop || '') ? `crop-${crop}` : 'crop-center';
  photo.classList.toggle('image-position-left', values.imagePosition === 'left center');
  photo.classList.toggle('image-position-right', values.imagePosition === 'right center');
}

function NativePreviewField({tinaForm, field, component}: FieldProps & {component: string}) {
  const fields = useMemo(() => [{...tinaForm.fields.find((item: FieldProps['field']) => item.name === field.name), component}], [tinaForm, field.name, component]);
  return <RegisteredFields tinaForm={tinaForm} fields={fields}/>;
}

export function ArticlePreviewRichField(props: FieldProps) {
  return <div data-article-editor-field={props.field.name}><NativePreviewField {...props} component="rich-text"/></div>;
}

export function ArticlePreviewCategory(props: FieldProps) {
  return <div data-article-editor-field={props.field.name}><NativePreviewField {...props} component="text"/></div>;
}

export function ArticlePreviewImage({tinaForm, field}: FieldProps) {
  const fields = useMemo(() => {
    const source = tinaForm.fields.find((item: FieldProps['field']) => item.name === field.name);
    return source?.fields?.map((child: FieldProps['field']) => ({...child, name:`${field.name}.${child.name}`})) ?? [];
  }, [tinaForm, field.name]);
  return <fieldset data-article-editor-field="image" tabIndex={-1} className="mb-5 rounded border p-3">
    <legend>Εικόνα άρθρου</legend>
    <RegisteredFields tinaForm={tinaForm} fields={fields}/>
  </fieldset>;
}

export function ArticleVisualEditor(props: FieldProps) {
  const values = useValues(props.tinaForm) as Draft;
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [host, setHost] = useState<HTMLElement>();
  const [source, setSource] = useState('');
  const [frame, setFrame] = useState<Document | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [draftError, setDraftError] = useState(false);

  useEffect(() => {
    if (!open) return;
    const body = anchor.current?.closest<HTMLElement>('[data-test^="form:"]');
    const container = body?.parentElement;
    if (!container) { setLoadError(true); return; }
    const dock = document.createElement('div');
    dock.className = 'article-editor-preview';
    container.classList.add('article-editor-dock');
    container.appendChild(dock);
    setHost(dock);
    const abort = new AbortController();
    void loadPreview(abort.signal).then(markup => {
      if (!abort.signal.aborted) setSource(markup);
    }).catch(() => { if (!abort.signal.aborted) setLoadError(true); });
    return () => {
      abort.abort();
      dock.remove();
      container.classList.remove('article-editor-dock');
    };
  }, [open]);

  useEffect(() => {
    if (!frame) return;
    const select = (event: MouseEvent | KeyboardEvent) => {
      if (event.type === 'keydown' && !['Enter', ' '].includes((event as KeyboardEvent).key)) return;
      const field = (event.target as Element | null)?.closest?.<HTMLElement>('[data-preview-field]')?.dataset.previewField as Target | undefined;
      if (!field || !Object.hasOwn(targets, field)) return;
      event.preventDefault();
      const body = anchor.current?.closest('[data-test^="form:"]');
      const editor = body?.querySelector<HTMLElement>(`[data-article-editor-field="${field}"]`);
      const input = editor?.querySelector<HTMLElement>('[contenteditable=true], input:not([type=hidden]), textarea, select') ?? editor;
      input?.focus({preventScroll:true});
      (input ?? editor)?.scrollIntoView({block:'center'});
    };
    frame.addEventListener('click', select);
    frame.addEventListener('keydown', select);
    return () => {
      frame.removeEventListener('click', select);
      frame.removeEventListener('keydown', select);
    };
  }, [frame]);

  useEffect(() => {
    if (!frame) return;
    try { updatePreview(frame, values); setDraftError(false); }
    catch { setDraftError(true); }
  }, [frame, values]);

  function toggle() {
    setOpen(!open);
    setHost(undefined);
    setFrame(null);
    setSource('');
    setLoadError(false);
    setDraftError(false);
  }

  return <>
    <div ref={anchor} data-article-editor-field="title">
      <button type="button" className="article-editor-open mb-4" aria-expanded={open} onClick={toggle}>
        {open ? 'Κλείσιμο προεπισκόπησης' : 'Οπτική επεξεργασία'}
      </button>
      <NativePreviewField {...props} component="text"/>
      {loadError && !host && <p role="alert">Η προεπισκόπηση δεν είναι διαθέσιμη.</p>}
    </div>
    {open && host && createPortal(<>
      <div className="article-editor-tools">
        <strong>Ζωντανή προεπισκόπηση</strong>
        <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>Πλάτος πάνελ</button>
        <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>Κινητό</button>
        <button type="button" onClick={toggle}>Κλείσιμο</button>
      </div>
      {loadError ? <p role="alert" className="p-3">Δεν ήταν δυνατή η φόρτωση της προεπισκόπησης.</p> : !source && <p role="status" className="p-3">Φόρτωση προεπισκόπησης…</p>}
      {draftError && <p role="status" className="p-3">Μέρος του κειμένου δεν μπορεί ακόμη να εμφανιστεί στην προεπισκόπηση.</p>}
      {source && <iframe title="Προεπισκόπηση άρθρου" sandbox="allow-same-origin" data-mobile={mobile || undefined} srcDoc={source} onLoad={event => setFrame(event.currentTarget.contentDocument)}/>}
    </>, host)}
  </>;
}
