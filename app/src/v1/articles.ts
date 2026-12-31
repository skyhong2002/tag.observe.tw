import { and, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import catalog from '../../data/favicon-catalog.json' with { type: 'json' };
import type { Db } from '../db/client.ts';
import { articles, articleTags } from '../db/schema.ts';
import { rankingCategories } from '../jobs/ranking-job.ts';
import { type Camp, campOf } from './coverage.ts';

// Public article search: every crawled article in a time window, filtered by
// keyword (title, summary or exact tag), media, ranking category, camp and/or
// tag, newest first, with a keyset cursor for paging. We do not store article
// bodies, so this is as close to full-text search as the data allows.

const mediaInfo = catalog as unknown as Record<string, { icon: string | null; title: string | null }>;
const HOUR = 3600e3;
export const MAX_SPAN_DAYS = 31;
export const MAX_LIMIT = 200;

export interface ArticleQuery {
  q: string | null;
  credit: string | null;
  source: string | null;
  section: string | null;
  media: string[] | null;
  category: string | null;
  tag: string | null;
  camp: Camp | null;
  facets: boolean;
  trend: boolean;
  /** Skip articles whose publish time is still only when we first saw them. */
  settled: boolean;
  since: Date;
  until: Date;
  limit: number;
  cursor: { at: Date; id: number } | null;
}
type Raw = Partial<
  Record<
    | 'q'
    | 'credit'
    | 'source'
    | 'section'
    | 'media'
    | 'category'
    | 'camp'
    | 'tag'
    | 'since'
    | 'until'
    | 'hours'
    | 'limit'
    | 'cursor'
    | 'trend'
    | 'facets'
    | 'settled',
    string
  >
>;

export const encodeCursor = (at: Date, id: number) => `${at.getTime()}_${id}`;
function decodeCursor(s: string) {
  const m = /^(\d{1,15})_(\d{1,19})$/.exec(s);
  return m ? { at: new Date(Number(m[1])), id: Number(m[2]) } : null;
}
function parseTime(s: string | undefined) {
  if (!s) return undefined;
  // A bare day is a Taipei calendar day, like the rest of the site.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00+08:00` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseArticleQuery(raw: Raw, now = new Date()): ArticleQuery | { error: string } {
  const q = raw.q?.trim().slice(0, 60) || null;
  const credit = raw.credit?.trim().slice(0, 120) || null;
  const source = raw.source?.trim() || null;
  const section = raw.section?.trim().slice(0, 64) || null;
  if (source && !/^[a-z0-9_-]{1,64}$/i.test(source)) return { error: 'bad citation source' };
  let media: string[] | null = null;
  if (raw.media) {
    media = [
      ...new Set(
        raw.media
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
      ),
    ];
    const unknown = media.filter((m) => !mediaInfo[m]);
    if (unknown.length) return { error: `unknown media: ${unknown.slice(0, 5).join(',')}` };
    if (media.length > 50) return { error: 'at most 50 media' };
  }
  const category = raw.category || null;
  if (category && !rankingCategories()[category]) return { error: 'unknown category' };
  const tag = raw.tag?.trim().slice(0, 60) || null;
  const camp = raw.camp || null;
  if (camp && camp !== 'blue' && camp !== 'green' && camp !== 'other') return { error: 'unknown camp' };
  const facets = raw.facets === '1' || raw.facets === 'true';
  const trend = raw.trend === '1';
  const settled = raw.settled === '1' || raw.settled === 'true';
  const untilArg = parseTime(raw.until);
  if (untilArg === null) return { error: 'bad until' };
  const until = untilArg ?? now;
  const hours = raw.hours === undefined ? 24 : Number(raw.hours);
  if (!Number.isFinite(hours) || hours <= 0) return { error: 'bad hours' };
  const sinceArg = parseTime(raw.since);
  if (sinceArg === null) return { error: 'bad since' };
  const since = sinceArg ?? new Date(until.getTime() - Math.min(hours, MAX_SPAN_DAYS * 24) * HOUR);
  if (since >= until) return { error: 'since must be before until' };
  if (until.getTime() - since.getTime() > MAX_SPAN_DAYS * 24 * HOUR) return { error: `window longer than ${MAX_SPAN_DAYS} days` };
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(raw.limit)) || 50));
  const cursor = raw.cursor ? decodeCursor(raw.cursor) : null;
  if (raw.cursor && !cursor) return { error: 'bad cursor' };
  return {
    q,
    credit,
    source,
    section,
    media,
    category,
    tag,
    camp: camp as Camp | null,
    facets,
    trend,
    settled,
    since,
    until,
    limit,
    cursor,
  };
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function searchArticles(db: Db, query: ArticleQuery) {
  let media = query.media;
  if (query.category) {
    const inCategory = new Set(rankingCategories()[query.category].media);
    media = (media ?? [...inCategory]).filter((m) => inCategory.has(m));
  }
  // 'other' is everything outside the blue/green lists, so it filters by
  // exclusion rather than by a media list.
  const campMedia = (c: Camp) => [...new Set(rankingCategories().all.media)].filter((m) => campOf(m) === c);
  if (query.camp && query.camp !== 'other') {
    const inCamp = new Set(campMedia(query.camp));
    media = (media ?? [...inCamp]).filter((m) => inCamp.has(m));
  }
  const notInCamps = query.camp === 'other' ? [...campMedia('blue'), ...campMedia('green')] : null;
  const empty = media !== null && media.length === 0;
  const conds = [
    // Bound the tag_published index before joining historical articles.
    query.tag ? gte(articleTags.publishedAt, query.since) : undefined,
    query.tag ? lt(articleTags.publishedAt, query.until) : undefined,
    gte(articles.publishedAt, query.since),
    lt(articles.publishedAt, query.until),
    sql`${articles.title} <> ''`,
    query.credit
      ? or(
          sql`${articles.authors} LIKE ${`%${likeEscape(query.credit)}%`}`,
          sql`${articles.creator} LIKE ${`%${likeEscape(query.credit)}%`}`,
        )
      : undefined,
    query.source
      ? sql`JSON_SEARCH(${articles.attributions}, 'one', ${likeEscape(query.source)}, NULL, '$[*].media') IS NOT NULL`
      : undefined,
    query.section ? eq(articles.category, query.section) : undefined,
    // The negation of datePending below.
    query.settled ? sql`(${articles.fetchedAt} IS NOT NULL OR ${articles.publishedAt} <> ${articles.crawledAt})` : undefined,
    media ? inArray(articles.media, media) : undefined,
    notInCamps?.length
      ? sql`${articles.media} NOT IN (${sql.join(
          notInCamps.map((m) => sql`${m}`),
          sql`, `,
        )})`
      : undefined,
    query.q
      ? or(
          sql`${articles.title} LIKE ${`%${likeEscape(query.q)}%`}`,
          sql`${articles.description} LIKE ${`%${likeEscape(query.q)}%`}`,
          sql`${articles.summary} LIKE ${`%${likeEscape(query.q)}%`}`,
          sql`JSON_CONTAINS(${articles.tags}, JSON_QUOTE(${query.q}))`,
        )
      : undefined,
  ];
  const pageConds = [
    ...conds,
    query.cursor
      ? or(lt(articles.publishedAt, query.cursor.at), and(eq(articles.publishedAt, query.cursor.at), lt(articles.id, query.cursor.id)))
      : undefined,
  ];
  const cols = {
    id: articles.id,
    media: articles.media,
    title: articles.title,
    description: articles.description,
    summary: articles.summary,
    summarySource: articles.summarySource,
    url: articles.url,
    image: articles.image,
    publishedAt: articles.publishedAt,
    crawledAt: articles.crawledAt,
    fetchedAt: articles.fetchedAt,
    section: articles.category,
    tags: articles.tags,
  };
  const rows = empty
    ? []
    : query.tag
      ? await db
          .select(cols)
          .from(articleTags)
          .innerJoin(articles, eq(articles.id, articleTags.articleId))
          .where(and(eq(articleTags.tag, query.tag), ...pageConds))
          .orderBy(desc(articles.publishedAt), desc(articles.id))
          .limit(query.limit + 1)
      : await db
          .select(cols)
          .from(articles)
          .where(and(...pageConds))
          .orderBy(desc(articles.publishedAt), desc(articles.id))
          .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  // Totals for the whole match (not just this page), per outlet and camp.
  type Outlet = { media: string; camp: Camp; counts: number[] };
  type Trend = { since: string; until: string; unit: 'hour' | 'day'; outlets: Outlet[] };
  let facets: { total: number; camps: Record<Camp, number>; media: Array<{ media: string; count: number }>; trend?: Trend } | undefined;
  if (query.facets) {
    // Split the existing full-match aggregation in the same pass. published_at
    // is UTC DATETIME; align days to Taipei midnight without session time zones.
    const hourly = query.until.getTime() - query.since.getTime() <= 72 * HOUR;
    const step = hourly ? HOUR : 24 * HOUR;
    const start = Math.floor((query.since.getTime() + 8 * HOUR) / step) * step - 8 * HOUR;
    const length = Math.ceil((query.until.getTime() - start) / step);
    const anchor = new Date(start).toISOString().slice(0, 19).replace('T', ' ');
    const slot = query.trend ? sql<number>`TIMESTAMPDIFF(HOUR, ${anchor}, ${articles.publishedAt}) DIV ${step / HOUR}` : sql<number>`0`;
    const fields = { media: articles.media, count: sql<number>`COUNT(*)`, slot };
    const group = query.trend ? [articles.media, slot] : [articles.media];
    const counts = empty
      ? []
      : query.tag
        ? await db
            .select(fields)
            .from(articleTags)
            .innerJoin(articles, eq(articles.id, articleTags.articleId))
            .where(and(eq(articleTags.tag, query.tag), ...conds))
            .groupBy(...group)
        : await db
            .select(fields)
            .from(articles)
            .where(and(...conds))
            .groupBy(...group);
    const camps: Record<Camp, number> = { blue: 0, green: 0, other: 0 };
    const outlets = new Map<string, Outlet>();
    const totals = new Map<string, number>();
    let total = 0;
    for (const c of counts) {
      const n = Number(c.count);
      const camp = campOf(c.media);
      camps[camp] += n;
      total += n;
      totals.set(c.media, (totals.get(c.media) ?? 0) + n);
      if (query.trend) {
        const outlet = outlets.get(c.media) ?? { media: c.media, camp, counts: Array(length).fill(0) };
        outlet.counts[c.slot] = n;
        outlets.set(c.media, outlet);
      }
    }
    facets = {
      total,
      camps,
      media: Array.from(totals, ([media, count]) => ({ media, count })).sort((a, b) => b.count - a.count || a.media.localeCompare(b.media)),
    };
    if (query.trend) {
      facets.trend = {
        since: query.since.toISOString(),
        until: query.until.toISOString(),
        unit: hourly ? 'hour' : 'day',
        outlets: [...outlets.values()],
      };
    }
  }
  const last = page.at(-1);
  return {
    query: {
      q: query.q,
      credit: query.credit,
      source: query.source,
      section: query.section,
      media: query.media,
      category: query.category,
      tag: query.tag,
      camp: query.camp,
      since: query.since.toISOString(),
      until: query.until.toISOString(),
      limit: query.limit,
    },
    count: page.length,
    ...(facets ? { facets } : {}),
    nextCursor: rows.length > query.limit && last ? encodeCursor(last.publishedAt, last.id) : null,
    articles: page.map((r) => ({
      id: r.id,
      media: r.media,
      mediaTitle: mediaInfo[r.media]?.title ?? r.media,
      camp: campOf(r.media),
      title: r.title,
      description: r.description?.trim() || null,
      summary: r.summary?.trim() || null,
      summarySource: r.summary ? r.summarySource : null,
      url: r.url,
      image: r.image,
      publishedAt: r.publishedAt,
      // Plain sitemaps carry no publish time: until the article page is
      // fetched, publishedAt is only when we first saw the URL.
      datePending: r.fetchedAt === null && r.publishedAt.getTime() === r.crawledAt.getTime(),
      section: r.section,
      tags: r.tags,
    })),
  };
}

export function registerArticleSearch(app: FastifyInstance, db: Db) {
  app.get<{ Querystring: Raw }>('/api/v1/articles', async (request, reply) => {
    const query = parseArticleQuery(request.query);
    if ('error' in query) return reply.code(400).send({ error: query.error });
    const result = await searchArticles(db, query);
    reply.header('cache-control', 'public, max-age=60');
    return result;
  });
}
