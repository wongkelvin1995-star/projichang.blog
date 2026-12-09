import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    seoTitle: z.string(),
    description: z.string(),
    summary: z.string(),
    group: z.number().int().min(1).max(5),
    order: z.number().int(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date(),
    keywords: z.array(z.string()).default([]),
  }),
});

const reviews = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/reviews' }),
  schema: z.object({
    brand: z.string(),
    positioning: z.string(),
    summary: z.string(),
    fitFor: z.array(z.string()),
    notFor: z.array(z.string()),
    pros: z.array(z.string()),
    cons: z.array(z.string()),
  }),
});

const region = z.object({
  name: z.string(),
  nodes: z.number(),
  responded: z.number(),
  timeout: z.number(),
  avg: z.number().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
});

const speedtests = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/speedtests' }),
  schema: z.object({
    brand: z.string(),
    title: z.string(),
    description: z.string(),
    image: z.string(),
    imageAlt: z.string(),
    caption: z.string(),
    testDate: z.string(),
    timeWindow: z.string(),
    period: z.string(),
    location: z.string(),
    isp: z.string(),
    device: z.string(),
    software: z.string(),
    source: z.string(),
    nodesTotal: z.number(),
    nodesResponded: z.number(),
    nodesTimeout: z.number(),
    avgMs: z.number(),
    minMs: z.number(),
    maxMs: z.number(),
    download: z.string(),
    upload: z.string(),
    jitter: z.string(),
    loss: z.string(),
    regions: z.array(region),
    auxiliary: z.array(z.object({ name: z.string(), ms: z.number() })).default([]),
    timeouts: z.array(z.string()).default([]),
    notable: z.array(z.string()).default([]),
    limits: z.array(z.string()).default([]),
  }),
});

export const collections = { articles, reviews, speedtests };
