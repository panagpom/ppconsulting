import type { APIRoute } from 'astro';
import { project } from '../lib/content';

export const GET: APIRoute = () => {
  const sitemap = new URL('/sitemap.xml', project.siteUrl).href;
  return new Response(`User-agent: *\nDisallow:\n\nSitemap: ${sitemap}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
