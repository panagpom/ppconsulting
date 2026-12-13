import type {ProjectConfig} from '../../packages/config/project.mjs';

export function createInformationalConfig(
  input: unknown,
  project: ProjectConfig,
  runDirectory: string,
): {
  name: string;
  main: string;
  routes: Array<{pattern: string; custom_domain: boolean}>;
  assets: {directory: string; run_worker_first: string[]};
  observability: {logs: {enabled: boolean; invocation_logs: boolean; persist: boolean}};
};

export function createCommissioningConfig(
  input: unknown,
  project: ProjectConfig,
  runDirectory: string,
): ReturnType<typeof createInformationalConfig> & {
  vars: {ALLOWED_RECIPIENTS:string; MARKETING_ENABLED:string; SENDING_ENABLED:string};
  d1_databases: Array<{database_id:string; migrations_dir:string}>;
  queues: {consumers:Array<{dead_letter_queue:string}>};
};

export const createPublicNewsletterConfig: typeof createCommissioningConfig;
