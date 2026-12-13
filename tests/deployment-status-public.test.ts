import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {parseProject} from '../packages/config/project.mjs';
import {parseProductionTarget} from '../scripts/deployment/production.mjs';
import {collectPublicStatus} from '../scripts/deployment/status-public.mjs';

const target = parseProductionTarget(JSON.parse(readFileSync('deployment.production.json','utf8')),parseProject(JSON.parse(readFileSync('project.json','utf8'))));
const commit = 'a'.repeat(40);
const html = (body:string) => new Response(body,{headers:{'content-type':'text/html'}});

it('keeps build, form, DNS and Access evidence independent without leaking redirect data', async () => {
  const checks=await collectPublicStatus(target,{
    resolveDns:async()=>{throw Error('timeout with secret');},
    fetch:async (input,init)=>{
      expect(init?.redirect).toBe('manual');
      const url=new URL(String(input));
      if(url.pathname.includes('/git/ref/'))return Response.json({object:{sha:commit}});
      if(url.pathname.endsWith('/check-runs'))return Response.json({check_runs:[{head_sha:commit,name:'Workers Builds: ppconsulting-production',status:'completed',conclusion:'success',app:{id:123},details_url:`https://dash.cloudflare.com/${target.accountId}/workers/services/view/ppconsulting-production/production/builds/test`},{head_sha:commit,name:'Workers Builds: ppconsulting-production',status:'completed',conclusion:'success',app:{id:85455,slug:'cloudflare-workers-and-pages'},details_url:`https://dash.cloudflare.com/${target.accountId}/workers/services/view/ppconsulting-production/production/builds/test`}]});
      if(url.pathname==='/cms')return new Response(null,{status:302,headers:{location:`${target.project.infrastructure.accessIssuer}/cdn-cgi/access/login?token=secret`}});
      if(url.pathname.endsWith('/contact'))return html('<p>Contact</p>');
      if(url.pathname.endsWith('/privacy'))return html('<p>No notice</p>');
      return html(`<form data-newsletter-form data-protection-mode="turnstile" data-protection-key="${target.project.infrastructure.turnstileSiteKey}"></form>`);
    },
  });
  const status=Object.fromEntries(checks.map(check=>[check.key,check.status]));
  expect(status).toMatchObject({'github.branch':'verified','github.build':'verified','dns.dmarc':'unverified','site.contact':'needs_action','site.retention':'needs_action','tina.route':'verified','site.https':'verified'});
  expect(JSON.stringify(checks)).not.toContain('secret');
});

it('does not trust a build check published by another GitHub App',async()=>{
  const checks=await collectPublicStatus(target,{resolveDns:async()=>[],fetch:async input=>String(input).includes('/git/ref/')?Response.json({object:{sha:commit}}):String(input).endsWith('per_page=100')?Response.json({check_runs:[{head_sha:commit,name:'Workers Builds: ppconsulting-production',status:'completed',conclusion:'success',app:{id:123,slug:'another-app'},details_url:`https://dash.cloudflare.com/${target.accountId}/workers/services/view/ppconsulting-production/production/builds/test`}]}):html('<p>Site</p>')});
  expect(checks).toContainEqual(expect.objectContaining({key:'github.build',status:'unverified'}));
});

it('treats a rate-limited GitHub probe and a foreign redirect as unverified',async()=>{
  const checks=await collectPublicStatus(target,{resolveDns:async()=>[],fetch:async input=>String(input).includes('api.github.com')?new Response(null,{status:429}):new Response(null,{status:302,headers:{location:'https://example.net/el'}})});
  expect(checks).toContainEqual(expect.objectContaining({key:'github.build',status:'unverified'}));
  expect(checks).toContainEqual(expect.objectContaining({key:'site.https',status:'unverified'}));
});

it('does not expect newsletter signup or DMARC for an informational setup',async()=>{
  const project={...target.project, profile:'enquiries' as const, modules:{...target.project.modules,newsletterPrompt:false},
    infrastructure:{...target.project.infrastructure,publicFormsEnabled:false,publicNewsletterEnabled:false,sendingEnabled:false}};
  const checks=await collectPublicStatus({...target,project},{resolveDns:async()=>[],fetch:async input=>String(input).includes('api.github.com')?new Response(null,{status:404}):html('<p>Site</p>')});
  expect(checks).toContainEqual(expect.objectContaining({key:'site.newsletter',status:'verified'}));
  expect(checks).toContainEqual(expect.objectContaining({key:'dns.dmarc',status:'not_applicable'}));
});

it('uses canonical routes when the production origin and Access issuer have trailing slashes',async()=>{
  const project={...target.project,siteUrl:target.project.siteUrl+'/',infrastructure:{...target.project.infrastructure,accessIssuer:target.project.infrastructure.accessIssuer+'/'}};
  const paths:string[]=[];
  const checks=await collectPublicStatus({...target,project},{resolveDns:async()=>[],fetch:async input=>{
    const url=new URL(String(input));
    if(url.hostname==='api.github.com')return new Response(null,{status:404});
    paths.push(url.pathname);
    return url.pathname==='/cms'?new Response(null,{status:302,headers:{location:project.infrastructure.accessIssuer+'cdn-cgi/access/login'}}):html('<p>Site</p>');
  }});
  expect(paths.sort()).toEqual(['/cms','/el','/el/contact','/el/privacy']);
  expect(checks).toContainEqual(expect.objectContaining({key:'tina.route',status:'verified'}));
});
