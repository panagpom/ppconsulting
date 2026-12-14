import {visitorStorageKey,readVisitorState,canAutoPrompt,updateVisitorState} from './visitor-state.mjs';
import type {VisitorStorage,VisitorChange} from './visitor-state.mjs';
import {createNewsletterScheduler} from './newsletter-scheduler';
import {initNewsletterForm} from './newsletter-form';
import {newsletterMessages,newsletterPreferenceMessages} from './newsletter-messages';
import {newsletterPreferenceCookie,readNewsletterPreference,type NewsletterPreference} from '../../../../packages/contracts/newsletter-preference';
const initialized=new WeakSet<HTMLElement>();
const promptedOnPage=new WeakSet<HTMLElement>();
export function resetVisitorControls(root:HTMLElement){
 for(const control of Array.from(root.querySelectorAll<HTMLElement>('[data-newsletter-form], [data-newsletter-open], [data-preferences-open], [data-newsletter-consent-banner]')))control.hidden=true;
 for(const fallback of Array.from(root.querySelectorAll<HTMLElement>('[data-newsletter-fallback]')))fallback.hidden=false;
}

export function initVisitorExperience(root:HTMLElement){
 if(initialized.has(root))return ()=>{};
 initialized.add(root);
 if(!['local','turnstile'].includes(root.dataset.protectionMode??'')||root.dataset.protectionMode==='local'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)||typeof fetch!=='function'||typeof crypto.randomUUID!=='function'){initialized.delete(root);return ()=>{};}
 const key=visitorStorageKey(root.dataset.project!),policy={dismissDays:Number(root.dataset.dismissDays),acceptedDays:Number(root.dataset.acceptedDays)};
 const unavailable:VisitorStorage={getItem(){throw Error('Unavailable')},setItem(){throw Error('Unavailable')},removeItem(){throw Error('Unavailable')}};
 function visitorStorage():VisitorStorage{try{return window.localStorage;}catch{return unavailable;}}
 const messages=newsletterMessages(document.documentElement.lang);
 const consentMessages=newsletterPreferenceMessages(document.documentElement.lang);
 const newsletter=root.querySelector<HTMLDialogElement>('[data-newsletter-dialog]'),preferences=root.querySelector<HTMLDialogElement>('[data-preferences-dialog]');
 const consentBanner=root.querySelector<HTMLElement>('[data-newsletter-consent-banner]');
 const preferenceStatus=preferences?.querySelector<HTMLElement>('[data-preferences-status]');
 const preference=()=>readNewsletterPreference(document.cookie);
 const allowsStorage=()=>Boolean(preferences)&&preference()==='allow';
 const allowsEssentialPrompt=()=>root.hasAttribute('data-essential-prompt')&&preference()==='deny'&&!promptedOnPage.has(root);
 let decidedForPage=false;
 const dialogSupported=typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function';
 const removers:(()=>void)[]=[];const listen=(target:EventTarget,type:string,fn:EventListener)=>{target.addEventListener(type,fn);removers.push(()=>target.removeEventListener(type,fn));};
 const coordinator={busy:false,listeners:new Set<()=>void>()};let stopped=false,memoryAccepted=false,trigger:HTMLElement|null=null;
 function change(action:VisitorChange){return allowsStorage()?updateVisitorState(visitorStorage(),key,action,policy,Date.now()):undefined;}
 function show(dialog:HTMLDialogElement,from:HTMLElement|null,automatic=false){if(!dialogSupported||dialog.open||document.querySelector('dialog[open]'))return false;trigger=from;try{dialog.showModal();const receipt=dialog.querySelector<HTMLElement>('[data-newsletter-receipt]:not([hidden])');const target=receipt??dialog.querySelector<HTMLElement>(automatic?'h2':'input[type="email"]');target?.focus();return true;}catch{return false;}}
 const forms=Array.from(root.querySelectorAll<HTMLFormElement>('[data-newsletter-form]')).map(form=>initNewsletterForm(form,{interest:root.dataset.interest!,coordinator,messages,onAccepted(){memoryAccepted=true;promptedOnPage.add(root);change('accepted');scheduler.stop();forms.forEach(controller=>controller.showReceipt());}}));
 const safeToOpen=()=>!memoryAccepted&&!stopped&&document.visibilityState==='visible'&&!coordinator.busy&&!document.querySelector('dialog[open]')&&!(document.activeElement?.closest('form')||document.activeElement?.matches('input,textarea,select,[contenteditable="true"]'));
 let statusRequest:AbortController|undefined;
 let promptStatus:'unchecked'|'checking'|'allow'|'suppress'='unchecked';
 function canOpen(){
  if(!safeToOpen())return false;
  if(allowsEssentialPrompt())return true;
  if(!allowsStorage()||!canAutoPrompt(readVisitorState(visitorStorage(),key,Date.now()),policy,Date.now()))return false;
  if(promptStatus==='unchecked'){
   promptStatus='checking';
   const request=statusRequest=new AbortController();
   const timeout=setTimeout(()=>request.abort(),2500);
   void fetch('/api/newsletter/prompt-status',{credentials:'same-origin',cache:'no-store',signal:request.signal})
    .then(async response=>{
     const status=response.ok?await response.json():null;
     if(statusRequest===request)promptStatus=status?.active===false?'allow':'suppress';
    })
    .catch(()=>{if(statusRequest===request)promptStatus='suppress';})
    .finally(()=>{clearTimeout(timeout);scheduler.reconsider();});
  }
  return promptStatus==='allow';
 }
 const scheduler=createNewsletterScheduler({delaySeconds:Number(root.dataset.delaySeconds),document,canOpen,open(){
  if(!newsletter||!safeToOpen())return false;
  if(!allowsEssentialPrompt()&&change('autoShown')?.status!=='valid')return false;
  const opened=show(newsletter,document.activeElement instanceof HTMLElement&&document.activeElement!==document.body?document.activeElement:document.querySelector<HTMLElement>('.brand'),true);
  if(opened)promptedOnPage.add(root);
  return opened;
 }});
 for(const form of Array.from(root.querySelectorAll<HTMLElement>('[data-newsletter-form]')))form.hidden=false;
 for(const fallback of Array.from(root.querySelectorAll<HTMLElement>('[data-newsletter-fallback]'))){const inline=Boolean(fallback.parentElement?.querySelector('[data-newsletter-form]'));if(inline||dialogSupported&&newsletter)fallback.hidden=true;}
 for(const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-newsletter-open]'))){if(!dialogSupported||!newsletter)continue;button.hidden=false;listen(button,'click',()=>show(newsletter,button));}
 if(dialogSupported){for(const dialog of [newsletter,preferences])if(dialog){
  for(const button of Array.from(dialog.querySelectorAll('[data-dialog-close]')))listen(button,'click',()=>dialog.close());
  listen(dialog,'close',()=>{if(dialog===newsletter){promptedOnPage.add(root);change('dismissed');}const target=trigger?.isConnected&&trigger.getClientRects().length?trigger:document.querySelector<HTMLElement>('.brand');if(!document.querySelector('dialog[open]'))target?.focus();scheduler.reconsider();});
 }}
 function syncPreference(){
  const choice=preference();
  if(consentBanner)consentBanner.hidden=Boolean(choice)||decidedForPage;
  if(preferenceStatus)preferenceStatus.textContent=choice==='allow'?consentMessages.active:choice==='deny'?consentMessages.inactive:consentMessages.pending;
 }
 function choose(choice:NewsletterPreference){
  const previous=preference();
  document.cookie=newsletterPreferenceCookie(choice,location.protocol==='https:');
  decidedForPage=true;
  if(previous!==choice&&(previous==='allow'||choice==='allow'))try{visitorStorage().removeItem(key);}catch{}
  if(choice==='deny'){
   statusRequest?.abort();statusRequest=undefined;promptStatus='unchecked';
   void fetch('/api/newsletter/prompt-status',{method:'POST',credentials:'same-origin',keepalive:true}).catch(()=>{});
  }
  syncPreference();
  if(!preference()&&preferenceStatus)preferenceStatus.textContent=messages.sessionOnly;
  if(preferences?.open)preferences.close();
  if(root.dataset.autoEligible==='true'&&allowsStorage())scheduler.start();
  scheduler.reconsider();
 }
 for(const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-preferences-open]'))){if(!dialogSupported||!preferences)continue;button.hidden=false;listen(button,'click',()=>{syncPreference();show(preferences,button);});}
 for(const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-newsletter-choice]')))listen(button,'click',()=>choose(button.dataset.newsletterChoice==='allow'?'allow':'deny'));
 syncPreference();
 listen(window,'storage',((event:StorageEvent)=>{if(event.key!==key&&event.key!==null)return;syncPreference();scheduler.reconsider();}) as EventListener);
 listen(document,'visibilitychange',syncPreference);
 for(const type of ['visibilitychange','focusout','focusin'])listen(document,type,()=>scheduler.reconsider());
 // Native close events do not bubble. Defer again after another dialog closes.
 for(const dialog of Array.from(document.querySelectorAll('dialog')))listen(dialog,'close',()=>scheduler.reconsider());
 if(root.dataset.autoEligible==='true'&&dialogSupported&&newsletter){
  const interaction=new AbortController();
  function startAfterInteraction(event:Event){
   if(!event.isTrusted||(!allowsStorage()&&!allowsEssentialPrompt()))return;
   interaction.abort();
   scheduler.start();
  }
  for(const type of ['pointermove','pointerdown','keydown','touchstart','wheel','scroll']){
   window.addEventListener(type,startAfterInteraction,{capture:true,passive:true,signal:interaction.signal});
  }
  removers.push(()=>interaction.abort());
 }
 return ()=>{stopped=true;scheduler.stop();statusRequest?.abort();forms.forEach(f=>f.destroy());removers.forEach(fn=>fn());resetVisitorControls(root);if(newsletter?.open)newsletter.close();if(preferences?.open)preferences.close();initialized.delete(root);};
}
