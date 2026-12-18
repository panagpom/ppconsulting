import {useEffect, useRef, useState} from 'react';
import type {ProjectConfig} from '../../packages/config/project.mjs';
import {moveSection, removeSection, setSectionEnabled, type CompositionDraft} from '../../packages/content/composition.mjs';
import {sectionDefinitions, sectionEnabled} from '../../packages/content/section-registry.mjs';
import {setSectionVariant} from '../../packages/content/section-items.mjs';
import type {SectionType, Surface} from '../../packages/content/types';
import {appendSection, applyComposition, appearanceChildFields, availableSections, copyChildFields, RegisteredFields, sectionControlState} from './composition';
import {editorPath, type Target} from './home-preview';
import {HomeFieldNotice, homeInputSelector} from './home-save';
import {SectionItemsControls} from './section-items';
import {SectionMediaControls} from './section-media';

type Pane = 'copy' | 'appearance';
type Section = CompositionDraft['sections'][number];

const names: Record<string,string> = {
  hero:'Εισαγωγή', services:'Υπηρεσίες', people:'Ποιοι είμαστε', stats:'Η εμπειρία μας',
  insights:'Άρθρα', closing:'Επικοινωνία', perspective:'Η οπτική μας', approach:'Ο τρόπος μας', questions:'Συχνές ερωτήσεις',
};
const types: Record<string,string> = {
  hero:'Εισαγωγή', 'rich-text':'Κείμενο', 'offering-list':'Λίστα υπηρεσιών', 'people-list':'Ομάδα',
  'article-list':'Λίστα άρθρων', cta:'Πρόσκληση σε ενέργεια', faq:'Συχνές ερωτήσεις', steps:'Βήματα',
  'media-text':'Εικόνα και κείμενο', gallery:'Συλλογή εικόνων', 'room-list':'Δωμάτια',
};
const surfaces: Record<Surface,string> = {default:'Προεπιλογή', muted:'Απαλή', accent:'Με έμφαση'};
const variants: Record<string,string> = {
  default:'Προεπιλογή', editorial:'Εκδοτική διάταξη', split:'Δύο στήλες', orbit:'Κύκλος 360°',
  reversed:'Εικόνα στην απέναντι πλευρά', digest:'Σύνοψη άρθρων', metrics:'Αριθμοί',
  expanded:'Ανοιχτές απαντήσεις', cards:'Κάρτες', featured:'Με προεξέχουσα εικόνα',
};
const labels: Record<string,string> = {
  title:'Τίτλος', eyebrow:'Υπέρτιτλος', description:'Εισαγωγικό κείμενο', body:'Κείμενο',
  contactTitle:'Τίτλος επικοινωνίας', link:'Κουμπί ή σύνδεσμος', image:'Πληροφορίες εικόνας',
  label:'Κείμενο συνδέσμου', href:'Προορισμός συνδέσμου', caption:'Λεζάντα', alt:'Περιγραφή εικόνας',
  icon:'Εικονίδιο', question:'Ερώτηση', answer:'Απάντηση', items:'Στοιχεία ενότητας',
  colorScheme:'Χρωματικός συνδυασμός κειμένου', backgroundColor:'Προσαρμοσμένο χρώμα φόντου',
  imageEnabled:'Εμφάνιση εικόνας', backgroundImage:'Εικόνα φόντου', secondaryImage:'Δεύτερη φωτογραφία',
  imagePosition:'Θέση εικόνας σε υπολογιστή', imagePositionMobile:'Θέση εικόνας σε κινητό',
  imageOpacity:'Αδιαφάνεια εικόνας σε υπολογιστή', imageOpacityMobile:'Αδιαφάνεια εικόνας σε κινητό',
  overlayOpacity:'Αδιαφάνεια επικάλυψης',
};
const options: Record<string,string> = {
  auto:'Αυτόματος', light:'Ανοιχτόχρωμη ενότητα', center:'Κέντρο', 'left center':'Αριστερά',
  'right center':'Δεξιά', top:'Πάνω', bottom:'Κάτω', '50% 50%':'Κέντρο (50%)', '65% center':'Δεξιότερα (65%)',
  conversation:'Συνομιλία', briefcase:'Χαρτοφύλακας', 'arrow-right':'Βέλος', mail:'Φάκελος',
  funding:'Χρηματοδότηση', accounting:'Λογιστική', payroll:'Μισθοδοσία', advice:'Συμβουλευτική',
};

