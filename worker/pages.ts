import { escapeHtml } from '../packages/contracts';
import theme from '../packages/design-system/themes/advisory.json';
import type { Env } from './types';
interface PageOptions { language?: 'en' | 'el'; status?: number; home?: string; referrerPolicy?: 'no-referrer' | 'strict-origin'; turnstile?: boolean }
export function html(title: string, content: string, script = '', styles = '', options: PageOptions = {}) {
  const nonce = crypto.randomUUID();
  const {language = 'en', status = 200, home = '/', referrerPolicy = 'no-referrer', turnstile = false} = options;
  const challenge = turnstile ? ' https://challenges.cloudflare.com' : '';
  const challengeScript = turnstile ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" defer></script>' : '';
  const backLabel = language === 'el' ? 'Επιστροφή στον ιστότοπο' : 'Back to website';
  return new Response(
    `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>${challengeScript}<style nonce="${nonce}">body{font:16px/1.65 system-ui;background:#f5f4ed;color:#28382c;margin:0}main{max-width:900px;margin:60px auto;padding:24px}h1{font:48px Georgia}a{color:inherit}input,textarea,select,button{font:inherit;padding:10px;margin:7px 0}label{display:block}input,textarea{max-width:100%;box-sizing:border-box}button{background:#28382c;color:white;border:0;cursor:pointer}article{border:1px solid #ccd2c1;padding:24px;margin:20px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}.actions{display:flex;gap:12px;flex-wrap:wrap}${styles}</style></head><body><main><a href="${escapeHtml(home)}">← ${backLabel}</a><h1>${escapeHtml(title)}</h1>${content}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html;charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': referrerPolicy,
        'X-Robots-Tag': 'noindex',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'${challenge}; connect-src 'self'${challenge}; ${turnstile ? `frame-src${challenge}; ` : ''}form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      },
    },
  );
}
const {canvas, ink, accent, surfaceSoft} = theme.primitiveColors;
const newsletterPageStyles = `
body{background:${surfaceSoft};color:${ink}}main{box-sizing:border-box;max-width:38rem;margin:clamp(1rem,8vw,5rem) auto;padding:clamp(1.25rem,5vw,3rem);background:${canvas}}
h1{font:600 clamp(1.75rem,5vw,2.5rem)/1.2 system-ui;margin-block:1.75rem 1rem}
a{color:${accent};display:inline-flex;align-items:center;min-height:44px}
button{background:${accent};padding:.75rem 1.125rem;min-height:44px}a:focus-visible,button:focus-visible{outline:2px solid ${accent};outline-offset:3px}
`;
export function newsletterPage(title:string, content:string, home='/el', status=200, turnstile=false) {
  // Keep the link's query string private while allowing native POSTs to carry their Origin.
  return html(title,content,'',newsletterPageStyles,{language:'el',home,status,referrerPolicy:'strict-origin',turnstile});
}
type NewsletterAction = 'confirm' | 'unsubscribe';
export function newsletterLinkError(kind:NewsletterAction, home='/el') {
  const guidance = kind === 'confirm'
    ? 'Χρησιμοποιήστε τον πιο πρόσφατο σύνδεσμο από το email σας ή επιστρέψτε στον ιστότοπο για να ζητήσετε νέα εγγραφή.'
    : 'Χρησιμοποιήστε τον σύνδεσμο από το πιο πρόσφατο email μας ή επικοινωνήστε μαζί μας για να καταργήσετε την εγγραφή σας.';
  return newsletterPage('Ο σύνδεσμος δεν είναι έγκυρος ή έχει λήξει', `<p>${guidance}</p>`, home, 400);
}
export function tokenPage(kind: NewsletterAction, token: string, home='/el', offerNewsletterPreference=false) {
  if (!token) return newsletterLinkError(kind,home);
  const title = kind === 'confirm' ? 'Επιβεβαίωση εγγραφής' : 'Κατάργηση εγγραφής';
  const description = kind === 'confirm'
    ? 'Επιβεβαιώστε ότι θέλετε να λαμβάνετε το newsletter της PPConsulting.'
    : 'Πατήστε το κουμπί για να σταματήσετε να λαμβάνετε το newsletter της PPConsulting.';
  const preference = offerNewsletterPreference && kind === 'confirm'
    ? '<label><input type="checkbox" name="remember_newsletter" value="1"> Επιτρέπω τις προαιρετικές ρυθμίσεις του newsletter, ώστε ο browser να θυμάται την επιλογή μου και να κρύβει την αυτόματη πρόσκληση όσο είμαι συνδρομητής.</label><p><a href="/el/privacy#privacy_details">Δείτε τι αποθηκεύεται και για πόσο.</a></p>'
    : '';
  return newsletterPage(title,
    `<p>${description}</p><form method="post" action="/api/newsletter/${kind}"><input type="hidden" name="token" value="${escapeHtml(token)}">${preference}<button>${title}</button></form>`,home);
}
export function adminPage(env: Env) {
  return html(
    'Campaign studio',
    `<p><a href="/admin/usage">Usage &amp; Capacity</a></p><p>Review the content, send an allowlisted test, then approve before sending. Publishing an article does not send email.</p><label>Use CMS campaign copy<select id="source"><option value="">Write a new draft</option></select></label><form id="draft"><label>Subject<input name="subject" required maxlength="150"></label><label>Introduction<textarea name="intro" required></textarea></label><label>Article ID (optional)<input name="articleId"></label><label>Interest ID<input name="interest" value="updates" required></label><button>Create draft</button></form><p id="status" role="status" aria-live="polite"></p><div id="campaigns"></div>`,
    `
 const $=s=>document.querySelector(s);const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function api(url,data){const r=await fetch(url,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const j=await r.json();if(!r.ok)throw Error(j.message);return j;}
 let sources=[];api('/api/admin/campaign-sources').then(data=>{sources=data.campaigns;$('#source').innerHTML+=sources.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.subject)+'</option>').join('');});$('#source').addEventListener('change',e=>{const s=sources.find(x=>x.id===e.target.value);if(s)for(const key of ['subject','intro','articleId','interest'])$('#draft').elements[key].value=s[key]||'';});
 async function load(){const {campaigns}=await api('/api/admin/campaigns');$('#campaigns').innerHTML=campaigns.map(c=>'<article><h2>'+esc(JSON.parse(c.snapshot_json).subject)+'</h2><p>'+esc(c.state)+'</p><pre>'+esc(JSON.parse(c.snapshot_json).text)+'</pre><p>Eligible audience: '+c.audience_count+'</p><div class="actions">'+['test','approve','send','pause'].map(action=>'<button data-id="'+c.id+'" data-hash="'+c.snapshot_hash+'" data-action="'+action+'">'+action+'</button>').join('')+'</div></article>').join('');}
 $('#draft').addEventListener('submit',async e=>{e.preventDefault();try{const data=Object.fromEntries(new FormData(e.target));if(!data.articleId)delete data.articleId;await api('/api/admin/campaigns',{...data,requestKey:crypto.randomUUID()});e.target.reset();await load();}catch(e){$('#status').textContent=e.message;}});
 $('#campaigns').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const data={hash:b.dataset.hash};if(b.dataset.action==='send'){try{const estimate=await api('/api/admin/campaigns/'+b.dataset.id+'/estimate');const message='Estimated completion: '+(estimate.completionFrom?'approximately '+estimate.completionFrom:'not available')+' (conditional). Audience: '+estimate.eligible.count+(estimate.eligible.exact?'':'+')+'. Audience observed: '+estimate.generatedAt+(estimate.constraints.includes('audience_snapshot_cached')?' (cached; eligibility may have changed)':' (eligibility may change before delivery)')+'. Remaining dispatch allowance today: '+(estimate.dailyAllowance.remaining??'Not configured')+'. '+estimate.constraints.join(', ');data.confirmation=prompt(message+'\\nType SEND to send this approved snapshot to its audience.');if(data.confirmation!=='SEND')return;}catch(error){$('#status').textContent=error.message;return;}}if(b.dataset.action==='test'){data.to=prompt('Allowlisted test recipient');if(!data.to)return;}try{await api('/api/admin/campaigns/'+b.dataset.id+'/'+b.dataset.action,data);$('#status').textContent='Action accepted';await load();}catch(e){$('#status').textContent=e.message;}});load().catch(e=>$('#status').textContent=e.message);
 `,
  );
}
