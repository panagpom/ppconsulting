import {execFile} from 'node:child_process';
import {Resolver} from 'node:dns/promises';
import {readFileSync} from 'node:fs';
import {promisify} from 'node:util';
import {boundedText,check,request,uuid} from './status-report.mjs';

const exec=promisify(execFile);
const resolver=new Resolver({timeout:2000,tries:1});
const unverified=(key,scope,message,action)=>check(key,scope,'unverified',message,{action});

async function aws(args,region){
  try {
    const {stdout}=await exec('aws',[...args,'--region',region,'--output','json','--no-cli-pager','--no-paginate'],{
      timeout:8000,maxBuffer:512*1024,windowsHide:true,
      env:{...process.env,AWS_IGNORE_CONFIGURED_ENDPOINT_URLS:'true',AWS_MAX_ATTEMPTS:'1',AWS_CLI_AUTO_PROMPT:'off'},
    });
    return JSON.parse(stdout);
  } catch(error) {
    const stderr=typeof error.stderr==='string'?error.stderr:'';
    let code='unavailable';
    if(error.code==='ENOENT')code='ENOENT';
    else if(/Unable to locate credentials|ExpiredToken|InvalidClientTokenId|NoCredentials|SSO session|UnauthorizedSSOToken|Token has expired/i.test(stderr))code='credentials';
    else if(/\(NotFoundException\)/.test(stderr))code='not_found';
    throw Object.assign(Error('AWS read failed'),{code});
  }
}

async function readAws(runAws,args,region){
  try{return {data:await runAws(args,region)};}
  catch(error){return {error:['ENOENT','credentials','not_found'].includes(error?.code)?error.code:'unavailable'};}
}

async function senderStatus(identity,domain,resolveDns){
  const dkim=identity.data?.DkimAttributes;
  if(!identity.data)return [identity.error==='not_found'
    ?check('ses.sender','aws','needs_action','The expected sending identity was not found.',{action:'Verify the production sending identity in SES.'})
    :unverified('ses.sender','aws','The SES identity could not be read.')];
  const verified=identity.data.VerifiedForSendingStatus===true&&dkim?.Status==='SUCCESS'&&dkim.SigningEnabled===true;
  const sender=check('ses.sender','aws',verified?'verified':'needs_action',verified?'SES reports a verified sending identity with DKIM signing enabled.':'SES does not report a verified identity with DKIM signing enabled.',{
    action:verified?undefined:'Inspect the sending identity and DKIM configuration in SES.',
  });
  const tokens=dkim?.Tokens;
  const zone=dkim?.SigningHostedZone;
  if(!Array.isArray(tokens)||!tokens.length||tokens.length>10||tokens.some(token=>typeof token!=='string'||!/^[a-z0-9-]{1,63}$/i.test(token))||typeof zone!=='string'||!zone.endsWith('.amazonses.com')||!/^[-a-z0-9.]+$/.test(zone))
    return [sender,unverified('dns.dkim','aws','SES metadata did not provide usable Easy DKIM selectors and a signing zone.')];
  try {
    const records=await Promise.all(tokens.map(token=>resolveDns(`${token}._domainkey.${domain}`)));
    const matches=records.every((names,index)=>names.some(name=>name.toLowerCase().replace(/\.$/,'')===`${tokens[index]}.${zone}`.toLowerCase()));
    return [sender,check('dns.dkim','aws',matches?'verified':'needs_action',matches?'Published DKIM aliases match SES metadata.':'At least one published DKIM alias differs from the SES record.',{action:matches?undefined:'Review the SES DKIM DNS aliases.'})];
  } catch(error){
    const absent=['ENOTFOUND','ENODATA'].includes(error?.code);
    return [sender,absent?check('dns.dkim','aws','needs_action','At least one expected DKIM alias is absent.',{action:'Review the SES DKIM DNS aliases.'}):unverified('dns.dkim','aws','The public DKIM DNS lookup did not complete.')];
  }
}

