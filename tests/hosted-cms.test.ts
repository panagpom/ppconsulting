import { expect, it, vi } from 'vitest';
import cms from '../worker/cms';
import type { CmsEnvironment } from '../worker/cms';
import { editor, HttpError } from '../worker/security';
import { readFileSync } from 'node:fs';
import { parseProject } from '../packages/config/project.mjs';
import { createInformationalConfig, createCommissioningConfig, createPublicNewsletterConfig } from '../scripts/deployment/build-production.mjs';
import { formProtection } from '../packages/config/form-protection.mjs';
import { parseProductionTarget } from '../scripts/deployment/production.mjs';

vi.mock('../worker/security', async (importOriginal) => ({
  ...await importOriginal<typeof import('../worker/security')>(),
  editor: vi.fn(),
}));

it('packages only the informational site and Access-protected editor', () => {
  const project = parseProject(JSON.parse(readFileSync('project.json', 'utf8')));
  const input = {
    format: 1, application: project.name, target: 'production',
    accountId: '1234567890abcdef1234567890abcdef', siteUrl: 'https://example.org',
    infrastructure: {
      publicFormsEnabled: false, accessIssuer: 'https://team.cloudflareaccess.com',
      accessAudience: 'a'.repeat(64), adminEmails: ['admin@example.org'],
    },
  };
  const config = createInformationalConfig(input, project, 'run-test');
  expect(config.name).toBe(project.name + '-production');
  expect(config.main).toBe('run-test/worker/cms.ts');
  expect(config.routes).toEqual([{pattern: 'example.org', custom_domain: true}]);
  expect(config.observability).toEqual({logs:{enabled:true,invocation_logs:false,persist:true}});
  expect(config.assets).toMatchObject({
    directory: 'run-test/apps/site/dist', run_worker_first: ['/cms', '/cms/*'],
  });
  expect(config).not.toHaveProperty('d1_databases');
  expect(config).not.toHaveProperty('queues');
  for (const flag of ['publicFormsEnabled', 'publicNewsletterEnabled', 'sendingEnabled', 'marketingEnabled']) {
    expect(() => createInformationalConfig({
      ...input, infrastructure: {...input.infrastructure, [flag]: true},
    }, project, 'run-test')).toThrow(/informational/i);
  }
  expect(() => createInformationalConfig({
    ...input, infrastructure: {...input.infrastructure, adminEmails: []},
  }, project, 'run-test')).toThrow(/Access/);
});

it('can build a public newsletter protected by Turnstile while the public contact form stays disabled', () => {
  const project = parseProject(JSON.parse(readFileSync('project.json', 'utf8')));
  const production = JSON.parse(readFileSync('deployment.production.json', 'utf8'));
  const input = {...production, infrastructure: {...production.infrastructure, publicFormsEnabled:false, contactCommissioning:true}};
  const config = createPublicNewsletterConfig(input, project, 'run-test');
  expect(config.vars).toMatchObject({ SENDING_ENABLED: 'true', MARKETING_ENABLED: 'false' });
  expect(config.main).toBe('run-test/worker/index.ts');
  expect(config.observability).toEqual({logs:{enabled:true,invocation_logs:false,persist:true}});
  const publicProject = parseProductionTarget(input, project).project;
  expect(formProtection(publicProject, false, 'newsletter')).toEqual({mode:'turnstile', siteKey:input.infrastructure.turnstileSiteKey});
  expect(formProtection(publicProject)).toEqual({mode:'unavailable', siteKey:''});
  expect(formProtection(publicProject, true, 'newsletter').mode).toBe('unavailable');
  expect(() => createPublicNewsletterConfig(input, {...project, legalReviewed:false}, 'run-test')).toThrow(/legal wording/i);
  expect(() => createPublicNewsletterConfig({
    ...input, infrastructure: {...input.infrastructure, newsletterRetentionEnabled:false},
  }, project, 'run-test')).toThrow(/public newsletter/i);
  expect(() => createCommissioningConfig(input, project, 'run-test')).toThrow(/commissioning/i);
});

