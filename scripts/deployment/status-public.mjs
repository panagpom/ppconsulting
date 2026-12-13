import {Resolver} from 'node:dns/promises';
import {readContent} from '../../packages/content/read.mjs';
import {localizeContent} from '../../packages/content/localize.mjs';
import {resolveNewsletterExperience} from '../../packages/content/newsletter.mjs';
import {boundedText,check,request,sha} from './status-report.mjs';

const resolver = new Resolver({timeout:2000,tries:1});
const unavailable = (key,message='Public evidence is unavailable.') => check(key,'public','unverified',message);

async function github(target,fetch,token) {
  const pinned=target.status?.github;
  const missing=message=>[unavailable('github.branch',message),unavailable('github.build')];
  if (!pinned) return missing('Pin the intended GitHub repository and production branch.');
  const headers={Accept:'application/vnd.github+json',...(token?{Authorization:`Bearer ${token}`}:{})};
  const repo=`https://api.github.com/repos/${pinned.repository}`;
  let head;
  try {
    const response=await request(fetch,`${repo}/git/ref/heads/${encodeURIComponent(pinned.branch)}`,{headers});
    if(response.ok) head=sha(JSON.parse(await boundedText(response)).object?.sha);
  } catch {return missing('The pinned GitHub branch could not be read.');}
  if(!head) return missing('The pinned GitHub branch is unavailable or access is required.');
  const branch=check('github.branch','public','verified','Read the pinned production branch.',{value:{repository:pinned.repository,branch:pinned.branch,commit:head}});
  try {
    const response=await request(fetch,`${repo}/commits/${head}/check-runs?per_page=100`,{headers});
    if(!response.ok) return [branch,unavailable('github.build')];
    const name=target.application+'-production';
    const details=`https://dash.cloudflare.com/${target.accountId}/workers/services/view/${name}/production/builds/`;
    const run=JSON.parse(await boundedText(response)).check_runs?.find(run=>run.head_sha===head&&run.app?.slug==='cloudflare-workers-and-pages'
      &&run.name===`Workers Builds: ${name}`&&run.details_url?.startsWith(details));
    if(!run) return [branch,unavailable('github.build','No matching Cloudflare build check was found.')];
    if(run.status!=='completed') return [branch,check('github.build','public','needs_action','The build for this commit is still running.',{action:'Wait for the connected Cloudflare build and rerun the report.'})];
    return [branch,run.conclusion==='success'
      ?check('github.build','public','verified','The Cloudflare build for this commit succeeded.',{value:{commit:head}})
      :check('github.build','public','needs_action','The Cloudflare build for this commit did not succeed.',{action:'Inspect the connected Cloudflare build logs.'})];
  } catch {return [branch,unavailable('github.build')];}
}

async function getPage(fetch,origin,path) {
  try {
    const response=await request(fetch,origin+path);
    if(response.ok&&response.headers.get('content-type')?.includes('text/html')) return await boundedText(response);
    await response.body?.cancel();
  } catch {return undefined;}
}

function formCheck(key,html,marker,expected,siteKey) {
  if(html===undefined) return unavailable(key);
  const forms=[...html.matchAll(/<form\b[^>]*>/gi)].map(match=>match[0]).filter(tag=>marker.test(tag));
  const protectedForms=forms.length>0&&forms.every(tag=>/\bdata-protection-mode="turnstile"/.test(tag)&&tag.includes(`data-protection-key="${siteKey}"`))&&Boolean(siteKey);
  const matches=expected?protectedForms:forms.length===0;
  return check(key,'public',matches?'verified':'needs_action',matches?
    (expected?'Expected form and Turnstile client configuration are visible.':'The form is absent on the tested page as configured.'):'Public form state or Turnstile markup differs from the target.',
    matches?{}:{action:'Compare the active deployment with the production target.'});
}

async function dnsStatus(origin,resolveDns,mailDomain) {
  const hostname=new URL(origin).hostname;
  return await Promise.all([
    (async()=>{
      try {const records=await resolveDns(hostname,'A');return records.length?check('dns.site','public','verified','The hostname resolves to IPv4 addresses.'):unavailable('dns.site');}
      catch {return unavailable('dns.site','Public IPv4 DNS could not be resolved.');}
    })(),
    (async()=>{
      if(!mailDomain)return check('dns.dmarc','public','not_applicable','The target does not send production email.');
      try {
        const records=await resolveDns(`_dmarc.${mailDomain}`,'TXT');
        const entries=records.map(parts=>parts.join('')).filter(record=>/^v=DMARC1\s*;/.test(record));
        if(entries.length===1&&/(?:^|;)\s*p=(none|quarantine|reject)\s*(;|$)/i.test(entries[0])) return check('dns.dmarc','public','verified','One DMARC policy is published in DNS.');
        return check('dns.dmarc','public','needs_action','No single DMARC policy record was found.',{action:'Inspect the sending domain’s DMARC DNS record.'});
      } catch(error) {
        if(['ENODATA','ENOTFOUND'].includes(error?.code))return check('dns.dmarc','public','needs_action','The domain has no DMARC TXT record.',{action:'Inspect the sending domain’s DMARC DNS record.'});
        return unavailable('dns.dmarc','The public DNS check did not complete.');
      }
    })(),
  ]);
}

