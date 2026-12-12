import {beforeEach, expect, it, vi} from 'vitest';
import worker from '../worker/index';
import type {Env} from '../worker/types';
import {admin, HttpError, verifyTurnstile} from '../worker/security';
import {recordSubscription} from '../worker/newsletter';
import {commissioningDeliveryAllowed} from '../worker/delivery';

const recipient = 'controlled@example.org';
vi.mock('../project.json', async original => {
  const {default:project} = await original<{default:typeof import('../project.json')}>();
  return {default:{...project,infrastructure:{
    ...project.infrastructure, newsletterCommissioning:true, publicFormsEnabled:false,
    allowedRecipients:['controlled@example.org'],
  }}};
});
vi.mock('../worker/security', async original => ({
  ...await original<typeof import('../worker/security')>(), admin:vi.fn(), verifyTurnstile:vi.fn(),
}));
vi.mock('../worker/newsletter', async original => ({
  ...await original<typeof import('../worker/newsletter')>(), recordSubscription:vi.fn(),
}));
vi.mock('../worker/workflow', () => ({WelcomeWorkflow:class {},startEnrollments:vi.fn()}));
const env = {
  ENVIRONMENT:'production', SITE_URL:'https://example.org', PROFILE:'newsletter',
  ALLOWED_RECIPIENTS:recipient, SENDING_ENABLED:'true',
  TURNSTILE_SITE_KEY:'public-test-site-key',
  TOKEN_SECRET:'test-token-secret', AWS_ACCESS_KEY_ID:'test-id', AWS_SECRET_ACCESS_KEY:'test-secret',
} as Env;
const context = {waitUntil:vi.fn()} as unknown as ExecutionContext;
const request = (path:string, origin='https://example.org', mode='send') => new Request('https://example.org'+path,{
  method:'POST', headers:{Origin:origin},
  body:new URLSearchParams({mode, subscriberType:'business', email:'different@example.org','cf-turnstile-response':'turnstile-token'}),
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(admin).mockResolvedValue(recipient);
  vi.mocked(verifyTurnstile).mockResolvedValue(undefined);
});

it('allows an Access-authenticated test only for the configured mailbox', async () => {
  expect((await worker.fetch(request('/cms/newsletter-test'), env, context)).status).toBe(200);
  expect(recordSubscription).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({
    email:recipient, consent:true, subscriberType:'business',
  }));
  expect(verifyTurnstile).toHaveBeenCalledWith(expect.any(Request),expect.anything(),'turnstile-token','subscribe');
});

it('hosts an Access-protected Turnstile smoke test for the public newsletter action', async () => {
  const response = await worker.fetch(new Request('https://example.org/cms/newsletter-test'), env, context);
  expect(response.headers.get('Content-Security-Policy')).toContain('frame-src https://challenges.cloudflare.com');
  expect(await response.text()).toContain('data-sitekey="public-test-site-key" data-action="subscribe"');
  vi.mocked(verifyTurnstile).mockRejectedValueOnce(new HttpError(400,'Invalid challenge'));
  expect((await worker.fetch(request('/cms/newsletter-test'),env,context)).status).toBe(400);
  const check = await worker.fetch(request('/cms/newsletter-test', undefined, 'check'),env,context);
  expect(await check.text()).toContain('Ο έλεγχος Turnstile ολοκληρώθηκε');
  expect(recordSubscription).not.toHaveBeenCalled();
});

it('shows the test page with sending disabled and hides the form', async () => {
  const response = await worker.fetch(new Request('https://example.org/cms/newsletter-test'), {
    ...env, SENDING_ENABLED:'false',
  }, context);
  expect(response.status).toBe(200);
  const page = await response.text();
  expect(page).toContain('Η αποστολή είναι απενεργοποιημένη');
  expect(page).not.toContain('<form');
});

it('rejects unauthorized, foreign-origin and disabled submissions before writing data', async () => {
  vi.mocked(admin).mockRejectedValueOnce(new HttpError(403,'Denied')).mockResolvedValueOnce('other@example.org');
  for (const status of [403,403]) {
    expect((await worker.fetch(request('/cms/newsletter-test'), env, context)).status).toBe(status);
  }
  expect((await worker.fetch(request('/cms/newsletter-test','https://foreign.example.org'), env, context)).status).toBe(403);
  expect((await worker.fetch(request('/cms/newsletter-test'), {...env,SENDING_ENABLED:'false'}, context)).status).toBe(503);
  expect((await worker.fetch(request('/cms/newsletter-test'), {...env,ALLOWED_RECIPIENTS:'other@example.org'}, context)).status).toBe(403);
  for (const path of ['/api/newsletter/subscribe','/api/contact','/api/admin/campaigns']) {
    expect((await worker.fetch(request(path), env, context)).status).toBe(404);
  }
  expect(recordSubscription).not.toHaveBeenCalled();
});

it('only allows sending confirmation jobs to the configured mailbox', () => {
  expect(commissioningDeliveryAllowed(env,'confirmation',recipient)).toBe(true);
  expect(commissioningDeliveryAllowed(env,'welcome',recipient)).toBe(false);
  expect(commissioningDeliveryAllowed(env,'confirmation','other@example.org')).toBe(false);
  expect(commissioningDeliveryAllowed({...env,ALLOWED_RECIPIENTS:'other@example.org'},'confirmation','other@example.org')).toBe(false);
});
