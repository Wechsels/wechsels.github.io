import { getCollection, type CollectionEntry } from 'astro:content';
import { local, type Lang } from '../config';
export type { Lang };
export type Entry = CollectionEntry<'entries'>;
export type Kind = Entry['data']['kind'];
export const slug = (e: Entry) => e.id.split('/')[1];
export const href = (e: Entry) => local(e.id.split('/')[0] as Lang, `${e.data.kind}/${slug(e)}/`);

export async function entriesFor(lang: Lang) {
  const result = (await getCollection('entries', e => e.id.startsWith(lang + '/') && !e.data.draft))
    .sort((a,b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id));
  // Let authors preview a note while its linked neighbours are still drafts.
  if (import.meta.env.DEV) return result;
  const ids = new Set(result.map(slug));
  for (const entry of result) {
    for (const target of entry.data.links) {
      if (!ids.has(target) || slug(entry) === target) throw new Error(`Invalid note link: ${entry.id} → ${target}`);
    }
  }
  return result;
}

export function readingTime(entry: Entry) {
  const text = entry.body ?? '';
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = text.match(/[\p{Script=Latin}\d]+/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(han / 320 + words / 210));
}

export function formatDate(date: Date, lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
  }).format(date);
}
