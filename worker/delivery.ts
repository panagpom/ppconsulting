import {workContext,meterEnvironment,chargeExternal,type WorkContext,type WorkResult} from './budget';
import {reserveAdmission} from './admissions';
import {parseRuntimeBudget} from '../packages/config/runtime-budgets.mjs';
import { AwsClient } from 'aws4fetch';
import type { Message } from '../packages/email';
import { inquiryNotification, message, newsletterConfirmation } from '../packages/email';
import { parseMediaSource } from '../packages/content/media.mjs';
import { joinPath } from '../packages/content/publication.mjs';
import type { SettingsCopy } from '../packages/content/types';
import { scopedToken } from './security';
import type { Env, EmailJob, Subscriber, Campaign } from './types';
import { now } from './db';
import settings from '../content/settings/site.json';
import privacy from '../content/pages/privacy.json';
import manifest from './manifest';
import { commissioningRecipient, newsletterCommissioning } from './deployment';

const brand: SettingsCopy['brand'] = settings.brand;
function brandLogo(siteOrigin: string) {
  const logo = brand.logoRetina || brand.logo;
  return logo ? new URL(parseMediaSource(logo).src, siteOrigin).href : undefined;
}

export function commissioningDeliveryAllowed(env:Pick<Env,'ALLOWED_RECIPIENTS'>, kind:string, recipient:string) {
  return kind === 'confirmation' && commissioningRecipient(env)?.toLowerCase() === recipient.toLowerCase();
}

