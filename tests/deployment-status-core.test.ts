import {readFileSync} from 'node:fs';
import {expect, it, vi} from 'vitest';
import {parseProject} from '../packages/config/project.mjs';
import {parseProductionTarget} from '../scripts/deployment/production.mjs';
import {parseStatusArgs, runStatus} from '../scripts/deployment/status.mjs';

const source = parseProject(JSON.parse(readFileSync('project.json', 'utf8')));
const input = JSON.parse(readFileSync('deployment.production.json', 'utf8'));

it('preserves older targets and validates optional status identities', () => {
  expect(parseProductionTarget({...input, status:undefined}, source).status).toBeUndefined();
  expect(() => parseProductionTarget({...input,status:{github:{repository:'https://example.com/e/r',branch:'main'}}}, source)).toThrow();
});

it('rejects invalid mode combinations', () => {
  expect(() => parseStatusArgs(['--local','--hosted'])).toThrow();
  expect(() => parseStatusArgs(['--d1-metadata'])).toThrow();
  expect(() => parseStatusArgs(['--config','--json'])).toThrow();
});

it('reports a fork before optional checks and never invokes providers in local mode', async () => {
  const provider = vi.fn(() => { throw Error('offline'); });
  const target = parseProductionTarget({...input,status:{github:{repository:'owner/site',branch:'main'}}}, source);
  const report = await runStatus(parseStatusArgs(['--local','--json']), {
    target, git:() => ({repository:'someone/site',branch:'main',dirty:false}),
    publicStatus:provider, cloudflare:provider, messaging:provider,
  });
  expect(provider).not.toHaveBeenCalled();
  expect(report.checks).toContainEqual(expect.objectContaining({key:'git.origin',status:'needs_action'}));
  expect(report.nextAction).toMatch(/origin/i);
  expect(JSON.stringify(report)).not.toContain('accessAudience');
});
