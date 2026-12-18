import {randomUUID} from 'node:crypto';
import {lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseProject} from '../../packages/config/project.mjs';
import {publicNewsletterEnabled} from '../../packages/config/form-protection.mjs';
import {withConfigureLock} from '../configure-safety.mjs';
import {runOwnedCommand} from '../owned-command.mjs';
import {createWorkerConfig} from '../worker-config.mjs';
import {parseProductionTarget} from './production.mjs';
import {regularBytes, regularTree, sanitizedBuildEnv, snapshotReleaseInputs} from './release-inputs.mjs';

const informationalTarget = 'scripts/deployment/informational-target.json';
const commissioningTarget = 'deployment.production.json';

function assertAccess(infrastructure) {
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(infrastructure.accessIssuer)
    || !/^[a-f0-9]{64}$/.test(infrastructure.accessAudience) || !infrastructure.adminEmails.length) {
    throw Error('Configure the production Cloudflare Access issuer, audience and administrators.');
  }
}

export function createInformationalConfig(input, source, runDirectory) {
  const target = parseProductionTarget(input, source);
  const {project} = target;
  const infrastructure = project.infrastructure;
  if (infrastructure.publicFormsEnabled || publicNewsletterEnabled(infrastructure) || infrastructure.sendingEnabled || infrastructure.marketingEnabled || infrastructure.newsletterCommissioning || infrastructure.contactCommissioning) {
    throw Error('The informational build requires public forms and delivery to be disabled.');
  }
  assertAccess(infrastructure);
  const base = createWorkerConfig(project, {siteUrl: '', workerUrl: '', tinaUrl: ''}, target);
  const {name, account_id, compatibility_date, compatibility_flags, workers_dev, preview_urls, routes, observability} = base;
  const {ENVIRONMENT, ACCESS_ISSUER, ACCESS_AUDIENCE, ADMIN_EMAILS, EDITOR_EMAILS} = base.vars;
  return {
    name, account_id, compatibility_date, compatibility_flags, workers_dev, preview_urls, routes, observability,
    main: runDirectory + '/worker/cms.ts',
    assets: {
      ...base.assets,
      directory: runDirectory + '/apps/site/dist',
      run_worker_first: ['/cms', '/cms/*'],
    },
    vars: {ENVIRONMENT, ACCESS_ISSUER, ACCESS_AUDIENCE, ADMIN_EMAILS, EDITOR_EMAILS},
  };
}

export function createCommissioningConfig(input, source, runDirectory) {
  const target = parseProductionTarget(input, source);
  const {project} = target;
  const i = project.infrastructure;
  if (!i.newsletterCommissioning || project.profile !== 'newsletter' || !project.modules.newsletterPrompt
    || i.publicFormsEnabled || i.publicNewsletterEnabled || i.marketingEnabled || i.contactCommissioning
    || i.allowedRecipients.length !== 1 || !i.adminEmails.includes(i.allowedRecipients[0].toLowerCase())
    || !newsletterDependenciesReady(i) || i.runtimeBudget.dailyDispatchLimit > 10) {
    throw Error('Newsletter commissioning needs an approved test recipient, protected forms, a small sending allowance and the hosted dependencies.');
  }
  return createHostedNewsletterConfig(target, runDirectory);
}

export function createPublicNewsletterConfig(input, source, runDirectory) {
  const target = parseProductionTarget(input, source);
  const {project} = target;
  const i = project.infrastructure;
  if (project.profile !== 'newsletter' || !project.modules.newsletterPrompt || i.newsletterCommissioning
    || i.publicNewsletterEnabled !== true || !i.sendingEnabled || !i.newsletterRetentionEnabled
    || !newsletterDependenciesReady(i) || i.runtimeBudget.transactionalReserve === 0) {
    throw Error('Public newsletter production needs an explicit signup setting, confirmation sending, retention cleanup, a dispatch reserve and the hosted dependencies.');
  }
  if (i.publicFormsEnabled && (input.infrastructure?.publicFormsEnabled !== true || !i.contactRetentionMonths)) {
    throw Error('Public contact requires explicit production enablement and a contact retention period.');
  }
  if (i.contactCommissioning && (i.publicFormsEnabled || !i.adminEmails.includes(i.notificationEmail.toLowerCase()))) {
    throw Error('Contact commissioning requires the public form to be closed and an administrator as the test recipient.');
  }
  if (!project.contentReviewed || !project.legalReviewed) {
    throw Error('Review the production content and legal wording before building a public newsletter signup.');
  }
  return createHostedNewsletterConfig(target, runDirectory);
}