async function feedbackStatus(target,topic,config,events,subscriptions,read){
  const configMissing=[config.error,events.error,subscriptions.error].includes('not_found');
  const failure=()=>check('ses.feedback','aws','needs_action','The expected SES-to-SNS feedback configuration is incomplete.',{action:'Check the SES event destination and confirm the production SNS HTTPS subscription.'});
  if(configMissing)return failure();
  if(!config.data||!Array.isArray(events.data?.EventDestinations)||!Array.isArray(subscriptions.data?.Subscriptions))return unverified('ses.feedback','aws','The SES configuration or SNS subscription could not be read.');
  const eventTypes=new Set(events.data.EventDestinations.filter(item=>item.Enabled===true&&item.SnsDestination?.TopicArn===topic).flatMap(item=>item.MatchingEventTypes??[]));
  if(config.data.ConfigurationSetName!==target.project.infrastructure.sesConfigurationSet||!eventTypes.has('BOUNCE')||!eventTypes.has('COMPLAINT'))return failure();
  const endpoint=new URL('/api/webhooks/ses',target.project.siteUrl).href;
  const current=subscriptions.data.Subscriptions.filter(item=>item.TopicArn===topic&&item.Protocol==='https'&&item.Endpoint===endpoint);
  const confirmed=current.find(item=>typeof item.SubscriptionArn==='string'&&item.SubscriptionArn.startsWith(topic+':')&&uuid(item.SubscriptionArn.slice(topic.length+1)));
  if(!confirmed)return subscriptions.data.NextToken?unverified('ses.feedback','aws','The SNS subscription result was incomplete.'):failure();
  const [topicDetails,subDetails]=await Promise.all([
    read('sns','get-topic-attributes','--topic-arn',topic),
    read('sns','get-subscription-attributes','--subscription-arn',confirmed.SubscriptionArn),
  ]);
  const attributes=subDetails.data?.Attributes;
  if(!topicDetails.data?.Attributes||!attributes)return unverified('ses.feedback','aws','The SNS signing and delivery settings could not be read.');
  if(topicDetails.data.Attributes.TopicArn!==topic||topicDetails.data.Attributes.SignatureVersion!=='2'||attributes.TopicArn!==topic
    ||attributes.SubscriptionArn!==confirmed.SubscriptionArn||attributes.RawMessageDelivery!=='false'||(attributes.FilterPolicy&&attributes.FilterPolicy!=='{}')){
    return check('ses.feedback','aws','needs_action','SNS signing, envelope delivery or subscription filtering differs from the Worker requirements.',{action:'Verify SNS signature version 2, enveloped delivery and the subscription filter.'});
  }
  return check('ses.feedback','aws','verified','SES feedback is configured for the production HTTPS subscription and expected SNS envelope.');
}

