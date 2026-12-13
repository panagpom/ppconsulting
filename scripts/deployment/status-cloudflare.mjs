import {readdirSync} from 'node:fs';
import {publicNewsletterEnabled} from '../../packages/config/form-protection.mjs';
import {createWorkerConfig} from '../worker-config.mjs';
import {boundedText,check,request,sha,uuid} from './status-report.mjs';

const migrationName=/^[0-9]{4}_[a-z0-9_]+\.sql$/;
const scope='cloudflare';
const unverified=(key,message,action)=>check('cloudflare.'+key,scope,'unverified',message,{action});

function cloudflareClient(fetch,accountId,token){
  async function inspect(path,sql){
    try {
      const read=sql===undefined?{}:{method:'POST',body:JSON.stringify({sql})};
      const response=await request(fetch,`https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`,{
        ...read,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      });
      if(!response.ok){await response.body?.cancel();return {status:response.status};}
      const data=JSON.parse(await boundedText(response));
      return {data:data.success===true?data.result:undefined};
    } catch {return {};}
  }
  return {inspect,read:async(...args)=>(await inspect(...args)).data};
}

async function activeRelease(api,versions,head){
  const ids=versions.map(version=>version.version_id).join(',');
  const builds=(await api(`/builds/builds?version_ids=${ids}`))?.builds;
  const value=versions.map(version=>({version:version.version_id,traffic:version.percentage,
    commit:sha(builds?.[version.version_id]?.build_trigger_metadata?.commit_hash)??null}));
  const key='cloudflare.activeRelease';
  if(head&&value.some(item=>item.commit&&item.commit!==head))return check(key,scope,'needs_action','Some live traffic is serving a different commit than the pinned branch head.',{value,action:'Inspect the active Cloudflare deployment and its traffic split.'});
  if(!head||value.some(item=>!item.commit))return check(key,scope,'unverified','Active traffic is known, but its source commit comparison is incomplete.',{value});
  return check(key,scope,'verified','All active traffic maps to the pinned branch commit.',{value});
}

async function migrationStatus(api,database,listMigrationFiles){
  const key='cloudflare.d1Migrations';
  const path=`/d1/database/${database}/query`;
  const ledger=(await api(path,"SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'd1_migrations'"))?.[0];
  if(ledger?.success!==true||!Array.isArray(ledger.results))return unverified('d1Migrations','The D1 metadata query was unavailable.');
  if(!ledger.results.some(row=>row.name==='d1_migrations'))return check(key,scope,'needs_action','The migration ledger is absent.',{action:'Review the existing D1 schema before proposing any migrations.'});
  const rows=(await api(path,'SELECT name FROM d1_migrations ORDER BY id LIMIT 1001'))?.[0];
  if(rows?.success!==true||!Array.isArray(rows.results)||rows.results.length>1000)return unverified('d1Migrations','The migration ledger could not be read completely.');
  const local=listMigrationFiles().filter(name=>migrationName.test(name)).sort();
  if(rows.results.some(row=>typeof row.name!=='string'||!migrationName.test(row.name)))return check(key,scope,'needs_action','The ledger includes names outside the supported migration convention.',{action:'Review the D1 ledger against the canonical migration files.'});
  const applied=rows.results.map(row=>row.name);
  const remote=new Set(applied);
  const pending=local.filter(name=>!remote.has(name));
  const unexpected=[...remote].filter(name=>!local.includes(name));
  const sequenceMatches=applied.every((name,index)=>name===local[index]);
  const matches=pending.length===0&&unexpected.length===0&&sequenceMatches;
  return check(key,scope,matches?'verified':'needs_action',matches?'The D1 ledger matches the canonical migration filenames.':'The D1 ledger and canonical migration files differ.',
    {value:{pending,unexpected,sequenceMatches},action:matches?undefined:'Review the migration plan and use the separately authorized migration workflow.'});
}

export async function collectCloudflareStatus(target,options,{fetch=globalThis.fetch,token=process.env.CLOUDFLARE_API_TOKEN,now=()=>new Date(),listMigrationFiles=()=>readdirSync('migrations')}={}){
  if(!token)return [unverified('worker','Cloudflare read credentials are unavailable.','Provide a Cloudflare read API token for the selected account.')];
  const {inspect,read:api}=cloudflareClient(fetch,target.accountId,token);
  const config=createWorkerConfig(target.project,{},target);
  const hostname=new URL(target.project.siteUrl).hostname;
  const {data:domains,status}=await inspect(`/workers/domains?hostname=${encodeURIComponent(hostname)}&service=${config.name}`);
  if(!Array.isArray(domains)){
    if(status===401||status===403)return [unverified('worker','Cloudflare denied access to the selected account or Worker.','Verify the token scope and account access.')];
    if(status===404)return [unverified('worker','Cloudflare did not expose the selected account or domain.','Check the configured Cloudflare account ID and permissions.')];
    return [unverified('worker','The Cloudflare provider check could not complete.','Retry the Cloudflare read check.')];
  }
  if(!domains.some(domain=>domain.hostname===hostname&&domain.service===config.name&&domain.enabled!==false&&(!domain.environment||domain.environment==='production')))
    return [check('cloudflare.worker',scope,'needs_action','The production hostname does not match the Worker in the selected account.',{action:'Check the production Worker custom-domain mapping.'})];
  const observedAt=now().toISOString();
  const checks=[check('cloudflare.worker',scope,'verified','The custom domain maps to the expected Worker in the selected account.',{observedAt})];
  const worker=`/workers/scripts/${config.name}`;
  const versions=(await api(worker+'/deployments'))?.deployments?.[0]?.versions?.filter(item=>item.percentage>0);
  if(!versions?.length||versions.length>20||versions.some(item=>!uuid(item.version_id)||!Number.isFinite(item.percentage))||Math.abs(versions.reduce((sum,item)=>sum+item.percentage,0)-100)>0.01)
    return [...checks,unverified('activeRelease','Active Worker versions could not be read.')];
  checks.push(await activeRelease(api,versions,options.head));
  const i=target.project.infrastructure;
  if(!(i.publicFormsEnabled||publicNewsletterEnabled(i)||i.sendingEnabled||i.contactCommissioning||i.newsletterCommissioning))return [...checks,check('cloudflare.d1Binding',scope,'not_applicable','The informational profile does not use a production D1 binding here.')];
  const database=config.d1_databases[0].database_id;
  const deployed=await Promise.all(versions.map(version=>api(worker+`/versions/${version.version_id}`)));
  if(deployed.some(version=>!Array.isArray(version?.resources?.bindings)))return [...checks,unverified('d1Binding','Bindings could not be read for every active Worker version.')];
  const bindingMatches=deployed.every(version=>version.resources.bindings.some(binding=>binding.name==='DB'&&binding.type==='d1'&&(binding.database_id??binding.id)===database));
  if(!bindingMatches)return [...checks,check('cloudflare.d1Binding',scope,'needs_action','At least one active Worker has a missing or different D1 binding.',{action:'Verify the production D1 binding before querying migrations.'})];
  checks.push(check('cloudflare.d1Binding',scope,'verified','Every active Worker version uses the expected D1 database.'));
  checks.push(options.d1Metadata?await migrationStatus(api,database,listMigrationFiles):unverified('d1Migrations','The remote migration ledger was not queried.','Use --hosted --d1-metadata when the remote metadata reads are authorized.'));
  return checks.map(item=>({...item,observedAt}));
}
