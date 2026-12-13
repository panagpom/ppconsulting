import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {parseProject} from '../packages/config/project.mjs';
import {parseProductionTarget} from '../scripts/deployment/production.mjs';
import {collectCloudflareStatus} from '../scripts/deployment/status-cloudflare.mjs';

const target=parseProductionTarget(JSON.parse(readFileSync('deployment.production.json','utf8')),parseProject(JSON.parse(readFileSync('project.json','utf8'))));
const first='11111111-1111-4111-8111-111111111111';
const second='22222222-2222-4222-8222-222222222222';
const head='a'.repeat(40);
function fixture({wrongBinding=false,missingLedger=false,missingLineage=false,applied=['0001_initial.sql']}={}) {
  const queries:string[]=[];
  const fetcher:typeof fetch=async (input,init)=>{
    const url=new URL(String(input));
    expect(url.pathname).toContain(`/accounts/${target.accountId}/`);
    const reply=(result:unknown)=>Response.json({success:true,result});
    if(url.pathname.endsWith('/domains'))return reply([{hostname:'ppconsulting.cc',service:'ppconsulting-production',environment:'production'}]);
    if(url.pathname.endsWith('/deployments'))return reply({deployments:[{versions:[{version_id:first,percentage:75},{version_id:second,percentage:25}]}]});
    if(url.pathname.endsWith('/builds/builds'))return reply({builds:{[first]:{build_trigger_metadata:{commit_hash:head}},...missingLineage?{}:{[second]:{build_trigger_metadata:{commit_hash:'b'.repeat(40)}}}}});
    if(url.pathname.includes('/versions/'))return reply({resources:{bindings:[{name:'DB',type:'d1',id:wrongBinding?first:target.project.infrastructure.databaseId},{name:'SECRET',text:'redact-this'}]}});
    if(url.pathname.endsWith('/query')){
      expect(init?.method).toBe('POST');
      const {sql}=JSON.parse(String(init?.body));queries.push(sql);
      return reply([{success:true,results:sql.includes('sqlite_schema')?(missingLedger?[]:[{name:'d1_migrations'}]):applied.map(name=>({name}))}]);
    }
    throw Error('Unexpected request');
  };
  return {queries,dependencies:{fetch:fetcher,token:'secret',listMigrationFiles:()=>['0001_initial.sql','0002_workflow_cursor.sql']}};
}

it('preserves traffic and identifies an older live commit without reading D1 by default',async()=>{
  const {queries,dependencies}=fixture();
  const checks=await collectCloudflareStatus(target,{d1Metadata:false,head},dependencies);
  expect(checks).toContainEqual(expect.objectContaining({key:'cloudflare.activeRelease',status:'needs_action',value:[{version:first,traffic:75,commit:head},{version:second,traffic:25,commit:'b'.repeat(40)}]}));
  expect(queries).toEqual([]);
  expect(JSON.stringify(checks)).not.toContain('redact-this');
});

it('rejects a ledger with a skipped or duplicated sequence',async()=>{
  for(const applied of [['0002_workflow_cursor.sql'],['0001_initial.sql','0001_initial.sql','0002_workflow_cursor.sql']]){
    const {dependencies}=fixture({applied});
    const checks=await collectCloudflareStatus(target,{d1Metadata:true,head},dependencies);
    expect(checks).toContainEqual(expect.objectContaining({key:'cloudflare.d1Migrations',status:'needs_action',value:expect.objectContaining({sequenceMatches:false})}));
  }
});

it('distinguishes a Cloudflare transport outage from denied account access',async()=>{
  const options={d1Metadata:false,head};
  const outage=await collectCloudflareStatus(target,options,{token:'test',fetch:async()=>{throw Error('offline');}});
  const denied=await collectCloudflareStatus(target,options,{token:'test',fetch:async()=>new Response(null,{status:403})});
  expect(outage[0].action).toMatch(/Retry/);
  expect(denied[0].action).toMatch(/scope/);
});

it('uses only fixed metadata reads, handles an absent ledger, and stops on a mismatched binding',async()=>{
  const options={d1Metadata:true,head};
  const good=fixture();
  const status=await collectCloudflareStatus(target,options,good.dependencies);
  expect(good.queries).toEqual(["SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'd1_migrations'",'SELECT name FROM d1_migrations ORDER BY id LIMIT 1001']);
  expect(status).toContainEqual(expect.objectContaining({key:'cloudflare.d1Migrations',status:'needs_action',value:{pending:['0002_workflow_cursor.sql'],unexpected:[],sequenceMatches:true}}));
  const missing=fixture({missingLedger:true,missingLineage:true});
  const partial=await collectCloudflareStatus(target,options,missing.dependencies);
  expect(missing.queries).toHaveLength(1);
  expect(partial).toContainEqual(expect.objectContaining({key:'cloudflare.activeRelease',status:'unverified'}));
  const wrong=fixture({wrongBinding:true});
  await collectCloudflareStatus(target,options,wrong.dependencies);
  expect(wrong.queries).toEqual([]);
});
