import {readFileSync} from 'node:fs';
import {expect, it, vi} from 'vitest';
import {parseProject} from '../packages/config/project.mjs';
import {parseProductionTarget} from '../scripts/deployment/production.mjs';
import {collectMessagingStatus} from '../scripts/deployment/status-messaging.mjs';

const target = parseProductionTarget(JSON.parse(readFileSync('deployment.production.json','utf8')),parseProject(JSON.parse(readFileSync('project.json','utf8'))));

it('stops dependent SES checks on a wrong AWS account and keeps Tina evidence narrow',async()=>{
  const runAws=vi.fn(async()=>({Account:'111111111111'}));
  const checks=await collectMessagingStatus(target,{runAws,tinaToken:'do-not-print-fixture-token',tinaVersion:'3.0',fetch:async(input,init)=>{
    expect(String(input)).toMatch(/^https:\/\/content\.tinajs\.io\/3\.0\/content\//);
    expect(JSON.parse(String(init?.body)).query).toBe('query DeploymentStatus { collections { name } }');
    return Response.json({data:{collections:[{name:'settings'}]}});
  }});
  expect(runAws).toHaveBeenCalledTimes(1);
  expect(checks).toContainEqual(expect.objectContaining({key:'aws.account',status:'needs_action'}));
  expect(checks).toContainEqual(expect.objectContaining({key:'tina.content',status:'verified'}));
  expect(checks.filter(c=>c.key.startsWith('tina.')&&c.status==='verified').map(c=>c.key)).toEqual(['tina.content']);
  expect(JSON.stringify(checks)).not.toContain('do-not-print-fixture-token');
});

it('requires enabled SES feedback events and a confirmed matching HTTPS subscription',async()=>{
  const topic=target.project.infrastructure.snsTopicArn;
  const verify=async(enabled:boolean,subscriptionArn:string,signature='2',raw='false')=>collectMessagingStatus(target,{tinaToken:'',runAws:async(args,region)=>{
    expect(region).toBe('eu-north-1');
    if(args[0]==='sts')return {Account:target.status?.aws?.accountId};
    if(args[1]==='get-account')return {ProductionAccessEnabled:true,SendingEnabled:true};
    if(args[1]==='get-email-identity')return {VerifiedForSendingStatus:true,DkimAttributes:{Status:'SUCCESS',SigningEnabled:true}};
    if(args[1]==='get-configuration-set')return {ConfigurationSetName:target.project.infrastructure.sesConfigurationSet};
    if(args[1]==='get-configuration-set-event-destinations')return {EventDestinations:[{Enabled:enabled,MatchingEventTypes:['BOUNCE','COMPLAINT'],SnsDestination:{TopicArn:topic}}]};
    if(args[1]==='get-topic-attributes')return {Attributes:{TopicArn:topic,SignatureVersion:signature}};
    if(args[1]==='get-subscription-attributes')return {Attributes:{TopicArn:topic,SubscriptionArn:subscriptionArn,RawMessageDelivery:raw}};
    return {Subscriptions:[{TopicArn:topic,Protocol:'https',Endpoint:target.project.siteUrl+'/api/webhooks/ses',SubscriptionArn:subscriptionArn}]};
  }});
  for(const [enabled,subscription,expected] of [[true,'PendingConfirmation','needs_action'],[false,topic+':test','needs_action'],[true,topic+':11111111-1111-4111-8111-111111111111','verified']] as const){
    const checks=await verify(enabled,subscription);
    expect(checks).toContainEqual(expect.objectContaining({key:'ses.feedback',status:expected}));
    expect(checks).toContainEqual(expect.objectContaining({key:'dns.dkim',status:'unverified'}));
  }
  for(const [signature,raw] of [['1','false'],['2','true']]){
    expect(await verify(true,topic+':11111111-1111-4111-8111-111111111111',signature,raw)).toContainEqual(expect.objectContaining({key:'ses.feedback',status:'needs_action'}));
  }
});

it('inspects a pinned SES account before sending is enabled and skips a different SNS account',async()=>{
  const project={...target.project,infrastructure:{...target.project.infrastructure,sendingEnabled:false,snsTopicArn:'arn:aws:sns:eu-north-1:111111111111:feedback'}};
  const runAws=vi.fn(async(args:string[])=>args[0]==='sts'?{Account:target.status?.aws?.accountId}:{});
  const checks=await collectMessagingStatus({...target,project},{tinaToken:'',runAws});
  expect(runAws).toHaveBeenCalledWith(['sesv2','get-account'],'eu-north-1');
  expect(runAws.mock.calls.some(([args])=>args[0]==='sns')).toBe(false);
  expect(checks).toContainEqual(expect.objectContaining({key:'ses.feedback',status:'unverified'}));
});

it('distinguishes missing CLI and unavailable credentials without copying raw errors',async()=>{
  for(const code of ['ENOENT','credentials']){
    const checks=await collectMessagingStatus(target,{tinaToken:'',runAws:async()=>{throw Object.assign(Error('sensitive raw output'),{code});}});
    expect(checks.find(c=>c.key==='aws.account')?.message).toContain(code==='ENOENT'?'CLI':'credentials');
    expect(JSON.stringify(checks)).not.toContain('sensitive');
  }
});