function newsletterDependenciesReady(i) {
  return !/^0+$/.test(i.databaseId.replaceAll('-', ''))
    && Boolean(i.turnstileSiteKey) && !/^[123]x0{10}/.test(i.turnstileSiteKey)
    && Boolean(i.sesConfigurationSet) && i.snsTopicArn.startsWith(`arn:aws:sns:${i.sesRegion}:`)
    && Boolean(i.runtimeBudget.dailyDispatchLimit);
}

function createHostedNewsletterConfig(target, runDirectory) {
  const {project} = target;
  const i = project.infrastructure;
  assertAccess(i);
  const config = createWorkerConfig(project, {siteUrl:'', workerUrl:'', tinaUrl:''}, target);
  return {
    ...config, main: runDirectory + '/' + config.main,
    assets: {...config.assets, directory: runDirectory + '/' + config.assets.directory},
    d1_databases: config.d1_databases.map(binding => ({
      ...binding, migrations_dir: runDirectory + '/' + binding.migrations_dir,
    })),
  };
}

async function buildProduction(root, sourceEnv, mode) {
  const {npm_execpath: pnpm, TINA_CLIENT_ID, TINA_TOKEN} = sourceEnv;
  const searchToken = sourceEnv.TINA_SEARCH_TOKEN?.trim();
  if (!pnpm || !/^pnpm\.(c?js)$/.test(pnpm.split(/[\\/]/).at(-1))) {
    throw Error('Run build:production with pnpm 10.13.1.');
  }
  if (!TINA_CLIENT_ID || !TINA_TOKEN) {
    throw Error('Set TINA_CLIENT_ID and the read-only TINA_TOKEN in the build environment.');
  }
  if (!['22', '24'].includes(process.versions.node.split('.')[0])) {
    throw Error('The production build requires Node 22 or 24.');
  }
  await withConfigureLock(root, async () => {
    const snapshot = snapshotReleaseInputs(root);
    const hostedNewsletter = mode !== 'production';
    const targetFile = hostedNewsletter ? commissioningTarget : informationalTarget;
    const input = JSON.parse(hostedNewsletter ? regularBytes(resolve(root), targetFile) : snapshot.files.get(targetFile).bytes);
    const publicNewsletter = mode === 'newsletter-production'
      || (mode === 'connected-newsletter' && input.infrastructure?.publicNewsletterEnabled === true);
    const source = parseProject(JSON.parse(snapshot.files.get('project.json').bytes));
    const target = parseProductionTarget(input, source);
    const run = 'run-' + randomUUID();
    const createConfig = publicNewsletter ? createPublicNewsletterConfig : hostedNewsletter ? createCommissioningConfig : createInformationalConfig;
    const config = createConfig(input, source, run);
    // Keep the output path used by the Git-connected Worker across both rollout modes.
    const outputPath = '.generated/' + (mode === 'connected-newsletter' ? 'newsletter-commissioning' : mode);
    const output = join(root, outputPath);
    mkdirSync(output, {recursive: true});
    const stat = lstatSync(output);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Unsafe production output directory.');
    const destination = join(output, 'wrangler.json');
    if (lstatSync(destination, {throwIfNoEntry: false})) unlinkSync(destination);
    const workspace = join(output, run);
    for (const [path, file] of snapshot.files) {
      const destination = join(workspace, path);
      mkdirSync(dirname(destination), {recursive: true});
      writeFileSync(destination, path === 'project.json' ? JSON.stringify(target.project, null, 2) + '\n' : file.bytes, {flag: 'wx'});
    }
    const env = sanitizedBuildEnv(sourceEnv, workspace);
    for (const folder of [env.HOME, env.APPDATA, env.LOCALAPPDATA, env.XDG_CONFIG_HOME, env.TEMP]) {
      mkdirSync(folder, {recursive: true});
    }
    writeFileSync(env.npm_config_userconfig, '');
    writeFileSync(env.npm_config_globalconfig, '');
    const command = (args, options = {}) => runOwnedCommand(process.execPath, args, {
      cwd: workspace, env, timeoutMs: 600000,
      onOutput: (text, channel) => process[channel].write(text),
      ...options,
    });
    const version = await command([pnpm, '--version']);
    if (version.stdout.trim() !== '10.13.1') throw Error('The production build requires pnpm 10.13.1.');
    await command([pnpm, 'install', '--frozen-lockfile']);
    await command([pnpm, 'build']);
    const cms = join(workspace, 'apps/site/public/cms');
    const tinaCli = join(workspace, 'node_modules/@tinacms/cli/bin/tinacms');
    const tinaEnv = {...env,TINA_CLIENT_ID,TINA_TOKEN,TINA_BRANCH:'main',
      TINA_PUBLIC_SEARCH_ENABLED:searchToken ? 'true' : 'false'};
    const tinaSecrets = [TINA_TOKEN,...(searchToken ? [searchToken] : [])];
    const redactTina = value => tinaSecrets.reduce((output, secret) => output.replaceAll(secret,'[redacted]'),value);
    const runTina = async (args, childEnv) => {
      let output = '';
      try {
        await command([tinaCli,...args],{env:childEnv,onOutput:text => {output = (output + text).slice(-65536);}});
      } catch (error) {
        throw Error(redactTina(error instanceof Error ? error.message : String(error)));
      } finally {
        process.stdout.write(redactTina(output));
      }
    };
    await runTina(['build','--noTelemetry','--skip-indexing','--skip-search-index'],tinaEnv);
    const entry = readFileSync(join(cms, 'index.html'), 'utf8');
    const bundle = entry.match(/src="\/cms\/(assets\/[^"]+\.js)"/)?.[1];
    if (!bundle || !regularBytes(cms, bundle).includes(Buffer.from(TINA_CLIENT_ID))) {
      throw Error('The Tina output does not contain the hosted editor for this project.');
    }
    const assets = join(workspace, 'apps/site/dist');
    renameSync(cms, join(assets, 'cms'));
    const publicContact = publicNewsletter && target.project.infrastructure.publicFormsEnabled;
    let foundContact = false;
    let foundNewsletter = false;
    for (const file of Object.keys(regularTree(assets))) {
      const bytes = regularBytes(assets, file);
      if (tinaSecrets.some(secret => bytes.includes(Buffer.from(secret)))) throw Error('A Tina credential was found in deployable assets.');
      if (!file.startsWith('cms/') && file.endsWith('.html')) {
        const html = bytes.toString();
        const contact = /<form\b[^>]*\bid="contact-form"/.test(html);
        const newsletter = /<form\b[^>]*\bdata-newsletter-form/.test(html);
        if ((contact && !publicContact) || (newsletter && !publicNewsletter)) {
          throw Error('Unexpected public form in ' + file);
        }
        if (contact && !/<form\b(?=[^>]*\bid="contact-form")(?=[^>]*\bdata-protection-mode="turnstile")/.test(html)) {
          throw Error('Contact form is missing Turnstile protection in ' + file);
        }
        foundContact ||= contact;
        foundNewsletter ||= newsletter;
      }
    }
    if (publicNewsletter && !foundNewsletter) throw Error('The production site does not contain a public newsletter signup form.');
    if (publicContact && !foundContact) throw Error('The production site does not contain a public contact form.');
    const draft = join(output, 'wrangler.' + run + '.json');
    try {
      writeFileSync(draft, JSON.stringify(config, null, 2) + '\n', {flag: 'wx'});
      await command([join(workspace, 'node_modules/wrangler/bin/wrangler.js'), 'deploy',
        '--dry-run', '--config', draft, '--outdir', join(workspace, '.generated/worker-check')]);
      snapshot.assertUnchanged();
      if (hostedNewsletter && JSON.stringify(JSON.parse(regularBytes(resolve(root), targetFile))) !== JSON.stringify(input)) {
        throw Error('The production target changed during the build.');
      }
      if (searchToken) {
        // Only the indexing process receives the write token. The editor uses authenticated TinaCloud search.
        await runTina(['search-index'],{...tinaEnv,TINA_SEARCH_TOKEN:searchToken});
      }
      renameSync(draft, destination);
    } finally {
      if (lstatSync(draft, {throwIfNoEntry: false})) unlinkSync(draft);
    }
    const releaseMode = publicNewsletter ? 'Public newsletter' : hostedNewsletter ? 'Restricted newsletter' : 'Informational';
    console.log(`${releaseMode} package verified at ${outputPath}/wrangler.json`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const flags = process.argv.slice(2);
    if (flags.length > 1 || (flags.length && !['--newsletter-commissioning', '--newsletter-production', '--connected-newsletter'].includes(flags[0]))) {
      throw Error('Unsupported production build option.');
    }
    await buildProduction(fileURLToPath(new URL('../../', import.meta.url)), process.env, flags[0]?.slice(2) ?? 'production');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