function sectionName(section: Section, values: CompositionDraft) {
  const title = values.copy?.sections.find(copy => copy.id === section.id)?.title;
  return names[section.id] ?? (typeof title === 'string' && title.trim()
    ? title.replaceAll('\n', ' ') : types[section._template.replaceAll('_','-')]);
}

function greekField(field: any) {
  const name = field.name.split('.').at(-1);
  return {
    ...field,
    label:labels[name] ?? field.label,
    ...(field.options?.every((option: any) => typeof option === 'string') ? {
      options:field.options.map((value: string) => ({value, label:options[value] ?? value})),
    } : {}),
    ...(field.fields ? {fields:field.fields.map(greekField)} : {}),
    ...(['imageOpacity','imageOpacityMobile','overlayOpacity'].includes(name) ? {description:'Τιμή από 0 έως 1.'} : {}),
  };
}

function NativeHomeFields({tinaForm, fields}: {tinaForm:any; fields:any[]}) {
  return <>{fields.map(field => <div data-home-field={field.name} key={field.name}>
    <RegisteredFields tinaForm={tinaForm} fields={[field]}/>
  </div>)}</>;
}

function HomeLinkList({tinaForm, field, copy}: {tinaForm:any; field:any; copy:any}) {
  const key = field.name.split('.').at(-1);
  const orbit = key === 'orbit';
  const entries = copy[key] ?? [];
  const icons = ['funding','accounting','payroll','advice'];
  const update = (items: any[]) => tinaForm.finalForm.change(field.name, items);
  function move(index: number, destination: number) {
    const next = [...entries];
    next.splice(destination,0,next.splice(index,1)[0]);
    update(next);
  }
  return <details className="home-section-details" data-home-field={field.name}>
    <summary>{orbit ? 'Σύνδεσμοι υπηρεσιών' : 'Κουμπιά εισαγωγής'}</summary>
    {entries.map((entry: any,index: number) => <fieldset key={index} className="home-section-item">
      <legend>{entry.label || `Σύνδεσμος ${index + 1}`}</legend>
      <NativeHomeFields tinaForm={tinaForm} fields={field.fields.map((child: any) => ({
        ...child, name:`${field.name}.${index}.${child.name}`,
      }))}/>
      <div className="home-section-actions">
        <button type="button" disabled={!index} onClick={() => move(index,index-1)}>Πάνω</button>
        <button type="button" disabled={index === entries.length-1} onClick={() => move(index,index+1)}>Κάτω</button>
        <button type="button" onClick={() => update(entries.filter((_:unknown, i:number) => i !== index))}>Αφαίρεση συνδέσμου</button>
      </div>
    </fieldset>)}
    <button type="button" className="home-section-button" disabled={entries.length >= (orbit ? 4 : 2)}
      onClick={() => update([...entries,{label:'Νέος σύνδεσμος',href:'/contact',...(orbit ? {
        description:'Περιγραφή υπηρεσίας',icon:icons.find(icon => !entries.some((entry: any) => entry.icon === icon)) ?? icons[0],
      } : {})}])}>Προσθήκη συνδέσμου</button>
  </details>;
}

