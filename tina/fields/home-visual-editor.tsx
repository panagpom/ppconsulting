import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {dockStyles} from './article-visual-editor';
import {appearanceChildFields, copyChildFields, RegisteredFields, useValues} from './composition';
import {PageIdentityControls} from './page-identity';
import {SectionMediaControls} from './section-media';
import {editorPath, loadHome, setupHome, updateHome, type HomePreview, type Target} from './home-preview';


type Props = {tinaForm: any; field: {name: string; label?: string}; input: any; locale: string};

const sectionNames: Record<string, string> = {
  hero: 'Εισαγωγή', services: 'Συνολική υποστήριξη', people: 'Ποιοι είμαστε',
  insights: 'Άρθρα', closing: 'Επικοινωνία',
};

function selectedFields(tinaForm: any, target: Target, values: any) {
  if (target.scope === 'appearance') {
    const index = values.sections.findIndex((section: any) => section.id === target.sectionId);
    if (index < 0) return [];
    const sections = tinaForm.fields.find((field: any) => field.name === 'sections');
    return appearanceChildFields(sections, index, values.sections[index].variant === 'split')
      .filter((field: any) => field.name.endsWith('.' + target.path))
      .map((field: any) => ({...field, label:target.label}));
  }
  const entries = values.copy?.sections ?? [];
  const index = entries.findIndex((entry: any) => entry.id === target.sectionId);
  if (index < 0) return [];
  const field = tinaForm.fields.find((item: any) => item.name === 'copy')?.fields?.find((item: any) => item.name === 'sections');
  const path = editorPath(target, values);
  if (!field || !path) return [];
  const [group, entry, child] = path.split('.');
  const fields = copyChildFields({...field, name:'copy.sections'}, entries[index], index);
  const parent = fields.find((item: any) => item.name === `copy.sections.${index}.${group}`);
  if (!parent) return [];
  if (!entry) return [{...parent, label:target.label, ...(group === 'title' ? {component:'textarea'} : {})}];
  const leaf = child ?? entry;
  const keys = leaf === 'label' || leaf === 'href'
    ? ['label', 'href', ...(group === 'actions' ? ['icon', 'caption'] : [])]
    : [leaf];
  const base = child ? `${parent.name}.${entry}` : parent.name;
  return keys.flatMap(key => {
    const item = parent.fields?.find((field: any) => field.name === key);
    const labels: Record<string,string> = {href:'Προορισμός συνδέσμου', label:'Κείμενο συνδέσμου', icon:'Εικονίδιο', caption:'Λεζάντα'};
    return item ? [{...item, name:`${base}.${key}`, label:labels[key] ?? target.label}] : [];
  });
}

function HomePageDetails({values, locale}: {values:any; locale:string}) {
  const date = values.publishAt ? new Date(values.publishAt) : undefined;
  return <details className="home-editor-details" data-home-page-details>
    <summary className="cursor-pointer">SEO και δημοσίευση</summary>
    <dl>
      <dt>Τίτλος σελίδας</dt><dd>{values.meta?.title || '—'}</dd>
      <dt>Περιγραφή SEO</dt><dd>{values.meta?.seoDescription || '—'}</dd>
      <dt>Ευρετηρίαση</dt><dd>{values.meta?.noindex ? 'Απόκρυψη από μηχανές αναζήτησης' : 'Ορατή στις μηχανές αναζήτησης'}</dd>
      <dt>Κατάσταση</dt><dd>{values.status === 'published' ? 'Δημοσιευμένη' : 'Πρόχειρο'}</dd>
      <dt>Ημερομηνία δημοσίευσης</dt><dd>{date && !Number.isNaN(date.getTime()) ? date.toLocaleString(locale) : '—'}</dd>
    </dl>
  </details>;
}

function HomeMetadataFields({tinaForm}: {tinaForm:any}) {
  const meta = tinaForm.fields.find((field: any) => field.name === 'meta');
  return <RegisteredFields tinaForm={tinaForm} fields={(meta?.fields ?? []).map((field: any) => ({
    ...field, name:'meta.' + field.name,
  }))}/>;
}

