import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseProject} from '../packages/config/project.mjs';
import {readContent} from '../packages/content/read.mjs';
import {localizeContent} from '../packages/content/localize.mjs';
import {beforeSubmit, validateCurrentSave} from '../tina/validation';
import {sectionCopyFields} from '../tina/fields/section-copy';
import {parseMDX} from '@tinacms/mdx';
import {signupSchema} from '../packages/contracts';
import {createNewsletterRequest} from '../apps/site/src/scripts/newsletter-form';
import {articleSchema, settingsSchema} from '../packages/content/schemas.mjs';
import {article} from '../tina/collections/article';
import {pages} from '../tina/collections/page';
import {settings} from '../tina/collections/settings';
import {articleFilename, prepareArticleSave} from '../tina/collections/article-workflow';
const project=parseProject(JSON.parse(readFileSync('project.json','utf8')));
const snapshot=()=>readContent(process.cwd(),project);
const originalArticleSlugs = ['a-good-start', 'the-small-details'];

it('uses Greek as the only public language and as the direct CMS editing language',()=>{
 expect(project.locale).toBe('el');
 expect(project.languages.map(language=>language.code)).toEqual(['el']);
 const source=snapshot();
 expect(()=>localizeContent(source,'en',project)).toThrow(/Unconfigured locale/);
 for(const record of [source.settings,...source.pages,...source.articles,...source.offerings,...source.people]) {
  expect(record.translations).toEqual({});
 }
 for(const slug of originalArticleSlugs) {
  expect(source.articles.find(article=>article.slug===slug)?.title).toMatch(/[Α-ω]/);
 }
 for(const fields of [article(project).fields!,settings(project).fields!,...pages(project).templates.map(template=>template.fields)]) {
  expect(fields.some(field=>field.name==='translations')).toBe(false);
 }
});

it('allows undated draft articles and requires a publication date per published language',()=>{
 const existing=JSON.parse(readFileSync('content/articles/a-good-start.json','utf8'));
 const draft={...existing,status:'draft',publishAt:undefined,translations:{
  en:{status:'draft',title:'Draft translation',description:'',body:'',publishAt:undefined},
 }};
 expect(articleSchema.parse(draft).publishAt).toBeUndefined();
 expect(articleSchema.safeParse({...draft,status:'published'}).error?.issues).toContainEqual(
  expect.objectContaining({path:['publishAt'],message:'Choose a publication date before publishing this language.'}),
 );
 expect(articleSchema.safeParse({...draft,translations:{en:{...draft.translations.en,status:'published'}}}).error?.issues).toContainEqual(
  expect.objectContaining({path:['translations','en','publishAt'],message:'Choose a publication date before publishing this language.'}),
 );
 expect(articleSchema.safeParse({...draft,publishAt:'invalid'}).success).toBe(false);
 expect(articleSchema.safeParse(existing).success).toBe(true);
});

it('lets editors open article image fields while correcting an invalid form',()=>{
 const fields=article(project).fields!;
 const image=fields.find(field=>field.name==='image');
 expect(image?.ui?.component).toBeTypeOf('function');
 expect(fields.find(field=>field.name==='publishAt')?.description).toMatch(/current date when publishing/i);
});

it('marks only editorial inputs required and generates the filename',()=>{
 const config=article(project);
 const labels=Object.fromEntries(config.fields!.map(field=>[field.name,field.label]));
 expect(config.ui?.filename?.readonly).toBe(true);
 expect(config.ui?.filename?.slugify?.({title:'À useful start'})).toBe('a-useful-start');
 expect(labels).toMatchObject({
  status:'Publication status (required)',title:'Title (required)',description:'Short introduction (required)',
  body:'Main content (required)',publishAt:'Publication date',image:'Image',
 });
 for(const name of ['contentId','slug','createdAt','authorId','offeringId'])expect(config.fields!.find(field=>field.name===name)?.ui?.component).toBe('hidden');
});

