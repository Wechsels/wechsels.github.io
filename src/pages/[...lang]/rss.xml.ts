import rss from '@astrojs/rss';
import { site, local, localizedPaths, type Lang } from '../../config';
import { entriesFor, href } from '../../lib/entries';

export const getStaticPaths = localizedPaths;
export async function GET({ props: { lang } }: { props: { lang: Lang } }) {
  return rss({
    title: site.name + (lang === 'zh' ? ' · 博客与花园' : ' · Blog and garden'),
    description: site.description[lang],
    site: new URL(local(lang), site.url),
    customData: `<language>${lang === 'zh' ? 'zh-CN' : 'en'}</language>`,
    items: (await entriesFor(lang)).map(e => ({
      title: e.data.title, link: new URL(href(e), site.url).href,
      description: e.data.description, pubDate: e.data.date, categories: [e.data.category,...e.data.tags],
    })),
  });
}