function HomeContent({tinaForm, section, values, project}: {
  tinaForm:any; section:Section; values:CompositionDraft; project:ProjectConfig;
}) {
  const index = values.copy?.sections.findIndex(entry => entry.id === section.id) ?? -1;
  if (index < 0) return null;
  const copy = values.copy.sections[index];
  const field = tinaForm.fields.find((item: any) => item.name === 'copy')?.fields?.find((item: any) => item.name === 'sections');
  if (!field) return null;
  const fields = copyChildFields({...field,name:'copy.sections'},copy,index).map(greekField);
  return <>
    {fields.map((entry: any) => {
      if (entry.type !== 'object') {
        return <NativeHomeFields key={entry.name} tinaForm={tinaForm}
          fields={[entry.name.endsWith('.title') ? {...entry,component:'textarea'} : entry]}/>;
      }
      if (entry.name.endsWith('.items')) {
        return <div key={entry.name}>
          <NativeHomeFields tinaForm={tinaForm} fields={[{...entry,uiLocale:'el'}]}/>
          <SectionItemsControls tinaForm={tinaForm} sectionId={section.id} locale={project.locale} uiLocale="el"/>
        </div>;
      }
      if (entry.list) return <HomeLinkList key={entry.name} tinaForm={tinaForm} field={entry} copy={copy}/>;
      if (entry.name.endsWith('.image')) return null;
      return <fieldset key={entry.name} className="home-section-item">
        <legend>{entry.label}</legend>
        <NativeHomeFields tinaForm={tinaForm} fields={entry.fields.map((child: any) => ({...child,name:`${entry.name}.${child.name}`}))}/>
      </fieldset>;
    })}
    {section._template.replaceAll('_','-') === 'media-text' && <fieldset className="home-section-item" data-home-field="section-media">
      <legend>Φωτογραφία ενότητας</legend>
      <SectionMediaControls tinaForm={tinaForm} sectionId={section.id} uiLocale="el"/>
      {section.media && <NativeHomeFields tinaForm={tinaForm}
        fields={fields.find((entry: any) => entry.name.endsWith('.image'))?.fields.map((child: any) => ({
          ...child,name:`copy.sections.${index}.image.${child.name}`,
        })) ?? []}/>}
    </fieldset>}
  </>;
}

