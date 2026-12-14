import {commissioningRecipient,newsletterCommissioning,validateRuntimeDeployment} from './deployment';
import {publicNewsletterEnabled} from '../packages/config/form-protection.mjs';
import {cmsResponse} from '../packages/config/security-headers.mjs';
import {readUsageSnapshot,usageWindow} from './usage';
import {renderUsagePage} from './usage-page';
import {estimateCampaign} from './campaign-estimates';
import {workContext,meterEnvironment} from './budget';
import {persistUsage} from './usage';
import {runScheduled} from './scheduler';
import { localizedAsset } from './assets';
import project from '../project.json';
import { ZodError } from 'zod';
import { escapeHtml, inquirySchema, signupSchema, subscriberTypes } from '../packages/contracts';
import { newsletterPreferenceCookie, readNewsletterPreference } from '../packages/contracts/newsletter-preference';
import { jobStatement, now, rateLimit } from './db';
import { HttpError, admin, editor, body, readRequestText, isLocal, ipKey, requireOrigin, verifyTurnstile } from './security';
import { subscribe, subscriptionStatements, recordSubscription, confirm, unsubscribe, newsletterPromptStatus, newsletterPromptCookie, newsletterPromptStatusPath } from './newsletter';
import { deliver, drainLocal } from './delivery';
import { createCampaign, campaignAction, fanOut } from './campaigns';
import { sesWebhook } from './webhook';
import { startEnrollments } from './workflow';
import { tokenPage, adminPage, newsletterPage, newsletterLinkError } from './pages';
import { localMail, overview } from './operations';
import type { Env } from './types';
import manifest from './manifest';
import settings from '../content/settings/site.json';
export { WelcomeWorkflow } from './workflow';
const publicFormsDisabled = 'publicFormsEnabled' in project.infrastructure && project.infrastructure.publicFormsEnabled === false;
const contactCommissioning = 'contactCommissioning' in project.infrastructure && project.infrastructure.contactCommissioning === true;
const newsletterSignupEnabled = publicNewsletterEnabled({ ...project.infrastructure, publicFormsEnabled: !publicFormsDisabled, newsletterCommissioning });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'" },
  });
async function scheduled(env:Env){const result=await runScheduled(env,Date.now());if(result.failures)throw Error('Scheduled tasks failed.');}

async function recordInquiry(env: Env, data: ReturnType<typeof inquirySchema.parse>, topic = '') {
  const optIn = data.marketingConsent && env.PROFILE !== 'enquiries'
    ? await subscriptionStatements(env, {
        requestKey: data.requestKey, email: data.email, name: data.name,
        consent: true, interest: data.interest,
      }) : [];
  await env.DB.batch([
    env.DB.prepare(
      'INSERT OR IGNORE INTO inquiry(id,request_key,name,email,phone,context_id,message,privacy_version,marketing_requested,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
    ).bind(
      crypto.randomUUID(), data.requestKey, data.name, data.email, data.phone, data.contextId,
      data.message, settings.legal.privacyVersion, Number(data.marketingConsent), now(),
    ),
    jobStatement(env, `inquiry:${data.requestKey}`, 'inquiry', {
      name: data.name, email: data.email, phone: data.phone, message: data.message,
      topic,
    }),
    ...optIn,
  ]);
}

