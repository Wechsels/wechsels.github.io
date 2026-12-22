import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const entries = defineCollection({
  loader: glob({ base: './src/content/entries', pattern: '{zh,en}/*.md' }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    date: z.coerce.date(),
    kind: z.enum(['blog', 'garden']),
    category: z.string(),
    tags: z.array(z.string()).default([]),
    cover: z.string().regex(/^[a-z0-9-]+$/),
    links: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { entries };