it('generates stable new article identities and dates only published languages',()=>{
 const title='Μια νέα αρχή';
 const filename=articleFilename({title});
 expect(filename).toBe('mia-nea-archi');
 expect(articleFilename({title:'123 test'})).toBe('article-123-test');
 const values={filename,title,status:'published',translations:{el:{status:'draft',title:'Ελληνικά'}}};
 const now='2026-12-01T10:00:00.000Z';
 const created=prepareArticleSave(values,{operation:'create',relativePath:filename+'.json',filename},now);
 expect(created).toMatchObject({filename,contentId:filename,slug:filename,createdAt:now,publishAt:now});
 expect(created.translations.el).not.toHaveProperty('publishAt');
 expect(values).not.toHaveProperty('publishAt');
 const {filename:_,...saved}=created;
 const edited=prepareArticleSave({...saved,title:'Renamed',translations:{el:{status:'published',title:'Ελληνικά',publishAt:'2027-01-01T00:00:00Z'}}},{operation:'update',relativePath:filename+'.json'},'2026-12-02T10:00:00.000Z');
 expect(edited).toMatchObject({contentId:filename,slug:filename,createdAt:now,publishAt:now,translations:{el:{publishAt:'2027-01-01T00:00:00Z'}}});
 const staleForm={...edited,publishAt:undefined};
 const savedAgain=prepareArticleSave(staleForm,{operation:'update',relativePath:filename+'.json'},'2026-12-03T10:00:00.000Z',edited);
 expect(savedAgain).toHaveProperty('publishAt',now);
 const existing=JSON.parse(readFileSync('content/articles/a-good-start.json','utf8'));
 expect(()=>beforeSubmit({...existing,slug:'changed'},'article',project,existing,{operation:'update',relativePath:'a-good-start.json'})).toThrow(/cannot be changed/);
});

it('treats a cleared article image as absent while validating actual image paths',()=>{
 const existing=JSON.parse(readFileSync('content/articles/a-good-start.json','utf8'));
 for(const image of [{},{src:'',crop:'center'},{src:null,crop:'top'}]){
  expect(articleSchema.parse({...existing,image}).image).toBeUndefined();
 }
 expect(articleSchema.safeParse({...existing,image:{src:'https://example.com/image.png'}}).success).toBe(false);
 expect(articleSchema.safeParse({...existing,image:{src:'',unexpected:true}}).success).toBe(false);
});

