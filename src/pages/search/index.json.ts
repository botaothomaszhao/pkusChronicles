import type { APIRoute } from 'astro';
import { buildSearchDocs } from '../../lib/search-index';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildSearchDocs()), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
