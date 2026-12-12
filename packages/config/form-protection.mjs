export function publicNewsletterEnabled(infrastructure){
 return infrastructure.newsletterCommissioning!==true && (infrastructure.publicNewsletterEnabled ?? infrastructure.publicFormsEnabled ?? true);
}
export function formProtection(project,preview=false,kind='contact'){
 const enabled=kind==='newsletter'?publicNewsletterEnabled(project.infrastructure):project.infrastructure.publicFormsEnabled!==false;
 if(preview||!enabled)return {mode:'unavailable',siteKey:''};
 if(project.environment==='local')return {mode:'local',siteKey:''};
 const siteKey=project.infrastructure.turnstileSiteKey??'';
 return {mode:siteKey?'turnstile':'unavailable',siteKey};
}
