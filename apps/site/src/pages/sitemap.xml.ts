import type { APIRoute } from 'astro';
import { escapeHtml } from '../../../../packages/contracts';
import { contents, project, routes } from '../lib/content';

export const GET: APIRoute = () => {
  const excludedPaths = new Set(contents.flatMap(content =>
    content.pages.filter(page => page.meta.noindex).map(page => page.path),
  ));
  const entries = routes.filter(route => !excludedPaths.has(route.path)).map(route => {
    const url = new URL(route.path, project.siteUrl).href;
    return `  <url><loc>${escapeHtml(url)}</loc></url>`;
  });
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');

  return new Response(sitemap, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