export class DeliveryError extends Error {
  constructor(
    public category: 'retryable' | 'permanent' | 'unknown',
    public code: string,
  ) {
    super(code);
  }
}
export function eligibility(
  job: Pick<EmailJob, 'generation' | 'kind'>,
  subscriber: Subscriber | null,
  marketingEnabled: boolean,
) {
  if (!subscriber) return ['inquiry', 'test'].includes(job.kind);
  if (subscriber.generation !== job.generation) return false;
  if (job.kind === 'confirmation') return subscriber.status === 'pending';
  return subscriber.status === 'active' && marketingEnabled;
}
async function send(env: Env, job: EmailJob, email: Message) {
  if (env.ENVIRONMENT === 'local') {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO email_capture(id,job_id,recipient,subject,text,html,created_at) VALUES(?,?,?,?,?,?,?)',
    )
      .bind(`local-${job.id}`, job.id, email.to, email.subject, email.text, email.html, now())
      .run();
    return `local-${job.id}`;
  }
  if (env.SENDING_ENABLED !== 'true') throw new DeliveryError('permanent', 'sending_disabled');
  if (newsletterCommissioning && !commissioningDeliveryAllowed(env, job.kind, email.to))
    throw new DeliveryError('permanent', 'commissioning_recipient_or_job_not_allowed');
  if (env.ENVIRONMENT !== 'production' && !env.ALLOWED_RECIPIENTS.split(',').includes(email.to))
    throw new DeliveryError('permanent', 'recipient_not_allowed');
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY)
    throw new DeliveryError('permanent', 'credentials_missing');
  const client = new AwsClient({
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    sessionToken: env.AWS_SESSION_TOKEN,
    service: 'ses',
    region: env.SES_REGION,
    retries: 0,
  });
  const headers = email.unsubscribe
    ? [
        { Name: 'List-Unsubscribe', Value: `<${email.unsubscribe}>` },
        { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
      ]
    : [];
  const input = {
    FromEmailAddress: env.SES_SENDER,
    Destination: { ToAddresses: [email.to] },
    ReplyToAddresses: email.replyTo ? [email.replyTo] : undefined,
    ConfigurationSetName: env.SES_CONFIGURATION_SET,
    EmailTags: [{ Name: 'job_id', Value: job.id }],
    Content: {
      Simple: {
        Subject: { Data: email.subject, Charset: 'UTF-8' },
        Body: {
          Text: { Data: email.text, Charset: 'UTF-8' },
          Html: { Data: email.html, Charset: 'UTF-8' },
        },
        Headers: headers,
      },
    },
  };
  let response: Response;
  try {
    chargeExternal(env);
    response = await client.fetch(
      `https://email.${env.SES_REGION}.amazonaws.com/v2/email/outbound-emails`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15000),
      },
    );
  } catch {
    throw new DeliveryError('unknown', 'provider_outcome_unknown');
  }
  if (!response.ok) {
    if (response.status === 429) throw new DeliveryError('retryable', 'provider_throttled');
    // 5xx can follow acceptance; quarantine rather than risk duplicate delivery.
    throw new DeliveryError(
      response.status >= 500 ? 'unknown' : 'permanent',
      `provider_${response.status}`,
    );
  }
  const data = (await response.json()) as { MessageId?: string };
  if (!data.MessageId) throw new DeliveryError('unknown', 'missing_message_id');
  return data.MessageId;
}
// Consent loss is terminal; an operational marketing switch only pauses the intent.
async function deliveryAllowed(env: Env, job: EmailJob, subscriber: Subscriber | null) {
  if (!eligibility(job, subscriber, true)) {
    await env.DB.prepare(
      "UPDATE email_job SET state='skipped',payload_json='{}',lease_until=NULL WHERE id=? AND state='sending'",
    ).bind(job.id).run();
    return false;
  }
  if (
    subscriber &&
    job.kind !== 'confirmation' &&
    env.ENVIRONMENT !== 'local' &&
    env.MARKETING_ENABLED !== 'true'
  ) {
    await env.DB.prepare(
      "UPDATE email_job SET state='pending',available_at=?,lease_until=NULL,attempts=attempts-1 WHERE id=? AND state='sending'",
    ).bind(now() + 3600000, job.id).run();
    return false;
  }
  return true;
}
async function performDelivery(env: Env, id: string) {
  const timestamp = now();
  const job = await env.DB.prepare(
    `UPDATE email_job SET state='sending',lease_until=?,attempts=attempts+1
 WHERE id=? AND state IN ('pending','queued') AND available_at<=? RETURNING *`,
  )
    .bind(timestamp + 60000, id, timestamp)
    .first<EmailJob>();
  if (!job) return false;
  const subscriber = job.subscriber_id
    ? await env.DB.prepare('SELECT * FROM subscriber WHERE id=?')
        .bind(job.subscriber_id)
        .first<Subscriber>()
    : null;
  if (!(await deliveryAllowed(env, job, subscriber))) return;
  const payload = JSON.parse(job.payload_json) as Record<string, string>;
  let email: Message;
  if (job.kind === 'inquiry') {
    let topic = payload.topic;
    if (topic === undefined) {
      // Older queued notifications stored the selection only on the enquiry.
      const inquiry = await env.DB.prepare('SELECT context_id FROM inquiry WHERE request_key=?')
        .bind(job.dedupe_key.slice('inquiry:'.length)).first<{context_id:string}>();
      topic = manifest.enquiryContexts.find(context => context.id === inquiry?.context_id)?.title ?? '';
    }
    email = inquiryNotification({
      to: env.NOTIFICATION_EMAIL, brandName: brand.name,
      logoUrl: brandLogo(env.ENVIRONMENT === 'local' ? env.LOCAL_SITE_URL : env.SITE_URL),
      topic, name: payload.name, email: payload.email, phone: payload.phone, body: payload.message,
    });
  } else if (job.kind === 'test')
    email = message(payload.to, `[TEST] ${payload.subject}`, payload.text);
  else if (job.kind === 'confirmation') {
    const origin = env.ENVIRONMENT === 'local' ? env.LOCAL_WORKER_URL : env.SITE_URL;
    const siteOrigin = env.ENVIRONMENT === 'local' ? env.LOCAL_SITE_URL : env.SITE_URL;
    const unsubscribeToken = await scopedToken(env, subscriber!.id, subscriber!.generation, 'unsubscribe');
    email = newsletterConfirmation({
      to: subscriber!.email,
      brandName: brand.name,
      logoUrl: brandLogo(siteOrigin),
      confirmationUrl: `${origin}/newsletter/confirm?token=${payload.token}`,
      unsubscribeUrl: `${origin}/newsletter/unsubscribe?token=${unsubscribeToken}`,
      privacyUrl: new URL(joinPath('el', privacy.slug), siteOrigin).href,
    });
  } else {
    if (
      subscriber!.last_marketing_sent_at &&
      timestamp - subscriber!.last_marketing_sent_at < 48 * 3600000
    ) {
      await env.DB.prepare(
        "UPDATE email_job SET state='pending',available_at=?,lease_until=NULL WHERE id=? AND state='sending'",
      )
        .bind(subscriber!.last_marketing_sent_at + 48 * 3600000, id)
        .run();
      return;
    }
    if (job.campaign_id) {
      const campaign = await env.DB.prepare('SELECT * FROM campaign WHERE id=?')
        .bind(job.campaign_id)
        .first<Campaign>();
      if (!campaign || !['dispatching', 'completed'].includes(campaign.state)) {
        await env.DB.prepare("UPDATE email_job SET state='pending',available_at=?,lease_until=NULL WHERE id=? AND state='sending'")
          .bind(timestamp + 3600000, id)
          .run();
        return;
      }
    }
    const origin = env.ENVIRONMENT === 'local' ? env.LOCAL_WORKER_URL : env.SITE_URL;
    const unsub = `${origin}/api/newsletter/unsubscribe?token=${await scopedToken(env, subscriber!.id, subscriber!.generation, 'unsubscribe')}`;
    email = message(
      subscriber!.email,
      payload.subject || `Καλώς ήρθατε στο newsletter της ${settings.brand.name}`,
      payload.text ||
        `${settings.brand.tagline}\n${env.SITE_URL}\n${settings.legal.businessName}`,
      unsub,
      undefined,
      { language: 'el' },
    );
  }
  // Composition and token signing await other work. Refresh consent immediately before submission.
  const currentJob = await env.DB.prepare('SELECT state FROM email_job WHERE id=?')
    .bind(job.id).first<{ state: string }>();
  if (currentJob?.state !== 'sending') return;
  const currentSubscriber = job.subscriber_id
    ? await env.DB.prepare('SELECT * FROM subscriber WHERE id=?').bind(job.subscriber_id).first<Subscriber>()
    : null;
  if (!(await deliveryAllowed(env, job, currentSubscriber))) return;
  try {
    const providerId = await send(env, job, email);
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE email_job SET state='accepted',provider_message_id=?,accepted_at=?,payload_json='{}',lease_until=NULL WHERE id=?",
      ).bind(providerId, now(), id),
      ...(subscriber && job.kind !== 'confirmation'
        ? [
            env.DB.prepare(
              'UPDATE subscriber SET last_marketing_sent_at=? WHERE id=? AND generation=?',
            ).bind(now(), subscriber.id, subscriber.generation),
          ]
        : []),
    ]);
  } catch (error) {
    const failure =
      error instanceof DeliveryError ? error : new DeliveryError('unknown', 'send_state_unknown');
    const state =
      failure.category === 'retryable' && job.attempts < 4
        ? 'pending'
        : failure.category === 'unknown'
          ? 'unknown'
          : 'failed';
    await env.DB.prepare(
      'UPDATE email_job SET state=?,error_code=?,available_at=?,lease_until=NULL WHERE id=?',
    )
      .bind(state, failure.code, now() + Math.min(3600000, 30000 * 2 ** job.attempts), id)
      .run();
  }
}
export interface DeliveryResult{outcome:'accepted'|'failed'|'unknown'|'skipped'|'deferred'|'noop';retry?:boolean}
export async function deliver(env:Env,id:string,context:WorkContext=workContext(env)):Promise<DeliveryResult>{
 const hold=context.scope.tryReserve('delivery',{sqlStatements:10,externalCalls:2,internalCalls:14});
 if(!hold){context.scope.recordOutcome('deferred');return {outcome:'deferred',retry:true};}
 const e=meterEnvironment(env,context.scope,hold,context.at);
 try{
  if(await performDelivery(e,id)===false)return {outcome:'noop'};
  const row=await e.DB.prepare('SELECT state FROM email_job WHERE id=?').bind(id).first<{state:string}>();
  const outcome:DeliveryResult['outcome']=row?.state==='pending'?'deferred':row?.state==='accepted'?'accepted':row?.state==='failed'?'failed':row?.state==='unknown'?'unknown':row?.state==='skipped'?'skipped':'noop';
  if(['accepted','failed','unknown','deferred'].includes(outcome))context.scope.recordOutcome(outcome as 'accepted'|'failed'|'unknown'|'deferred');
  return {outcome};
 }finally{hold.releaseUnused();}
}
export async function drainLocal(env: Env,context:WorkContext=workContext(env)) {
 env=meterEnvironment(env,context.scope,context.reservation,context.at);

  const { results } = await env.DB.prepare(
    "SELECT id FROM email_job WHERE state IN ('pending','queued') AND available_at<=? ORDER BY created_at LIMIT 20",
  )
    .bind(now())
    .all<{ id: string }>();
  for (const job of results){const r=await deliver(env,job.id,context);if(r.retry)break;}
}
export async function dispatch(env:Env,context:WorkContext=workContext(env)):Promise<WorkResult>{
 const {scope,at}=context,policy=scope.policy;
 const hold=scope.tryReserve('dispatch',{sqlStatements:policy.scheduledSqlAllowances.dispatch,externalCalls:0,internalCalls:200});
 if(!hold)return {processed:0,deferred:true};
 const dbEnv=meterEnvironment(env,scope,hold,at);let processed=0,deferred=false;
 try{
  for(const [state,next,extra] of [['sending','unknown',",error_code='expired_sending_lease'"],['queued','pending','']] as const)
   await dbEnv.DB.prepare(`UPDATE email_job SET state=?${extra} WHERE id IN (SELECT id FROM email_job WHERE state=? AND lease_until<? ORDER BY lease_until,id LIMIT 100) AND state=?`).bind(next,state,at,state).run();
  const cfg=parseRuntimeBudget(env.RUNTIME_BUDGET);
  if(cfg.dailyDispatchLimit===null&&env.ENVIRONMENT!=='local')return {processed:0,deferred:true};
  if(!(await dbEnv.DB.prepare("SELECT id FROM email_job WHERE state='pending' AND available_at<=? ORDER BY available_at,created_at,id LIMIT 1").bind(at).first()))return {processed:0,deferred:false};
  const turn=await dbEnv.DB.prepare("SELECT position FROM runtime_cursor WHERE key='dispatch-turn'").first<{position:string}>();
  const pick=async(transactional:boolean)=>(await dbEnv.DB.prepare(`SELECT id,kind FROM email_job INDEXED BY ${transactional?'jobs_transactional_due':'jobs_marketing_due'} WHERE state='pending' AND available_at<=? AND kind ${transactional?'IN':'NOT IN'} ('inquiry','test','confirmation') ORDER BY available_at,created_at,id LIMIT ?`).bind(at,policy.maxDispatchJobs).all<{id:string;kind:string}>()).results;
  const tx=await pick(true),marketing=await pick(false);let next=turn?.position==='marketing'?'marketing':'transactional';
  while(processed<policy.maxDispatchJobs&&(tx.length||marketing.length)){
   if(hold.remaining().sqlStatements<3){deferred=true;break;}
   const list=next==='transactional'?tx:marketing,other=next==='transactional'?marketing:tx;
   const job=(list.length?list:other).shift()!;const lane=['inquiry','test','confirmation'].includes(job.kind)?'transactional':'marketing';
   if(cfg.dailyDispatchLimit!==null&&!(await reserveAdmission(dbEnv,scope,lane,at))){deferred=true;next=lane==='transactional'?'marketing':'transactional';continue;}
   await dbEnv.OUTBOUND.send({id:job.id});
   scope.recordQueuePublication();
   await dbEnv.DB.prepare("UPDATE email_job SET state='queued',lease_until=? WHERE id=? AND state='pending'").bind(at+600000,job.id).run();
   processed++;next=lane==='transactional'?'marketing':'transactional';
  }
  if(processed)await dbEnv.DB.prepare("INSERT INTO runtime_cursor(key,position)VALUES('dispatch-turn',?) ON CONFLICT(key)DO UPDATE SET position=excluded.position").bind(next).run();
  return {processed,deferred:deferred||tx.length>0||marketing.length>0};
 }finally{hold.releaseUnused();}
}