function HomeSectionFields({tinaForm, sectionId, values}: {tinaForm:any; sectionId:string; values:any}) {
  const index = values.copy?.sections?.findIndex((section: any) => section.id === sectionId) ?? -1;
  const section = values.copy?.sections?.[index];
  const field = tinaForm.fields.find((item: any) => item.name === 'copy')?.fields?.find((item: any) => item.name === 'sections');
  if (!section || !field) return null;
  const fields = copyChildFields({...field,name:'copy.sections'},section,index);
  return <>
    <RegisteredFields tinaForm={tinaForm} fields={fields.flatMap((entry: any) => {
      if (entry.type !== 'object' || entry.name.endsWith('.items')) {
        return [entry.name.endsWith('.title') ? {...entry,component:'textarea'} : entry];
      }
      if (entry.list) return [];
      return (entry.fields ?? []).map((child: any) => ({...child,name:`${entry.name}.${child.name}`}));
    })}/>
    {fields.filter((entry: any) => entry.type === 'object' && entry.list && !entry.name.endsWith('.items'))
      .map((entry: any) => <HomeLinkList key={entry.name} tinaForm={tinaForm} field={entry} section={section}/>)}
  </>;
}

function HomeLinkList({tinaForm, field, section}: {tinaForm:any; field:any; section:any}) {
  const key = field.name.split('.').at(-1);
  const orbit = key === 'orbit';
  const entries = section[key] ?? [];
  const icons = ['funding','accounting','payroll','advice'];
  const update = (items: any[]) => tinaForm.finalForm.change(field.name, items);
  function move(index: number, destination: number) {
    const next = [...entries];
    next.splice(destination,0,next.splice(index,1)[0]);
    update(next);
  }
  return <fieldset className="mb-4 rounded border p-3">
    <legend>{orbit ? 'Σύνδεσμοι υπηρεσιών' : 'Κουμπιά εισαγωγής'}</legend>
    {entries.map((_: unknown,index: number) => <div key={index} className="mb-4 border-b pb-3">
      <RegisteredFields tinaForm={tinaForm} fields={field.fields.map((child: any) => ({
        ...child, name:`${field.name}.${index}.${child.name}`,
      }))}/>
      <button type="button" className="mr-3 underline" disabled={!index} onClick={() => move(index,index-1)}>Πάνω</button>
      <button type="button" className="mr-3 underline" disabled={index === entries.length-1} onClick={() => move(index,index+1)}>Κάτω</button>
      <button type="button" className="underline" onClick={() => update(entries.filter((_:unknown, i:number) => i !== index))}>Αφαίρεση συνδέσμου</button>
    </div>)}
    <button type="button" className="article-editor-open" disabled={entries.length >= (orbit ? 4 : 2)}
      onClick={() => update([...entries,{label:'Νέος σύνδεσμος',href:'/contact',...(orbit ? {
        description:'Περιγραφή υπηρεσίας',icon:icons.find(icon => !entries.some((entry: any) => entry.icon === icon)) ?? icons[0],
      } : {})}])}>
      Προσθήκη συνδέσμου
    </button>
  </fieldset>;
}

