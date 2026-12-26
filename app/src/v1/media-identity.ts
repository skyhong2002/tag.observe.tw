import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import manifest from '../../data/favicon-local.json' with { type: 'json' };
import registry from '../../data/media-names.json' with { type: 'json' };
import { excludedMedia } from '../crawl/registry.ts';

// Only known abbreviations. The alias list also contains obsolete names.
const shortNames: Record<string, string> = {
  udn: 'UDN',
  tvbs: 'TVBS',
  ettoday: 'ETtoday',
  bbc: 'BBC 中文',
  setn: '三立',
  chinatimes: '中時',
  rti: '央廣',
  ftv: '民視',
  ebc: '東森',
  nextapple: '壹蘋',
};

function outlet(media: string) {
  if (!Object.hasOwn(registry.media, media) || excludedMedia.has(media)) return null;
  const { name } = registry.media[media as keyof typeof registry.media];
  if (!name) return null;
  const entry = Object.hasOwn(manifest, media) ? manifest[media as keyof typeof manifest] : null;
  return { name, entry };
}

export function registerMediaIdentity(app: FastifyInstance) {
  app.get<{ Params: { media: string } }>('/api/v1/media/:media/identity', async (request, reply) => {
    const { media } = request.params;
    const item = outlet(media);
    if (!item) return reply.code(404).send({ error: 'unknown media' });
    const { name, entry } = item;
    reply.header('cache-control', 'public, max-age=3600');
    return {
      media,
      name,
      shortName: shortNames[media] ?? name,
      wordmark: null,
      icon: entry
        ? {
            url: `/api/v1/media/${media}/icon?v=${entry.revision}`,
            revision: entry.revision,
            format: 'image/png',
            width: 192,
            height: 192,
            dark: 'dark' in entry ? entry.dark : 'original',
            source: entry.source,
            fetchedAt: entry.fetchedAt,
          }
        : null,
      rights: '品牌權利歸各權利人。本站用於辨識，未授予跨站呈現或下載圖卡的使用權。',
    };
  });

  app.get<{ Params: { media: string }; Querystring: { v?: string } }>('/api/v1/media/:media/icon', async (request, reply) => {
    const { media } = request.params;
    const entry = outlet(media)?.entry;
    const { v } = request.query;
    if (!entry || (v !== undefined && v !== entry.revision)) return reply.code(404).send({ error: 'icon not found' });
    // Only read a catalogued asset from the same release as its manifest.
    const bytes = await readFile(new URL(`../../../web/public/favicons/${media}.png`, import.meta.url)).catch(() => null);
    if (!bytes || createHash('sha256').update(bytes).digest('hex').slice(0, 12) !== entry.revision)
      return reply.code(503).send({ error: 'icon unavailable' });
    return reply
      .type('image/png')
      .header('cache-control', v ? 'public, max-age=31536000, immutable' : 'public, max-age=3600')
      .send(bytes);
  });
}
