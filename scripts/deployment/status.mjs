import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseProject} from '../../packages/config/project.mjs';
import {parseProductionTarget} from './production.mjs';
import {check, nextAction, sha} from './status-report.mjs';

export function parseStatusArgs(args) {
  const flags = new Set();
  let config = 'deployment.production.json';
  const values = args[0] === '--' ? args.slice(1) : args;
  for (let index = 0; index < values.length; index++) {
    const option = values[index];
    if (!['--config','--local','--hosted','--d1-metadata','--json'].includes(option) || flags.has(option)) throw Error('Invalid or duplicate option');
    flags.add(option);
    if (option === '--config') {
      config = values[++index];
      if (!config || config.startsWith('-')) throw Error('--config requires a file');
    }
  }
  if (flags.has('--local') && flags.has('--hosted')) throw Error('--local and --hosted are mutually exclusive');
  if (flags.has('--d1-metadata') && !flags.has('--hosted')) throw Error('--d1-metadata requires --hosted');
  return {config, mode:flags.has('--local')?'local':flags.has('--hosted')?'hosted':'public', d1Metadata:flags.has('--d1-metadata'), json:flags.has('--json')};
}

function gitState() {
  function git(args) {
    try {return execFileSync('git', args, {encoding:'utf8', timeout:4000, windowsHide:true, stdio:['ignore','pipe','ignore']}).trim();}
    catch {return undefined;}
  }
  const origin = git(['remote','get-url','origin']);
  const repository = origin?.match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/i)?.[1];
  const files = git(['--no-optional-locks','status','--porcelain']);
  return {repository, branch:git(['branch','--show-current']), commit:sha(git(['rev-parse','HEAD'])), dirty:files===undefined?undefined:Boolean(files)};
}

export async function runStatus(options, dependencies) {
  const {target, git} = dependencies;
  const state = git();
  const pinned = target.status?.github?.repository;
  const originMatches = pinned && state.repository && pinned.toLowerCase() === state.repository.toLowerCase();
  const originStatus = !pinned || !state.repository ? 'unverified' : originMatches ? 'verified' : 'needs_action';
  const checks = [
    check('target.config','local','configured','Production target parsed.',{value:{profile:target.project.profile,cloudflareAccount:target.accountId,github:target.status?.github,aws:target.status?.aws,tina:target.status?.tina,publicContact:target.project.infrastructure.publicFormsEnabled,publicNewsletter:target.project.infrastructure.publicNewsletterEnabled,sending:target.project.infrastructure.sendingEnabled}}),
    check('git.origin','local',originStatus,originMatches?'Git origin matches the pinned repository.':'Git origin identity is missing or differs from the pinned repository.',{value:{expected:pinned,observed:state.repository},action:originMatches?undefined:'Verify the Git origin and pin the intended production repository.'}),
    check('git.checkout','local',state.commit?'verified':'unverified',state.dirty?'The local checkout has uncommitted changes.':'Local checkout inspected.',{value:{branch:state.branch,commit:state.commit,dirty:state.dirty}}),
  ];
  async function collect(name, probe, ...args) {
    try {return await probe(...args);}
    catch {return [check(`${name}.probe`,name,'unverified','The provider check did not complete.',{action:`Review ${name} access and retry.`})];}
  }
  if (options.mode !== 'local') checks.push(...await collect('public',dependencies.publicStatus,target));
  if (options.mode === 'hosted') {
    const head = checks.find(item=>item.key==='github.branch'&&item.status==='verified')?.value?.commit;
    const hosted = await Promise.all([
      collect('cloudflare',dependencies.cloudflare,target,{d1Metadata:options.d1Metadata,head}),
      collect('messaging',dependencies.messaging,target),
    ]);
    checks.push(...hosted.flat());
  } else {
    checks.push(check('hosted.access','hosted','unverified','Authenticated provider checks were not requested.',{action:'Run pnpm deploy:status -- --hosted for authenticated read checks.'}));
  }
  return {target:{application:target.application,siteUrl:target.project.siteUrl,mode:options.mode},checks,nextAction:nextAction(checks)};
}

async function main() {
  const options = parseStatusArgs(process.argv.slice(2));
  let target;
  try {
    const source = parseProject(JSON.parse(readFileSync('project.json','utf8')));
    target = parseProductionTarget(JSON.parse(readFileSync(options.config,'utf8')), source);
  } catch {throw Error('The local project or production target is unreadable or invalid');}
  const dependencies = {target,git:gitState,
    publicStatus:async target => (await import('./status-public.mjs')).collectPublicStatus(target,{token:options.mode==='hosted'?(process.env.GH_TOKEN??process.env.GITHUB_TOKEN):undefined}),
    cloudflare:async (...args) => (await import('./status-cloudflare.mjs')).collectCloudflareStatus(...args),
    messaging:async target => (await import('./status-messaging.mjs')).collectMessagingStatus(target),
  };
  const report = await runStatus(options,dependencies);
  if (options.json) console.log(JSON.stringify(report,null,2));
  else {
    console.log(`${report.target.application} · ${report.target.siteUrl} · ${options.mode}`);
    for (const item of report.checks) console.log(`${item.key.padEnd(27)} ${item.status.padEnd(14)} ${item.message}${item.value===undefined?'':` ${JSON.stringify(item.value)}`}`);
    console.log(`Next action: ${report.nextAction}`);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {await main();}
  catch (error) {console.error(error.message);process.exitCode=1;}
}
