import { site, projects, local, localizedPaths, type Lang } from '../../config';
import { entriesFor, href } from '../../lib/entries';

export const getStaticPaths = localizedPaths;
export async function GET({ props: { lang } }: { props: { lang: Lang } }) {
  const entries = await entriesFor(lang);
  const pages = entries.map(e => ({
    title: e.data.title, url: href(e), kind: e.data.category, description: e.data.description,
    tags: e.data.tags.join(' '),
    body: (e.body ?? '').replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/[#*`~>$]|\[\^\d+\]/g,'').replace(/\s+/g, ' '),
  }));
  const work = projects.map(p => ({
    title: p.name ?? p.repo, url: local(lang, 'projects/#' + p.repo),
    kind: lang === 'zh' ? '项目' : 'Project', tags: p.stack.join(' '), description: p[lang],
    body: [site.github,p.repo].join('/'),
  }));
  return Response.json([...pages, ...work]);
}