it('allows a Turnstile-protected public contact form alongside the public newsletter when explicitly enabled', () => {
  const project = parseProject(JSON.parse(readFileSync('project.json', 'utf8')));
  const target = JSON.parse(readFileSync('deployment.production.json', 'utf8'));
  const config = createPublicNewsletterConfig(target, project, 'run-test');
  expect(config.vars).toMatchObject({NOTIFICATION_EMAIL:target.infrastructure.notificationEmail});
  const production = parseProductionTarget(target, project).project;
  expect(production.infrastructure.contactRetentionMonths).toBe(12);
  expect(production.infrastructure.runtimeBudget).toMatchObject({dailyDispatchLimit:50, transactionalReserve:50});
  expect(() => createPublicNewsletterConfig({
    ...target, infrastructure: {...target.infrastructure, contactRetentionMonths:undefined},
  }, project, 'run-test')).toThrow(/contact retention period/);
  for (const kind of ['contact', 'newsletter'] as const) {
    expect(formProtection(production, false, kind)).toEqual({mode:'turnstile', siteKey:target.infrastructure.turnstileSiteKey});
  }
  expect(() => createPublicNewsletterConfig({
    ...target, infrastructure: {...target.infrastructure, contactCommissioning:true},
  }, project, 'run-test')).toThrow(/public form to be closed/);
  expect(() => createPublicNewsletterConfig({
    ...target, infrastructure: {...target.infrastructure, publicFormsEnabled:false, contactCommissioning:true, notificationEmail:'other@example.org'},
  }, project, 'run-test')).toThrow(/administrator as the test recipient/);
});

it('only serves the hosted editor to authorized requests and replaces its inherited CSP', async () => {
  const fetchAsset = vi.fn(async () => new Response('editor', {headers:{
    'Content-Security-Policy': "default-src 'self'",
    'Content-Security-Policy-Report-Only': "default-src 'none'",
  }}));
  const env = {ENVIRONMENT:'production',ASSETS:{fetch:fetchAsset}} as unknown as CmsEnvironment;

  vi.mocked(editor).mockRejectedValueOnce(new HttpError(403,'Editor access is required.'));
  const request = new Request('https://ppconsulting.cc/cms/index.html');
  const denied = await cms.fetch(request,env);
  expect(denied.status).toBe(403);
  expect(fetchAsset).not.toHaveBeenCalled();

  vi.mocked(editor).mockResolvedValueOnce('editor@example.com');
  const allowed = await cms.fetch(request,env);
  expect(await allowed.text()).toBe('editor');
  expect(allowed.headers.get('Content-Security-Policy')).toContain('https://*.tinajs.io');
  const connectSources = allowed.headers.get('Content-Security-Policy')?.split(';')
    .map(directive => directive.trim().split(/\s+/))
    .find(([name]) => name === 'connect-src');
  expect(connectSources).toContain('https://s3.us-east-1.amazonaws.com');
  expect(allowed.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
  expect(allowed.headers.get('Cache-Control')).toBe('no-store');

  const publicRequest = new Request('https://ppconsulting.cc/el');
  const publicResponse = await cms.fetch(publicRequest,env);
  expect(publicResponse.headers.get('Content-Security-Policy')).toBe("default-src 'self'");
  expect(editor).toHaveBeenCalledTimes(2);
  expect(fetchAsset).toHaveBeenLastCalledWith(publicRequest);
});

it('keeps newsletter commissioning separate from the informational Worker', () => {
  const project = parseProject(JSON.parse(readFileSync('project.json', 'utf8')));
  const production = JSON.parse(readFileSync('deployment.production.json', 'utf8'));
  const target = {...production, infrastructure: {
    ...production.infrastructure, newsletterCommissioning:true, publicFormsEnabled:false, publicNewsletterEnabled:false, contactCommissioning:false,
    newsletterRetentionEnabled:false, runtimeBudget:{dailyDispatchLimit:5,transactionalReserve:5},
  }};
  const config = createCommissioningConfig(target, project, 'run-test');
  expect(config.main).toBe('run-test/worker/index.ts');
  expect(config.vars.ALLOWED_RECIPIENTS).toBe('panagpom@gmail.com');
  expect(config.vars.MARKETING_ENABLED).toBe('false');
  expect(config.d1_databases[0].database_id).toBe(target.infrastructure.databaseId);
  expect(config.queues.consumers[0].dead_letter_queue).toBe('ppconsulting-production-dead');
  expect(config.assets.run_worker_first).toContain('/cms/*');
  expect(() => createInformationalConfig(target, project, 'run-test')).toThrow(/informational/i);
  expect(() => createCommissioningConfig({
    ...target, infrastructure: {...target.infrastructure, allowedRecipients: []},
  }, project, 'run-test')).toThrow(/commissioning/i);
  expect(() => createCommissioningConfig({
    ...target, infrastructure: {...target.infrastructure, publicFormsEnabled: true},
  }, project, 'run-test')).toThrow(/commissioning/i);
});