async function cmsRoute(fetch,origin,expectedIssuer) {
  try {
    const response=await request(fetch,origin+'/cms');
    const location=response.headers.get('location');
    await response.body?.cancel();
    if(response.status>=300&&response.status<400&&location) {
      const redirect=new URL(location,origin);
      if(expectedIssuer&&redirect.origin===new URL(expectedIssuer).origin&&redirect.pathname.startsWith('/cdn-cgi/access/'))return check('tina.route','public','verified','The CMS entry redirects to the configured Access issuer.');
    }
    if(response.ok)return check('tina.route','public','needs_action','The CMS route responded without an Access redirect.',{action:'Verify Cloudflare Access coverage for the CMS entry.'});
    return unavailable('tina.route','The tested CMS entry could not be verified.');
  } catch {return unavailable('tina.route');}
}

export async function collectPublicStatus(target,{fetch=globalThis.fetch,resolveDns=(name,type)=>resolver.resolve(name,type),token,now=()=>new Date()}={}) {
  const {locale,infrastructure:i}=target.project;
  const siteUrl=new URL(target.project.siteUrl).origin;
  const senderDomain=i.sender.match(/@([a-z0-9.-]+)>?$/i)?.[1];
  const mailDomain=i.sendingEnabled?(senderDomain??new URL(siteUrl).hostname):undefined;
  let content;
  try {content=localizeContent(readContent('.',target.project,{now:now()}),locale,target.project);}
  catch { /* Report the missing projection without copying validation details. */ }
  const privacyPath=content?.pages.find(page=>page.contentId==='privacy')?.path;
  const homePath=content?.pages.find(page=>page._template==='home')?.path??`/${locale}`;
  const contactPath=content?.pages.find(page=>page._template==='contact')?.path;
  const newsletter=content&&resolveNewsletterExperience(content.settings,target.project,{locale,privacyHref:privacyPath??null,pageKind:'home'});
  const [branch,dns,editor,home,contact,privacy]=await Promise.all([
    github(target,fetch,token),dnsStatus(siteUrl,resolveDns,mailDomain),cmsRoute(fetch,siteUrl,i.accessIssuer),
    getPage(fetch,siteUrl,homePath),contactPath?getPage(fetch,siteUrl,contactPath):undefined,privacyPath?getPage(fetch,siteUrl,privacyPath):undefined,
  ]);
  const observedAt=now().toISOString();
  const checks=[...branch,...dns,
    home!==undefined?check('site.https','public','verified','The production page responded with HTML over HTTPS.'):unavailable('site.https','The production page did not return HTML.'),
    formCheck('site.contact',contact,/\bid="contact-form"/,i.publicFormsEnabled,i.turnstileSiteKey),
    content?formCheck('site.newsletter',home,/\bdata-newsletter-form(?:[\s=>])/,Boolean(newsletter?.canSubmit&&(newsletter.modalEnabled||newsletter.footerMode==='inline')),i.turnstileSiteKey)
      :unavailable('site.newsletter','The production content projection could not be read.'),editor];
  if(!content) checks.push(check('site.content','local','needs_action','The production content projection could not be read.',{action:'Validate the canonical content and selected production target.'}));
  if(i.publicFormsEnabled&&i.contactRetentionMonths){
    const phrase=locale==='el'?`Η περίοδος διατήρησης είναι ${i.contactRetentionMonths} ${i.contactRetentionMonths===1?'μήνας':'μήνες'}`:`The retention period is ${i.contactRetentionMonths} ${i.contactRetentionMonths===1?'month':'months'}`;
    checks.push(privacy===undefined?unavailable('site.retention'):privacy.includes(phrase)
      ?check('site.retention','public','verified','The public privacy notice displays the configured contact period.',{value:{months:i.contactRetentionMonths}})
      :check('site.retention','public','needs_action','The configured contact period was not found on the privacy page.',{action:'Verify the production privacy notice.'}));
  }
  return checks.map(item=>({...item,observedAt}));
}