it('saves unrelated Settings changes with hosted Tina logo previews and preserves native values',async()=>{
 const clientId='11111111-2222-4333-8444-555555555555';
 const raw=JSON.parse(readFileSync('content/settings/site.json','utf8'));
 for(const key of ['logo','logoRetina'])raw.brand[key]='https://assets.tina.io/'+clientId+raw.brand[key].slice('/uploads'.length);
 raw.accessibility.enabled=false;
 const before=structuredClone(raw);
 const records:Record<string,Array<{filename:string;values:unknown}>>={settings:[{filename:'site.json',values:raw}],campaign:[]};
 const {readdirSync}=await import('node:fs');
 for(const [collection,directory] of Object.entries({page:'pages',offering:'offerings',person:'people',article:'articles'})){
  const folder='content/'+directory;
  records[collection]=readdirSync(folder).filter(name=>name.endsWith('.json')).map(filename=>({filename,values:JSON.parse(readFileSync(folder+'/'+filename,'utf8'))}));
 }
 const cms={api:{tina:{clientId,request:async(query:string)=>{
  const key=query.match(/\{(\w+)Connection/)![1];
  return {[key+'Connection']:{edges:records[key].map(record=>({node:{_sys:{relativePath:record.filename},_values:record.values}})),pageInfo:{hasNextPage:false}}};
 }}}};
 const submission={operation:'update' as const,relativePath:'site.json'};
 expect(await validateCurrentSave(raw,'settings',project,cms,submission)).toBe(raw);
 expect(raw).toEqual(before);
 for(const logo of ['https://example.com/'+clientId+'/ppconsulting-logo.png','https://assets.tina.io/other-project/logo.png','https://assets.tina.io/'+clientId+'/%2e%2e/logo.png']){
  await expect(validateCurrentSave({...raw,brand:{...raw.brand,logo}},'settings',project,cms,submission)).rejects.toThrow(/original local/);
 }
});

it('keeps the newsletter prompt and hosted form protection off for the informational release',async()=>{
 const {formProtection}=await import('../packages/config/form-protection.mjs');
 const {resolveNewsletterExperience}=await import('../packages/content/newsletter.mjs');
 const settings=localizeContent(snapshot(),'el',project).settings;
 const hosted=parseProject({...project,environment:'production',siteUrl:'https://ppconsulting.cc',infrastructure:{...project.infrastructure,turnstileSiteKey:'site-key',publicFormsEnabled:false}});
 expect(formProtection(hosted)).toEqual({mode:'unavailable',siteKey:''});
 expect(resolveNewsletterExperience(settings,hosted,{locale:'el',privacyHref:'/el/privacy',pageKind:'home',localProtectionAvailable:false})).toBeNull();
 expect(formProtection(project).mode).toBe('local');
});

it('shares optional local brand assets across languages and rejects external image URLs',()=>{
 const source=snapshot();
 const logo='/uploads/ppconsulting-logo.png',logoRetina='/uploads/ppconsulting-logo-2x.png';
 source.settings=settingsSchema.parse({...source.settings,brand:{...source.settings.brand,logo,logoRetina}});
 expect(localizeContent(source,'el',project).settings.brand).toMatchObject({logo,logoRetina});
 expect(settingsSchema.safeParse({...source.settings,brand:{...source.settings.brand,logo:'https://example.com/logo.png'}}).success).toBe(false);
});

it('requires a recognised subscriber type and includes it in the newsletter request',async()=>{
 const requestKey='73be6d40-f858-4eb7-9c36-719986c16cc4';
 const payload={requestKey,email:'visitor@example.com',consent:true,interest:'updates',turnstileToken:'local'};
 expect(signupSchema.safeParse(payload).success).toBe(false);
 expect(signupSchema.safeParse({...payload,subscriberType:'unknown'}).success).toBe(false);
 expect(signupSchema.parse({...payload,subscriberType:'individual'}).subscriberType).toBe('individual');
 let submitted:unknown;
 const request=createNewsletterRequest({interest:'updates',coordinator:{busy:false,listeners:new Set()},token:()=>payload.turnstileToken,uuid:()=>requestKey,onAccepted:()=>{},fetch:async(_url,options)=>{
  submitted=JSON.parse(String(options?.body));
  return new Response(null,{status:202});
 }});
 expect(await request.submit(payload.email,true,'')).toBe('invalid');
 expect(await request.submit(payload.email,true,'business')).toBe('accepted');
 expect(submitted).toEqual({...payload,subscriberType:'business'});
});
it('preserves the Greek financial catalog, relationships and inert delivery',()=>{
 const source=snapshot();expect(source.pages).toHaveLength(6);expect(source.offerings).toHaveLength(7);expect(source.people).toHaveLength(1);
 expect(project.infrastructure.sendingEnabled).toBe(false);expect(project.infrastructure.marketingEnabled).toBe(false);expect(source.settings.brand.name).toBe('PPConsulting');
 const c=localizeContent(source,'el',project);expect(c.pages.find(p=>p._template==='offerings')!.path).toBe('/el/offerings');expect(c.offerings.map(o=>o.slug)).toContain('investment-planning');
 for(const slug of originalArticleSlugs) {
  const article=c.articles.find(record=>record.slug===slug);
  expect(article?.authorId).toBe('alex');
  expect(c.offerings.some(offering=>offering.contentId===article?.offeringId)).toBe(true);
 }
 expect(JSON.stringify(c)).not.toContain('AXIA');expect(JSON.stringify(c)).not.toContain('?offering=');
});
it('section appearance and localized native editor values survive validation without AST mutation',()=>{
 const current=JSON.parse(readFileSync('content/pages/home.json','utf8'));const candidate=structuredClone(current);
 candidate.sections.find((s:any)=>s.id==='perspective').appearance.backgroundColor='#20364f';
 const entry=candidate.copy.sections.find((s:any)=>s.id==='hero');entry.eyebrow=parseMDX('A **clearer** view',{name:'eyebrow',type:'rich-text',templates:[]},u=>u);
 const original=structuredClone(candidate);expect(beforeSubmit(candidate,'page',project,current)).toBe(candidate);expect(candidate).toEqual(original);
 expect(sectionCopyFields('hero').find(f=>f.name==='eyebrow')!.type).toBe('rich-text');expect(sectionCopyFields('steps').some(f=>f.name==='link')).toBe(true);
});
it('optional visibility keeps required capabilities and preserves Greek copy',()=>{
 const current=JSON.parse(readFileSync('content/pages/home.json','utf8'));const candidate=structuredClone(current);candidate.sections.find((s:any)=>s.id==='perspective').enabled=false;
 expect(beforeSubmit(candidate,'page',project,current)).toBe(candidate);expect(candidate.copy.sections.some((s:any)=>s.id==='perspective')).toBe(true);
 candidate.sections[0].enabled=false;expect(()=>beforeSubmit(candidate,'page',project,current)).toThrow();
});

it('background controls reuse registered native fields instead of raw schema descriptors',async()=>{
 const {appearanceChildFields}=await import('../tina/fields/composition');const Native=()=>null;
 const fields=appearanceChildFields({fields:[{name:'appearance',fields:[{name:'surface',component:'select'},{name:'backgroundImage',component:Native},{name:'imageOpacity',component:'number'}]}]},2);
 expect(fields.map((f:any)=>f.name)).toEqual(['sections.2.appearance.backgroundImage','sections.2.appearance.imageOpacity']);expect(fields[0].component).toBe(Native);
});

it('CMS receives the selected theme without infrastructure credentials',async()=>{
 const {createCmsDescriptor}=await import('../scripts/cms-descriptor.mjs');const value=createCmsDescriptor(process.cwd(),project);expect(value.project.design.theme).toBe('advisory');expect(value.project).not.toHaveProperty('infrastructure');
});