async function sesStatus(target,runAws,resolveDns){
  const i=target.project.infrastructure;
  const account=target.status?.aws?.accountId;
  if(!account&&!i.sendingEnabled&&!i.newsletterCommissioning&&!i.contactCommissioning)return [check('aws.account','aws','not_applicable','No SES account is selected for this target.')];
  if(!account)return [unverified('aws.account','aws','The expected AWS account is not pinned.','Pin the intended AWS account in the production target.')];
  if(!/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(i.sesRegion))return [check('aws.account','aws','needs_action','The configured AWS region is invalid.',{action:'Set the intended SES region in the production target.'})];
  const read=(...args)=>readAws(runAws,args,i.sesRegion);
  const identity=await read('sts','get-caller-identity');
  if(!identity.data?.Account){
    const message=identity.error==='ENOENT'?'AWS CLI is unavailable.':identity.error==='credentials'?'AWS credentials are missing or expired.':'The AWS caller identity could not be read.';
    return [unverified('aws.account','aws',message,'Use the AWS CLI with read access to the pinned account.')];
  }
  if(identity.data.Account!==account)return [check('aws.account','aws','needs_action','The current AWS account differs from the pinned account.',{action:'Select credentials for the pinned AWS account.'})];
  const checks=[check('aws.account','aws','verified','AWS credentials match the pinned account.',{value:{region:i.sesRegion}})];
  const address=i.sender.match(/(?:^|<)([\w.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+)>?$/i)?.[1];
  const topic=i.snsTopicArn.match(/^arn:aws(?:-[a-z]+)*:sns:([a-z0-9-]+):(\d{12}):[\w.-]+$/);
  const configured=Boolean(topic&&topic[1]===i.sesRegion&&/^[\w-]{1,64}$/.test(i.sesConfigurationSet));
  const topicAccess=configured&&topic[2]===account;
  const domain=address?.split('@')[1];
  const [settings,sender,config,events,subscriptions]=await Promise.all([
    read('sesv2','get-account'),
    address?(async()=>{const email=await read('sesv2','get-email-identity','--email-identity',address);return email.error==='not_found'?read('sesv2','get-email-identity','--email-identity',domain):email;})():Promise.resolve({error:'not_found'}),
    configured?read('sesv2','get-configuration-set','--configuration-set-name',i.sesConfigurationSet):{},
    configured?read('sesv2','get-configuration-set-event-destinations','--configuration-set-name',i.sesConfigurationSet):{},
    topicAccess?read('sns','list-subscriptions-by-topic','--topic-arn',i.snsTopicArn):{},
  ]);
  const enabled=settings.data?.ProductionAccessEnabled===true&&settings.data.SendingEnabled===true;
  checks.push(settings.data?check('ses.productionSending','aws',enabled?'verified':'needs_action',enabled?'SES production sending is enabled in the configured region.':'SES reports that production sending is unavailable in this region.',{action:enabled?undefined:'Review production access and sending status in the configured SES region.'}):unverified('ses.productionSending','aws','Regional SES account settings could not be read.'));
  checks.push(...await senderStatus(sender,domain,resolveDns));
  if(!configured)checks.push(check('ses.feedback','aws','needs_action','The configuration set or regional SNS topic is missing or invalid.',{action:'Inspect the SES feedback configuration in the production target.'}));
  else if(!topicAccess)checks.push(unverified('ses.feedback','aws','The SNS topic belongs to another account, so its subscription was not queried.','Verify the feedback subscription separately in the account that owns the topic.'));
  else checks.push(await feedbackStatus(target,i.snsTopicArn,config,events,subscriptions,read));
  return checks;
}

function installedTinaVersion(){
  try {
    const cli=JSON.parse(readFileSync(new URL('../../node_modules/@tinacms/cli/package.json',import.meta.url),'utf8'));
    return cli.dependencies['@tinacms/graphql'].match(/^\^?(\d+\.\d+)\.\d+$/)?.[1];
  } catch {return undefined;}
}

async function tinaStatus(target,fetch,token,version){
  const expected=target.status?.tina;
  const action='Use a read-only Tina Content API token and confirm the project and branch in TinaCloud.';
  if(!expected||!token||!version||!/^\d+\.\d+$/.test(version))return unverified('tina.content','tina','The pinned project, API version or read-only token is unavailable.',action);
  try {
    const response=await request(fetch,`https://content.tinajs.io/${version}/content/${expected.clientId}/github/${encodeURIComponent(expected.branch)}`,{
      method:'POST',headers:{'X-API-KEY':token,'Content-Type':'application/json'},body:JSON.stringify({query:'query DeploymentStatus { collections { name } }'}),
    });
    if(response.ok){
      const {data,errors}=JSON.parse(await boundedText(response));
      if(!errors?.length&&Array.isArray(data?.collections))return check('tina.content','tina','verified','The Content API accepted a schema metadata read on the pinned project and branch.');
    } else await response.body?.cancel();
  } catch {return unverified('tina.content','tina','The pinned Content API read did not complete.',action);}
  return unverified('tina.content','tina','The pinned Content API read could not be verified.',action);
}

export async function collectMessagingStatus(target,{runAws=aws,fetch=globalThis.fetch,now=()=>new Date(),resolveDns=name=>resolver.resolveCname(name),tinaToken=process.env.TINA_TOKEN,tinaVersion=installedTinaVersion()}={}){
  const [ses,tina]=await Promise.all([sesStatus(target,runAws,resolveDns),tinaStatus(target,fetch,tinaToken,tinaVersion)]);
  const observedAt=now().toISOString();
  return [...ses,tina,unverified('tina.publishing','tina','Linked repository, CMS login and publication require an operator observation.')].map(item=>({...item,observedAt}));
}
