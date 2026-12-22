import { site } from '../config';
export const GET = () => new Response(`User-agent: *\nAllow: /\nSitemap: ${site.url}sitemap-index.xml\n`);