export function HomeVisualEditor(props: Props) {
  const {tinaForm} = props;
  const values = useValues(tinaForm);
  const anchor = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [host, setHost] = useState<HTMLElement>();
  const [source, setSource] = useState('');
  const [target, setTarget] = useState<Target>();
  const [editGroup,setEditGroup] = useState('');
  const [preview, setPreview] = useState<HomePreview>();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    const container = anchor.current?.closest('[data-test^="form:"]')?.parentElement;
    if (!container) { setError(true); return; }
    const dock = document.createElement('div');
    dock.className = 'article-editor-preview';
    container.classList.add('article-editor-dock','home-editor-dock');
    container.appendChild(dock);
    setHost(dock);
    const abort = new AbortController();
    void loadHome(props.locale, abort.signal).then(markup => {
      if (!abort.signal.aborted) setSource(markup);
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => {
      abort.abort();
      dock.remove();
      container.classList.remove('article-editor-dock','home-editor-dock');
    };
  }, [open, props.locale]);

  useEffect(() => {
    if (preview) updateHome(preview, values);
  }, [preview, values]);

  useEffect(() => {
    if (!target) return;
    controls.current?.focus({preventScroll:true});
    controls.current?.scrollIntoView({block:'nearest'});
  }, [target]);

  function toggle() {
    setOpen(!open);
    setHost(undefined);
    setSource('');
    setTarget(undefined);
    setEditGroup('');
    setPreview(undefined);
    setError(false);
  }

  return <div ref={anchor}>
    <style>{dockStyles + `
      .home-editor-details { position:relative; flex:none; padding:.45rem .75rem; background:#fff; border-bottom:1px solid #d6dee6; }
      .home-editor-details dl { position:absolute; z-index:2; inset-inline:0; top:100%; display:grid; gap:.3rem;
        margin:0; padding:.75rem; background:#fff; border-bottom:1px solid #d6dee6; max-height:35vh; overflow:auto; }
      .home-editor-details dt { font-weight:600; }
      @media(max-width:820px) { .home-editor-dock { grid-template-rows:minmax(0,11fr) minmax(0,9fr); } }
    `}</style>
    <button className="article-editor-open mb-4" type="button" onClick={toggle} aria-expanded={open}>
      {open ? 'Κλείσιμο προεπισκόπησης' : 'Οπτική επεξεργασία αρχικής'}
    </button>
    <PageIdentityControls {...props}/>
    {open && !target && <p className="my-4">Επιλέξτε τίτλο, κείμενο, φωτογραφία ή κουμπί στην προεπισκόπηση.</p>}
    {open && <div className="my-4">
      <label className="block" htmlFor="home-preview-edit-group">Πεδία στην προεπισκόπηση</label>
      <select id="home-preview-edit-group" className="w-full rounded border p-2" value={editGroup}
        onChange={event => { setEditGroup(event.target.value); setTarget(undefined); }}>
        <option value="">Επιλογή πεδίων</option>
        <option value="meta">Τίτλος σελίδας και SEO</option>
        {(values.sections ?? []).map((section: any) => <option key={section.id} value={section.id}>
          {sectionNames[section.id] ?? values.copy?.sections?.find((entry: any) => entry.id === section.id)?.title ?? section.id}
        </option>)}
      </select>
      {editGroup === 'meta' ? <HomeMetadataFields tinaForm={tinaForm}/>
        : editGroup && <HomeSectionFields tinaForm={tinaForm} sectionId={editGroup} values={values}/>}
    </div>}
    {target && values.sections?.some((section: any) => section.id === target.sectionId) && <div ref={controls} tabIndex={-1} className="my-4 rounded border p-3" data-home-editor-field={target.path}>
      <h2 className="mb-3 font-semibold">{sectionNames[target.sectionId] ?? target.sectionId} · {target.label}</h2>
      {target.scope === 'media'
        ? <>
          <SectionMediaControls tinaForm={tinaForm} sectionId={target.sectionId}
            itemId={target.path.startsWith('items.') ? target.path.split('.')[1] : undefined}/>
          <RegisteredFields tinaForm={tinaForm} fields={selectedFields(tinaForm, {
            ...target, scope:'copy', path:target.path.startsWith('items.') ? target.path.replace(/\.src$/, '.alt') : 'image.alt', label:'Περιγραφή φωτογραφίας',
          },values)}/>
        </>
        : <RegisteredFields tinaForm={tinaForm} fields={selectedFields(tinaForm, target, values)}/>}
    </div>}
    {error && !host && <p role="alert">Η προεπισκόπηση δεν είναι διαθέσιμη.</p>}
    {open && host && createPortal(<>
      <div className="article-editor-tools">
        <strong>Προεπισκόπηση αρχικής</strong>
        <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>Πλάτος πάνελ</button>
        <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>Κινητό</button>
        <button type="button" onClick={toggle}>Κλείσιμο</button>
      </div>
      <HomePageDetails values={values} locale={props.locale}/>
      {error ? <p role="alert" className="p-3">Δεν ήταν δυνατή η φόρτωση της αρχικής.</p>
        : !source && <p role="status" className="p-3">Φόρτωση προεπισκόπησης…</p>}
      {source && <iframe title="Προεπισκόπηση αρχικής" sandbox="allow-same-origin" data-mobile={mobile || undefined} srcDoc={source}
        onLoad={event => {
          const doc = event.currentTarget.contentDocument;
          if (doc) setPreview(setupHome(doc, next => {setTarget(next); setEditGroup('');}));
        }}/>}
    </>, host)}
  </div>;
}
