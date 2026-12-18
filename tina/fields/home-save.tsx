import {useEffect, useId, useState, type RefObject} from 'react';
import {createPortal} from 'react-dom';

type SaveState = {
  pristine:boolean;
  submitting:boolean;
  submitSucceeded?:boolean;
  submitError?:unknown;
  dirtySinceLastSubmit?:boolean;
};

export function useHomeSave(tinaForm: any, anchor: RefObject<HTMLElement>) {
  const [state,setState] = useState<SaveState>(() => tinaForm.finalForm.getState());
  const [footer,setFooter] = useState<HTMLElement>();

  useEffect(() => tinaForm.finalForm.subscribe(setState,{
    pristine:true, submitting:true, submitSucceeded:true, submitError:true, dirtySinceLastSubmit:true,
  }), [tinaForm.finalForm]);

  useEffect(() => {
    // Keep Tina's native action and keyboard shortcut so branch checks and protected-branch flows still run.
    const form = anchor.current?.closest('[data-test^="form:"]');
    const actions = form?.parentElement?.parentElement;
    const nativeSave = Array.from(actions?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .find(button => !form?.contains(button) && button.textContent?.trim() === tinaForm.buttons.save);
    const controls = nativeSave?.parentElement;
    const bar = controls?.parentElement;
    if (!nativeSave || !controls || !bar) return;
    const originalLabel = nativeSave.getAttribute('aria-label');
    nativeSave.setAttribute('aria-label','Αποθήκευση');
    nativeSave.dataset.homeSaveAction = '';
    controls.dataset.homeSaveControls = '';
    bar.dataset.homeSaveBar = '';
    setFooter(controls);
    return () => {
      if (originalLabel === null) nativeSave.removeAttribute('aria-label');
      else nativeSave.setAttribute('aria-label',originalLabel);
      delete nativeSave.dataset.homeSaveAction;
      delete controls.dataset.homeSaveControls;
      delete bar.dataset.homeSaveBar;
    };
  }, [anchor,tinaForm]);

  return {state,footer};
}

export function HomeSaveStatus({footer,state,onFix}: {footer?:HTMLElement;state:SaveState;onFix?:()=>void}) {
  if (!footer) return null;
  const label = state.submitting ? 'Γίνεται αποθήκευση…'
    : !state.pristine ? 'Μη αποθηκευμένες αλλαγές'
    : state.submitSucceeded ? 'Οι αλλαγές αποθηκεύτηκαν' : 'Χωρίς εκκρεμείς αλλαγές';
  return createPortal(<div className="home-save-status">
    <span role="status" data-home-save-dirty={!state.pristine}>{label}</span>
    {!state.submitting && onFix && <button type="button" onClick={onFix}>Μετάβαση στο πεδίο με σφάλμα</button>}
  </div>,footer);
}

export const homeInputSelector = 'input:not([type=hidden]), textarea, select, [contenteditable=true]';

export function HomeFieldNotice({host,message}: {host?:HTMLElement;message?:string}) {
  const id = useId();
  useEffect(() => {
    if (!host || !message) return;
    const control = host.matches(homeInputSelector) ? host : host.querySelector<HTMLElement>(homeInputSelector);
    if (!control) return;
    const describedBy = control.getAttribute('aria-describedby');
    const invalid = control.getAttribute('aria-invalid');
    control.setAttribute('aria-describedby',[describedBy,id].filter(Boolean).join(' '));
    control.setAttribute('aria-invalid','true');
    const focus = requestAnimationFrame(() => {
      control.scrollIntoView({block:'nearest'});
      control.focus({preventScroll:true});
    });
    return () => {
      cancelAnimationFrame(focus);
      if (describedBy === null) control.removeAttribute('aria-describedby');
      else control.setAttribute('aria-describedby',describedBy);
      if (invalid === null) control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid',invalid);
    };
  }, [host,message,id]);

  return host && message ? createPortal(<p className="home-field-notice" id={id} role="alert">{message}</p>,host) : null;
}

export const homeSaveStyles = `
[data-home-save-bar] { height:auto; min-height:4rem; padding-block:.45rem; }
[data-home-save-controls] { flex-wrap:wrap; }
[data-home-save-action] { font-size:0; }
[data-home-save-action]::after { content:attr(aria-label); font-size:.875rem; line-height:1.2; }
.home-save-status { order:-1; margin-inline-end:auto; font-size:.8rem; color:var(--cms-muted); }
.home-save-status [data-home-save-dirty="true"] { font-weight:600; color:#7c4314; }
.home-save-status button { display:block; text-decoration:underline; text-underline-offset:.15em; color:var(--cms-danger); }
.home-field-notice { color:var(--cms-danger); background:var(--cms-danger-surface); border-inline-start:3px solid var(--cms-danger);
  border-radius:var(--cms-radius); padding:.45rem .6rem; margin:.35rem 0 .75rem; font-size:.875rem; }
@media(max-width:620px) { [data-home-save-controls] .home-save-status { flex:0 0 100%; } }
`;
