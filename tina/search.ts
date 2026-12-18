import type {TinaCMS} from 'tinacms';
import type {ProjectConfig} from '../packages/config/project.mjs';

export function searchConfig(project: ProjectConfig) {
  if (project.environment !== 'local' && process.env.TINA_PUBLIC_SEARCH_ENABLED !== 'true') return;
  return {
    tina:{
      indexerToken:process.env.TINA_SEARCH_TOKEN || '',
      stopwordLanguages:project.locale === 'el' ? ['ell'] : ['eng'],
      fuzzyEnabled:true,
    },
  };
}

export function configureLocalSearch(cms: TinaCMS) {
  const {tina,search} = cms.api;
  if (!tina?.isLocalMode || !search || typeof search.getSearchBaseUrl !== 'function') return;
  const endpoint = new URL(tina.contentApiUrl);
  if (endpoint.protocol !== 'http:' || !['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)) return;
  // Tina v3 defaults to port 4001. The local search index lives beside the configured GraphQL API.
  search.getSearchBaseUrl = (fuzzy: boolean) => new URL(fuzzy ? '/v2/searchIndex' : '/searchIndex', endpoint).href;
}