type Run = (operation: (draft: CompositionDraft) => CompositionDraft) => void;
function HomeAppearance({tinaForm, section, index, sectionState, run}: {
  tinaForm:any; section:Section; index:number; sectionState:ReturnType<typeof sectionControlState>; run:Run;
}) {
  const referenceField = tinaForm.fields.find((field: any) => field.name === 'sections');
  const fields = appearanceChildFields(referenceField,index,section.variant === 'split').map(greekField);
  const firstImage = fields.find((field: any) => field.name.endsWith('.backgroundImage'));
  if (section.variant === 'split' && firstImage) firstImage.label = 'Πρώτη φωτογραφία';
  const primary = fields.filter((field: any) => /\.(imageEnabled|backgroundImage|secondaryImage)$/.test(field.name));
  const advanced = fields.filter((field: any) => !primary.includes(field));
  const definition = sectionDefinitions.find(entry => entry.type === section._template.replaceAll('_','-'))!;
  return <>
    <label className="home-section-visibility" data-home-field={`sections.${index}.enabled`}>
      <input type="checkbox" checked={section.enabled !== false} disabled={sectionState.required}
        onChange={event => run(draft => setSectionEnabled(draft, section.id, event.target.checked))}/>
      Εμφάνιση ενότητας
    </label>
    <div className="home-section-selects">
      <label data-home-field={`sections.${index}.appearance.surface`}>Επιφάνεια φόντου
        <select value={section.appearance?.surface ?? 'default'} onChange={event => {
          const surface = event.target.value as Surface;
          run(draft => ({...draft, sections:draft.sections.map(entry => entry.id === section.id
            ? {...entry,appearance:{...entry.appearance,surface}} : entry)}));
        }}>
          {Object.entries(surfaces).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label data-home-field={`sections.${index}.variant`}>Διάταξη
        <select value={section.variant} onChange={event => run(draft => setSectionVariant(draft,section.id,event.target.value))}>
          {definition.variants.map(value => <option key={value} value={value}>{variants[value] ?? value}</option>)}
        </select>
      </label>
    </div>
    <NativeHomeFields tinaForm={tinaForm} fields={primary}/>
    <details className="home-section-details">
      <summary>Προχωρημένες ρυθμίσεις εμφάνισης</summary>
      <NativeHomeFields tinaForm={tinaForm} fields={advanced}/>
    </details>
  </>;
}

export function HomeSections({tinaForm, values, project, sectionId, target, problem, onSection}: {
  tinaForm:any; values:CompositionDraft; project:ProjectConfig; sectionId:string; target?:Target; onSection:(id:string)=>void;
  problem?:{target:Target; message:string};
}) {
  const [pane,setPane] = useState<Pane>('copy');
  const [pending,setPending] = useState('');
  const [error,setError] = useState('');
  const [noticeHost,setNoticeHost] = useState<HTMLElement>();
  const panel = useRef<HTMLDivElement>(null);
  const sections = values.sections ?? [];
  const selected = sections.find(section => section.id === sectionId);
  const desiredPane = target?.scope === 'appearance' ? 'appearance' : 'copy';

  useEffect(() => {
    if (target) setPane(desiredPane);
  }, [target,desiredPane]);

  useEffect(() => {
    setNoticeHost(undefined);
    if (!target || target.sectionId !== sectionId || pane !== desiredPane) return;
    const container = panel.current;
    if (!container) return;
    const index = sections.findIndex(section => section.id === sectionId);
    const copyIndex = values.copy?.sections.findIndex(copy => copy.id === sectionId);
    const shared = target.path === 'variant' || target.path === 'enabled';
    const path = target.scope === 'appearance' ? `sections.${index}.${shared ? '' : 'appearance.'}${target.path}`
      : target.scope === 'copy' ? `copy.sections.${copyIndex}.${editorPath(target,values)}` : 'section-media';
    const wrapper = container.querySelector<HTMLElement>(`[data-home-field="${CSS.escape(path)}"]`);
    const item = target.path.startsWith('items.') ? target.path.split('.')[1] : '';
    const itemAttribute = target.scope === 'media' ? 'data-section-media' : 'data-item-copy-id';
    const fallback = item && container.querySelector<HTMLElement>(`[${itemAttribute}="${CSS.escape(item)}"]`);
    const focus = wrapper || fallback || container;
    let ancestor = focus.closest('details');
    while (ancestor && container.contains(ancestor)) {
      ancestor.open = true;
      ancestor = ancestor.parentElement?.closest('details') ?? null;
    }
    focus.scrollIntoView({block:'nearest'});
    const itemPath = item && target.scope === 'copy' ? `copy.sections.${copyIndex}.${editorPath(target,values)}` : '';
    const input = (itemPath && focus.querySelector<HTMLElement>(`[name="${CSS.escape(itemPath)}"]`))
      || (focus !== container && focus.querySelector<HTMLElement>(homeInputSelector)) || container;
    input.focus({preventScroll:true});
    if (problem?.target === target) setNoticeHost(focus);
  // Focus only when a preview selection changes, not while the editor is typing.
  }, [target,pane,sectionId,desiredPane,problem?.target]);

  const run: Run = operation => {
    try {
      applyComposition(tinaForm.finalForm,operation);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  return <section className="home-section-list" aria-labelledby="home-section-heading">
    <h2 id="home-section-heading">Ενότητες αρχικής</h2>
    {error && <p role="alert">{error}</p>}
    <HomeFieldNotice host={noticeHost} message={problem?.message}/>
    <ul>
      {sections.map((section,index) => {
        const name = sectionName(section,values);
        const active = section === selected;
        const state = sectionControlState(values,index);
        const definition = sectionDefinitions.find(entry => entry.type === section._template.replaceAll('_','-'))!;
        return <li key={section.id} data-section-id={section.id}>
          <button type="button" className="home-section-row" aria-expanded={active}
            aria-controls={active ? 'home-section-panel' : undefined}
            onClick={() => {setPane('copy'); setPending(''); onSection(active ? '' : section.id);}}>
            <span>{name}</span>
            <small>{!sectionEnabled(definition,project) ? 'Ανενεργή' : section.enabled === false ? 'Κρυφή' : 'Ορατή'}</small>
            <span aria-hidden="true">{active ? '−' : '+'}</span>
          </button>
          {active && <div id="home-section-panel" ref={panel} tabIndex={-1} className="home-section-panel">
            <div className="home-section-panes" role="group" aria-label={`Πεδία ενότητας ${name}`}>
              <button type="button" aria-pressed={pane === 'copy'} onClick={() => setPane('copy')}>Περιεχόμενο</button>
              <button type="button" aria-pressed={pane === 'appearance'} onClick={() => setPane('appearance')}>Εμφάνιση</button>
            </div>
            <div data-home-pane={pane}>
              {pane === 'copy'
                ? <HomeContent tinaForm={tinaForm} section={section} values={values} project={project}/>
                : <HomeAppearance tinaForm={tinaForm} section={section} index={index} sectionState={state} run={run}/>}
            </div>
            {!state.required && <div className="home-section-actions">
              <button type="button" disabled={state.upDisabled} onClick={() => run(draft => moveSection(draft,section.id,'up'))}>Μετακίνηση πάνω</button>
              <button type="button" disabled={state.downDisabled} onClick={() => run(draft => moveSection(draft,section.id,'down'))}>Μετακίνηση κάτω</button>
              <button type="button" onClick={() => setPending(section.id)}>Αφαίρεση ενότητας</button>
            </div>}
            {pending === section.id && <div className="home-section-actions" role="group" aria-label="Επιβεβαίωση αφαίρεσης">
              <p>Να αφαιρεθεί η ενότητα μαζί με το περιεχόμενό της;</p>
              <button type="button" onClick={() => {
                run(draft => removeSection(draft,section.id));
                setPending('');
              }}>Επιβεβαίωση</button>
              <button type="button" onClick={() => setPending('')}>Ακύρωση</button>
            </div>}
          </div>}
        </li>;
      })}
    </ul>
    {sections.length > 0 && <label className="home-section-add">Προσθήκη ενότητας{selected ? ` μετά την ενότητα «${sectionName(selected,values)}»` : ''}
      <select value="" onChange={event => {
        if (!event.target.value) return;
        const afterId = selected?.id ?? sections.at(-1)!.id;
        const type = event.target.value as SectionType;
        run(draft => {
          const next = appendSection(draft,type,afterId,project.locale);
          const added = next.sections.find(section => !sections.some(old => old.id === section.id));
          if (added) onSection(added.id);
          return next;
        });
        setPane('copy');
      }}>
        <option value="">Επιλογή τύπου ενότητας</option>
        {availableSections(project.articles,project).map(entry => <option key={entry.type} value={entry.type}>{types[entry.type]}</option>)}
      </select>
    </label>}
  </section>;
}

export const homeSectionStyles = `
.home-section-list { margin-block:1.25rem; color:var(--cms-ink); }
.home-section-list > h2 { margin:0 0 .65rem; font-size:1.125rem; font-weight:700; }
.home-section-list > ul { list-style:none; margin:0; padding:0; display:grid; gap:.45rem; }
.home-section-list > ul > li { border:1px solid var(--cms-line); border-radius:var(--cms-radius); background:var(--cms-surface); overflow:hidden; }
.home-section-row { width:100%; min-height:2.75rem; display:grid; grid-template-columns:minmax(0,1fr) auto 1rem; gap:.6rem; align-items:center;
  text-align:start; padding:.55rem .75rem; font-weight:600; }
.home-section-row > span:first-child { overflow-wrap:anywhere; }
.home-section-row:is(:hover,[aria-expanded=true]) { background:var(--cms-selection); color:var(--cms-accent); }
.home-section-row small { font-size:.75rem; font-weight:500; color:var(--cms-muted); }
.home-section-panel { padding:.85rem; border-top:1px solid var(--cms-line); }
.home-section-panes { display:flex; gap:.25rem; padding:.2rem; background:var(--cms-canvas); border-radius:var(--cms-radius); margin-bottom:.9rem; }
.home-section-panes button { flex:1; padding:.45rem .5rem; border-radius:var(--cms-radius); font-weight:600; min-width:0; overflow-wrap:anywhere; }
.home-section-panes button[aria-pressed=true] { background:var(--cms-surface); color:var(--cms-accent); box-shadow:var(--cms-shadow); }
.home-section-item,.home-section-details { border:1px solid var(--cms-line); border-radius:var(--cms-radius); padding:.6rem; margin-bottom:.75rem; min-width:0; }
.home-section-item legend { font-weight:600; }
.home-section-details > summary { cursor:pointer; font-weight:600; }
.home-section-details[open] > summary { margin-bottom:.7rem; }
.home-section-actions { display:flex; flex-wrap:wrap; gap:.6rem; padding-top:.45rem; }
.home-section-actions button,.home-section-button { padding:.35rem .5rem; border:1px solid var(--cms-line); border-radius:var(--cms-radius); font-size:.8rem; }
.home-section-actions button:disabled,.home-section-button:disabled { opacity:.5; }
.home-section-visibility { display:flex; align-items:center; gap:.5rem; margin-bottom:.85rem; }
.home-section-selects { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); gap:.65rem; margin-bottom:.85rem; }
.home-section-selects label,.home-section-add { display:grid; gap:.3rem; font-weight:600; }
.home-section-selects select,.home-section-add select { border:1px solid var(--cms-line); border-radius:var(--cms-radius); width:100%; padding:.45rem; background:var(--cms-surface); font-weight:400; }
.home-section-add { margin-top:.85rem; }
.home-section-row:focus-visible { outline-offset:-3px; }
`;