const handlers = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname;
    const requestId = crypto.randomUUID();
    try {
      if (path === '/') return Response.redirect(new URL('/'+project.locale,request.url),302);
      if (path === '/api/health') return json({ ok: true, profile: env.PROFILE });
      if (path === '/admin/local-mail' && request.method === 'GET') {
        if (!isLocal(request, env)) throw new HttpError(404, 'Not found.');
        return localMail(env);
      }
      if (path === '/api/operations/overview' && request.method === 'GET') {
        await admin(request, env);
        return json(await overview(env));
      }
      if((path==='/admin/usage'||path==='/api/operations/usage')&&request.method==='GET'){
        await admin(request,env);
        if(path==='/admin/usage')return renderUsagePage();
        if([...url.searchParams.keys()].some(key=>!['from','to'].includes(key)))throw new HttpError(400,'Unsupported usage query.');
        const defaults=usageWindow(Date.now()),window={from:url.searchParams.get('from')??defaults.from,to:url.searchParams.get('to')??defaults.to};
        return json(await readUsageSnapshot(env,window,Date.now()));
      }
      if (path === '/cms/newsletter-test' && newsletterCommissioning && env.ENVIRONMENT === 'production') {
        const operator = await admin(request, env);
        const recipient = commissioningRecipient(env);
        if (!recipient || recipient.toLowerCase() !== operator)
          throw new HttpError(403, 'The newsletter test is restricted to the configured test recipient.');
        if (request.method === 'GET') {
          const instructions = `<p>Παραλήπτης δοκιμής: <strong>${escapeHtml(recipient)}</strong></p>`;
          const sending = env.SENDING_ENABLED === 'true';
          const form = sending
            ? `<form method="post"><label for="subscriber-type">Τύπος συνδρομητή</label><select name="subscriberType" id="subscriber-type" required><option value="">Επιλέξτε</option><option value="individual">Ιδιώτης</option><option value="business">Επιχείρηση</option></select><div class="cf-turnstile" data-sitekey="${escapeHtml(env.TURNSTILE_SITE_KEY ?? '')}" data-action="subscribe"></div><button>Αποστολή δοκιμαστικής επιβεβαίωσης</button> <button name="mode" value="check" formnovalidate>Έλεγχος Turnstile</button></form>`
            : '<p>Η αποστολή είναι απενεργοποιημένη σε αυτή την έκδοση.</p>';
          return newsletterPage('Δοκιμή newsletter', instructions + form, '/el', 200, sending);
        }
        if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
        requireOrigin(request, env);
        if (env.SENDING_ENABLED !== 'true' || !env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY || !env.TOKEN_SECRET)
          throw new HttpError(503, 'Newsletter test sending is not configured.');
        const fields = new URLSearchParams(await readRequestText(request,4096));
        await verifyTurnstile(request, env, fields.get('cf-turnstile-response') ?? '', 'subscribe');
        if (fields.get('mode') === 'check') {
          return newsletterPage('Ο έλεγχος Turnstile ολοκληρώθηκε', '<p>Η προστασία της φόρμας λειτουργεί.</p>', '/cms/newsletter-test');
        }
        const subscriberType = subscriberTypes.find(value => value === fields.get('subscriberType'));
        if (!subscriberType) throw new HttpError(400, 'Choose a subscriber type.');
        await recordSubscription(env, {
          requestKey:crypto.randomUUID(), email:recipient, consent:true,
          interest:settings.newsletterPrompt.interestId, subscriberType,
        });
        return newsletterPage('Το αίτημα δοκιμής καταχωρίστηκε', '<p>Ελέγξτε το email σας μετά τον επόμενο κύκλο αποστολής.</p>');
      }
      if (path === '/cms/contact-test') {
        if (!contactCommissioning || !publicFormsDisabled || env.ENVIRONMENT !== 'production')
          throw new HttpError(404, 'Not found.');
        const operator = await admin(request, env);
        if (env.NOTIFICATION_EMAIL.toLowerCase() !== operator)
          throw new HttpError(403, 'The test is restricted to the configured notification recipient.');
        const sending = env.SENDING_ENABLED === 'true' && Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY);
        if (request.method === 'GET') {
          const form = sending
            ? `<form method="post"><div class="cf-turnstile" data-sitekey="${escapeHtml(env.TURNSTILE_SITE_KEY ?? '')}" data-action="contact"></div><button>Αποστολή δοκιμαστικού μηνύματος</button></form>`
            : '<p>Η αποστολή δοκιμής δεν είναι διαθέσιμη.</p>';
          return newsletterPage('Δοκιμή φόρμας επικοινωνίας', `<p>Το δοκιμαστικό μήνυμα θα σταλεί στο ${escapeHtml(operator)}.</p>` + form, '/el', 200, sending);
        }
        if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
        requireOrigin(request, env);
        if (!sending) throw new HttpError(503, 'Contact test sending is not configured.');
        const fields = new URLSearchParams(await readRequestText(request, 4096));
        const data = inquirySchema.parse({
          requestKey: crypto.randomUUID(), name: 'Δοκιμή PPConsulting', email: operator,
          message: 'Δοκιμαστικό μήνυμα από τη φόρμα επικοινωνίας της PPConsulting.',
          privacyAccepted: true, turnstileToken: fields.get('cf-turnstile-response') ?? '',
        });
        if (!(await rateLimit(env, `contact-test:${await ipKey(request)}`, 3)))
          throw new HttpError(429, 'Please wait before trying again.');
        await verifyTurnstile(request, env, data.turnstileToken, 'contact');
        await recordInquiry(env, data);
        return newsletterPage('Το δοκιμαστικό μήνυμα καταχωρίστηκε',
          `<p>Κωδικός δοκιμής: <code>${escapeHtml(data.requestKey)}</code>.</p><p>Ελέγξτε το Gmail σας μετά τον επόμενο κύκλο αποστολής.</p>`, '/el', 202);
      }
      if (path === '/cms' || path.startsWith('/cms/')) {
        await editor(request, env);
        return cmsResponse(await env.ASSETS.fetch(request),env);
      }
      if (path.startsWith('/api/local/')) {
        if (!isLocal(request, env)) throw new HttpError(404, 'Not found.');
        if (path === '/api/local/emails' && request.method === 'GET')
          return json({
            emails: (
              await env.DB.prepare(
                'SELECT * FROM email_capture ORDER BY created_at DESC LIMIT 50',
              ).all()
            ).results,
          });
        if (path === '/api/local/tick' && request.method === 'POST') {
          requireOrigin(request, env);
          await fanOut(env);
          await startEnrollments(env);
          await drainLocal(env);
          return json({ ok: true });
        }
        throw new HttpError(404, 'Not found.');
      }
      if (path.startsWith('/admin') || path.startsWith('/api/admin')) {
        if (env.PROFILE === 'enquiries' || newsletterCommissioning) throw new HttpError(404, 'Not found.');
        const user = await admin(request, env);
        if (path === '/admin/campaigns' && request.method === 'GET') return adminPage(env);
        if (path === '/api/admin/campaign-sources' && request.method === 'GET')
          return json(manifest);
        if (path === '/api/admin/campaigns' && request.method === 'GET')
          return json({
            campaigns: (
              await env.DB.prepare(
                `SELECT c.*,(SELECT COUNT(*) FROM subscriber s JOIN subscriber_interest i ON s.id=i.subscriber_id WHERE s.status='active' AND i.interest_id=c.interest_id) AS audience_count FROM campaign c ORDER BY created_at DESC LIMIT 50`,
              ).all()
            ).results,
          });
        const estimate=path.match(/^\/api\/admin\/campaigns\/([0-9a-f-]+)\/estimate$/);
        if(estimate&&request.method==='GET')return json(await estimateCampaign(env,estimate[1],workContext(env)));
        requireOrigin(request, env);
        if (path === '/api/admin/campaigns' && request.method === 'POST')
          return json(await createCampaign(env, await body(request)), 201);
        const action = path.match(
          /^\/api\/admin\/campaigns\/([0-9a-f-]+)\/(test|approve|send|pause)$/,
        );
        if (action && request.method === 'POST') {
          await campaignAction(env, action[1], action[2], await body(request), user);
          if (isLocal(request, env)) ctx.waitUntil(fanOut(env).then(() => drainLocal(env)));
          return json({ message: 'Action accepted', requestId }, 202);
        }
        throw new HttpError(404, 'Not found.');
      }
      if (path === '/api/webhooks/ses' && request.method === 'POST') {
        // SNS commonly sends text/plain JSON; bounded parser is shared with JSON APIs.
        await sesWebhook(env, await body(request, 65536, false));
        return json({ ok: true });
      }
      if (path.startsWith('/newsletter/') || path.startsWith('/api/newsletter/')) {
        if (env.PROFILE === 'enquiries') throw new HttpError(404, 'Not found.');
        const promptPreferencesEnabled = project.modules.visitorPreferences && newsletterSignupEnabled && settings.newsletterPrompt?.enabled && settings.newsletterPrompt.modalEnabled && settings.newsletterPrompt.autoOpen;
        const promptPreference = readNewsletterPreference(request.headers.get('Cookie') ?? '');
        if (path === newsletterPromptStatusPath && request.method === 'POST') {
          requireOrigin(request, env);
          const response = json({active:false});
          response.headers.set('Set-Cookie', await newsletterPromptCookie(env, request));
          return response;
        }
        if (path === newsletterPromptStatusPath && request.method === 'GET') {
          if (!newsletterSignupEnabled) throw new HttpError(404, 'Not found.');
          if (request.headers.get('Sec-Fetch-Site') === 'cross-site') throw new HttpError(403, 'Request origin is not allowed.');
          if (!promptPreferencesEnabled || promptPreference !== 'allow') return json({active:false});
          const {active, cookie} = await newsletterPromptStatus(env, request);
          const response = json({active});
          if (cookie) response.headers.set('Set-Cookie', cookie);
          return response;
        }
        const home = isLocal(request, env) ? new URL('/el', env.LOCAL_SITE_URL).href : '/el';
        if (request.method === 'GET' && path === '/newsletter/confirm')
          return tokenPage('confirm', url.searchParams.get('token') || '', home, promptPreferencesEnabled && promptPreference !== 'allow');
        if (
          request.method === 'GET' &&
          (path === '/newsletter/unsubscribe' || path === '/api/newsletter/unsubscribe')
        )
          return tokenPage('unsubscribe', url.searchParams.get('token') || '', home);
        if (
          request.method === 'POST' &&
          (path === '/api/newsletter/confirm' || path === '/api/newsletter/unsubscribe')
        ) {
          const kind = path.endsWith('confirm') ? 'confirm' : 'unsubscribe';
          if (kind === 'confirm') requireOrigin(request, env);
          const raw = request.body ? await readRequestText(request,4096) : '';
          const fields = new URLSearchParams(raw);
          const token = url.searchParams.get('token') || fields.get('token') || '';
          let confirmed: Awaited<ReturnType<typeof confirm>>;
          try {
            if (kind === 'confirm') confirmed = await confirm(env, token);
            else await unsubscribe(env, token);
          } catch (error) {
            if (error instanceof HttpError && error.status === 400) return newsletterLinkError(kind, home);
            console.error(JSON.stringify({requestId,error:'newsletter_action_failed',path}));
            return newsletterPage('Η ενέργεια δεν ολοκληρώθηκε', '<p>Δοκιμάστε ξανά σε λίγο από τον σύνδεσμο του email σας.</p>', home, 500);
          }
          if (isLocal(request, env)) ctx.waitUntil(drainLocal(env));
          const response = kind === 'confirm'
            ? newsletterPage('Η εγγραφή σας επιβεβαιώθηκε', '<p>Ευχαριστούμε. Θα λαμβάνετε τις ενημερώσεις της PPConsulting στο email σας.</p>', home)
            : newsletterPage('Η εγγραφή σας καταργήθηκε', '<p>Η διεύθυνσή σας δεν θα λαμβάνει πλέον το newsletter της PPConsulting.</p>', home);
          const remember = fields.get('remember_newsletter') === '1';
          if (confirmed && promptPreferencesEnabled && (promptPreference === 'allow' || remember)) {
            try {
              response.headers.append('Set-Cookie', await newsletterPromptCookie(env, request, confirmed));
              if (remember) response.headers.append('Set-Cookie', newsletterPreferenceCookie('allow', !isLocal(request, env)));
            }
            catch { console.warn(JSON.stringify({requestId,error:'newsletter_prompt_cookie_failed'})); }
          }
          return response;
        }
        if (path === '/api/newsletter/subscribe' && request.method === 'POST') {
          if (!newsletterSignupEnabled) throw new HttpError(404, 'Not found.');
          requireOrigin(request, env);
          const data = signupSchema.parse(await body(request, 8192));
          if (data.sourceArticle && !manifest.articles.some((a) => a.id === data.sourceArticle))
            throw new HttpError(400, 'Unknown source article.');
          if (!(await rateLimit(env, await ipKey(request), 10)))
            throw new HttpError(429, 'Please wait before trying again.');
          await verifyTurnstile(request, env, data.turnstileToken, 'subscribe');
          await subscribe(env, data);
          if (isLocal(request, env)) ctx.waitUntil(drainLocal(env));
          return json(
            { message: 'Αν χρειάζεται επιβεβαίωση, θα λάβετε έναν σύνδεσμο στο email σας.', requestId },
            202,
          );
        }
        throw new HttpError(404, 'Not found.');
      }
      if (path === '/api/contact' && request.method === 'POST') {
        if (publicFormsDisabled) throw new HttpError(404, 'Not found.');
        requireOrigin(request, env);
        const data = inquirySchema.parse(await body(request));
        const context = manifest.enquiryContexts.find((context) => context.id === data.contextId);
        if (data.contextId && !context)
          throw new HttpError(400, 'Unknown enquiry context.');
        if (!(await rateLimit(env, await ipKey(request), 10)))
          throw new HttpError(429, 'Please wait before trying again.');
        await verifyTurnstile(request, env, data.turnstileToken, 'contact');
        await recordInquiry(env, data, context?.title);
        if (isLocal(request, env)) ctx.waitUntil(drainLocal(env));
        return json({ message: 'Thank you. Your enquiry has been received.', requestId }, 202);
      }
      if (path.startsWith('/api/') || path.startsWith('/admin'))
        throw new HttpError(404, 'Not found.');
      return localizedAsset(request, r=>env.ASSETS.fetch(r), project.languages.map(l=>l.code));
    } catch (error) {
      const status =
        error instanceof HttpError ? error.status : error instanceof ZodError ? 400 : 500;
      if (status === 500)
        console.error(JSON.stringify({ requestId, error: 'internal_error', path }));
      return json(
        {
          requestId,
          ...(error instanceof ZodError?{errors:error.issues.map(issue=>({name:String(issue.path[0]||''),message:issue.message}))}:{}),
          message:
            error instanceof HttpError
              ? error.message
              : error instanceof ZodError
                ? 'Please check the required fields.'
                : 'Something went wrong. Please try again.',
        },
        status,
      );
    }
  },
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(scheduled(env));
  },
  async queue(batch: MessageBatch<unknown>, env: Env) {
    for (const message of batch.messages) {
      try {
        const data = message.body as { id?: unknown };
        if (typeof data?.id !== 'string') {
          message.ack();
          continue;
        }
        const result=await deliver(env,data.id);
        if(result.retry)message.retry({delaySeconds:60});else message.ack();
      } catch {
        message.retry({ delaySeconds: 60 });
      }
      if (env.ENVIRONMENT !== 'local')
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(1000, Number(env.SEND_INTERVAL_MS) || 1000)),
        );
    }
  },
} satisfies ExportedHandler<Env, unknown, { id: string }>;

