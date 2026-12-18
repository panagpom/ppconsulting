import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {ProjectConfig} from '../../packages/config/project.mjs';
import {HomeSaveIssue, homeIssueLocation} from '../home-validation';
import {dockStyles} from './article-visual-editor';
import {RegisteredFields, useValues} from './composition';
import {PageIdentityControls} from './page-identity';
import {loadHome, setupHome, updateHome, type HomePreview, type Target} from './home-preview';
import {HomeSections, homeSectionStyles} from './home-sections';
import {HomeFieldNotice, HomeSaveStatus, homeSaveStyles, useHomeSave} from './home-save';

type Props = {tinaForm:any; field:{name:string; label?:string}; input:any; project:ProjectConfig};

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
  return <>{(meta?.fields ?? []).map((field: any) => <div data-home-page-field={`meta.${field.name}`} key={field.name}>
    <RegisteredFields tinaForm={tinaForm} fields={[{...field,name:'meta.' + field.name}]}/>
  </div>)}</>;
}

export function HomeVisualEditor(props: Props) {
  const {tinaForm,project} = props;
  const values = useValues(tinaForm);
  const anchor = useRef<HTMLDivElement>(null);
  const metadata = useRef<HTMLDetailsElement>(null);
  const {state:saveState,footer} = useHomeSave(tinaForm,anchor);
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [host, setHost] = useState<HTMLElement>();
  const [source, setSource] = useState('');
  const [target, setTarget] = useState<Target>();
  const [sectionId,setSectionId] = useState('');
  const [preview, setPreview] = useState<HomePreview>();
  const [error, setError] = useState(false);
  const [pageNotice,setPageNotice] = useState<HTMLElement>();
  const issue = !saveState.dirtySinceLastSubmit && saveState.submitError instanceof HomeSaveIssue
    ? saveState.submitError : undefined;
  const location = useMemo(() => issue && homeIssueLocation(issue.path,values),[issue,values]);

  const revealIssue = useCallback(() => {
    if (!location) return;
    if ('target' in location) {
      setPageNotice(undefined);
      setSectionId(location.target.sectionId);
      setTarget({...location.target});
      return;
    }
    if (location.name.startsWith('meta.') && metadata.current) metadata.current.open = true;
    const form = anchor.current?.closest('[data-test^="form:"]');
    const field = form?.querySelector<HTMLElement>(`[name="${CSS.escape(location.name)}"]`);
    const host = field?.closest<HTMLElement>('[data-home-page-field]') ?? field?.parentElement ?? metadata.current;
    setPageNotice(host ?? undefined);
    host?.scrollIntoView({block:'nearest'});
    field?.focus({preventScroll:true});
  }, [location]);

  useEffect(() => {
    if (location) revealIssue();
    else setPageNotice(undefined);
  }, [location,revealIssue]);

  const sectionProblem = issue && location && 'target' in location && target
    && target.sectionId === location.target.sectionId && target.path === location.target.path && target.scope === location.target.scope
    ? {target,message:issue.message} : undefined;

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
    void loadHome(project.locale, abort.signal).then(markup => {
      if (!abort.signal.aborted) setSource(markup);
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => {
      abort.abort();
      dock.remove();
      container.classList.remove('article-editor-dock','home-editor-dock');
    };
  }, [open, project.locale]);

  useEffect(() => {
    if (preview) updateHome(preview, values);
  }, [preview, values]);

  function toggle() {
    setOpen(!open);
    setHost(undefined);
    setSource('');
    setTarget(undefined);
    setPreview(undefined);
    setError(false);
  }

  function selectSection(id: string) {
    setSectionId(id);
    setTarget(undefined);
    const band = preview?.sections.get(id)?.band;
    if (band?.isConnected) band.scrollIntoView({block:'start'});
  }

  return <div ref={anchor}>
    <style>{dockStyles + homeSectionStyles + homeSaveStyles + `
      .home-editor-details { position:relative; flex:none; padding:.45rem .75rem; background:#fff; border-bottom:1px solid #d6dee6; }
      .home-editor-details dl { position:absolute; z-index:2; inset-inline:0; top:100%; display:grid; gap:.3rem;
        margin:0; padding:.75rem; background:#fff; border-bottom:1px solid #d6dee6; max-height:35vh; overflow:auto; }
      .home-editor-details dt { font-weight:600; }
      @media(max-width:820px) { .home-editor-dock { grid-template-rows:minmax(0,11fr) minmax(0,9fr); } }
    `}</style>
    <button className="article-editor-open mb-4" type="button" onClick={toggle} aria-expanded={open}>
      {open ? 'Κλείσιμο προεπισκόπησης' : 'Οπτική επεξεργασία αρχικής'}
    </button>
    <HomeSections tinaForm={tinaForm} values={values} project={project} sectionId={sectionId}
      target={target} problem={sectionProblem} onSection={selectSection}/>
    <details ref={metadata} className="home-section-details">
      <summary>Στοιχεία σελίδας και SEO</summary>
      <HomeMetadataFields tinaForm={tinaForm}/>
      <label>Αναγνωριστικό σελίδας <PageIdentityControls {...props}/></label>
    </details>
    <HomeFieldNotice host={pageNotice} message={issue?.message}/>
    <HomeSaveStatus footer={footer} state={saveState} onFix={location ? revealIssue : undefined}/>
    {error && !host && <p role="alert">Η προεπισκόπηση δεν είναι διαθέσιμη.</p>}
    {open && host && createPortal(<>
      <div className="article-editor-tools">
        <strong>Προεπισκόπηση αρχικής</strong>
        <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>Πλάτος πάνελ</button>
        <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>Κινητό</button>
        <button type="button" onClick={toggle}>Κλείσιμο</button>
      </div>
      <HomePageDetails values={values} locale={project.locale}/>
      {error ? <p role="alert" className="p-3">Δεν ήταν δυνατή η φόρτωση της αρχικής.</p>
        : !source && <p role="status" className="p-3">Φόρτωση προεπισκόπησης…</p>}
      {source && <iframe title="Προεπισκόπηση αρχικής" sandbox="allow-same-origin" data-mobile={mobile || undefined} srcDoc={source}
        onLoad={event => {
          const doc = event.currentTarget.contentDocument;
          if (doc) setPreview(setupHome(doc, next => {setSectionId(next.sectionId); setTarget(next);}));
        }}/>}
    </>, host)}
  </div>;
}