export default {
 async fetch(request:Request,env:Env,ctx:ExecutionContext){
  try{validateRuntimeDeployment(env);}catch{return json({message:'Service temporarily unavailable.'},503);}
  const context=workContext(env,'http'),scope=context.scope,waiting:Promise<unknown>[]=[];
  const telemetry=scope.tryReserve('telemetry',{sqlStatements:1,externalCalls:0,internalCalls:1});
  const e=meterEnvironment(env,scope,undefined,context.at);
  const nested=new Proxy(ctx,{get(target,key){if(key==='waitUntil')return(p:Promise<unknown>)=>{waiting.push(p);};const v=Reflect.get(target,key);return typeof v==='function'?v.bind(target):v;}});
  const response=await handlers.fetch(request,e,nested);
  if(request.method==='POST'&&scope.snapshot().attempted.sqlStatements>0){
   ctx.waitUntil((async()=>{try{const outcomes=await Promise.allSettled(waiting);if(outcomes.some(r=>r.status==='rejected'))console.error(JSON.stringify({error:'local_background_failed'}));}finally{
    telemetry?.releaseUnused();const path=new URL(request.url).pathname;
    await persistUsage(e,scope,{entrypoint:path.includes('contact')?'contact':path.includes('newsletter')?'newsletter':path.includes('webhooks')?'feedback':'campaign',at:context.at});
   }})());
  }else{telemetry?.releaseUnused();for(const work of waiting)ctx.waitUntil(work);}
  return response;
 },
 async scheduled(event:ScheduledController,env:Env,ctx:ExecutionContext){
  validateRuntimeDeployment(env);
  return handlers.scheduled(event,env,ctx);
 },
 async queue(batch:MessageBatch<unknown>,env:Env){
  validateRuntimeDeployment(env);
  const context=workContext(env,'queue'),hold=context.scope.tryReserve('telemetry',{sqlStatements:1,externalCalls:0,internalCalls:1});
  try{await handlers.queue(batch,meterEnvironment(env,context.scope,undefined,context.at));}finally{hold?.releaseUnused();await persistUsage(env,context.scope,{entrypoint:'queue',at:context.at});}
 }
} satisfies ExportedHandler<Env,unknown,{id:string}>;
