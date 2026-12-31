// End-to-end against a real MariaDB (TEST_DB_URL; CI uses a service container).
// Covers: index dedupe by url_key, article stage with title fallback, ranking,
// retention. Never point TEST_DB_URL at the production database: tables are truncated.
import { desc, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type RestoreCandidate, restoreOriginArticles } from '../../tools/nearline/restore-origin-articles.ts';
import { buildApp } from '../src/app.js';
import type { FetchResult } from '../src/crawl/fetch.ts';
import { runArticles, runIndex } from '../src/crawl/pipeline.ts';
import type { SourceSpec } from '../src/crawl/sources.ts';
import { loadTitleVocab } from '../src/crawl/title-tags.ts';
import { measureTrafficCoverage } from '../src/crawl/traffic-coverage.ts';
import { createDb, type Db } from '../src/db/client.ts';
import {
  articleArchives,
  articleContentAccess,
  articleOrigins,
  articles,
  articleTags,
  crawlRuns,
  eventThreads,
  jobRuns,
  rankingEntries,
  rankingSnapshots,
  siteMetrics,
  topics,
} from '../src/db/schema.ts';
import { runAnalyticsJob, runRealtimeJob } from '../src/jobs/analytics-job.ts';
import { lastIndexRuns, orderDueSources } from '../src/jobs/crawl-job.ts';
import { mergeThreads } from '../src/jobs/events-job.ts';
import { dateFeatureArticles } from '../src/jobs/feature-article.ts';
import { runRankingJob } from '../src/jobs/ranking-job.ts';
import { runRetentionJob } from '../src/jobs/retention-job.ts';
import { runSimilarityJob } from '../src/jobs/similarity-job.ts';
import { archiveColdContent, touchArticleContent } from '../src/nearline/content.ts';
import { loadEvidence } from '../src/similarity/store.ts';
import { parseArticleQuery, searchArticles } from '../src/v1/articles.ts';
import { loadThreadCoverage } from '../src/v1/coverage.ts';
import { feedCoverage } from '../src/v1/event-feed.ts';
import { cachedIndexView, loadSimilarity, similarityParams } from '../src/v1/similarity.ts';

const url = process.env.TEST_DB_URL;
const TABLES = [
  'article_archives',
  'article_content_access',
  'article_origins',
  'article_tags',
  'articles',
  'ranking_entries',
  'ranking_snapshots',
  'job_runs',
  'crawl_runs',
  'events',
  'event_snapshots',
  'event_threads',
  'topics',
  'tag_stats',
  'source_probes',
  'rejected_urls',
  'article_sketches',
  'similarity_pairs',
  'article_citations',
  'site_metrics',
];
const res = (u: string, body: string, status = 200): FetchResult => ({ url: u, status, body, contentType: 'text/html', ms: 1 });
const now = new Date();
const iso = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600e3).toUTCString();

describe.skipIf(!url)('integration (MariaDB)', () => {
  let db: Db;
  let close: () => Promise<void>;
  let pool: ReturnType<typeof createDb>['pool'];
  beforeAll(async () => {
    if (/\/tag_observe$/.test(url ?? '')) throw Error('TEST_DB_URL points at the production database');
    ({ db, close, pool } = createDb(url));
    await migrate(db, { migrationsFolder: 'app/src/db/migrations' });
    for (const t of TABLES) await db.execute(sql.raw(`TRUNCATE TABLE \`${t}\``));
  });
  afterAll(async () => {
    await close?.();
  });

  const spec: SourceSpec = {
    media: 'setn',
    group: 'news',
    list: { urls: [{ cat: 'news', url: 'https://www.setn.com/rss.xml' }] },
    article: { enabled: false, batch: 20, delayMs: 0 },
  };
  const feed = (scheme: string) => `<rss><channel>
    <item><title>川普與習近平會面</title><link>${scheme}://www.setn.com/News.aspx?NewsID=1&amp;utm_source=rss</link><pubDate>${iso(1)}</pubDate><category>川普</category><category>習近平</category></item>
    <item><title>川普談關稅</title><link>${scheme}://www.setn.com/News.aspx?NewsID=2</link><pubDate>${iso(2)}</pubDate><category>川普</category><category>關稅</category></item>
    <item><title>川普再談關稅與習近平</title><link>${scheme}://www.setn.com/News.aspx?NewsID=3</link><pubDate>${iso(3)}</pubDate><category>川普</category></item>
    <item><title>沒有標籤的川普關稅新聞</title><link>${scheme}://www.setn.com/News.aspx?NewsID=4</link><pubDate>${iso(1)}</pubDate></item>
  </channel></rss>`;

  it('keeps whole-query trend counts across Taipei midnight and pagination', async ({ onTestFinished }) => {
    const times = ['15:59', '16:00', '16:05'].map((t) => new Date(`2026-01-01T${t}:00Z`));
    const ids = await db
      .insert(articles)
      .values(
        times.map((publishedAt, i) => ({
          media: 'udn',
          title: '測試趨勢',
          tags: ['測試趨勢'],
          publishedAt,
          crawledAt: publishedAt,
          url: `https://example.org/trend/${i}`,
        })),
      )
      .$returningId();
    onTestFinished(async () => {
      await db.delete(articleTags).where(sql`${articleTags.tag} = '測試趨勢'`);
      await db.delete(articles).where(sql`${articles.title} = '測試趨勢'`);
    });
    await db.insert(articleTags).values(ids.map(({ id }, i) => ({ articleId: id, tag: '測試趨勢', publishedAt: times[i] })));
    const run = async (args: Record<string, string>) => {
      const query = parseArticleQuery({ since: '2026-01-01', until: '2026-01-05', limit: '1', facets: '1', ...args });
      if ('error' in query) throw Error(query.error);
      return searchArticles(db, query);
    };
    const first = await run({ tag: '測試趨勢' });
    expect(first.facets?.trend).toBeUndefined();
    const next = await run({ tag: '測試趨勢', trend: '1', cursor: first.nextCursor! });
    expect(next.articles[0].id).toEqual(ids[1].id);
    expect(next.facets).toMatchObject({
      ...first.facets,
      total: 3,
      trend: { unit: 'day', outlets: [{ media: 'udn', counts: [1, 2, 0, 0] }] },
    });
    const hours = await run({ q: '測試趨勢', trend: '1', since: '2026-01-01T15:30:00Z', until: '2026-01-01T17:00:00Z' });
    expect(hours.facets?.trend).toMatchObject({ unit: 'hour', outlets: [{ media: 'udn', counts: [1, 2] }] });
  });

  it.each([
    ['00:00', '02-01T00:00', true],
    ['07:00', '02-01T23:00', true],
    ['08:00', '02-01T23:00', true],
    ['23:00', '02-02T00:00', false],
  ] as const)('links threads through the next Taipei day: Jan 31 %s to %s', async (end, start, expected) => {
    const category = `test-${end}`;
    const tags = ['甲市', '停電'];
    const times = [new Date(`2026-01-31T${end}:00+08:00`), new Date(`2026-${start}:00+08:00`)];
    const [a, b] = await db
      .insert(eventThreads)
      .values(
        times.map((time) => ({
          category,
          firstTime: time,
          lastTime: time,
          hours: 1,
          allTags: tags,
          majorTags: tags,
          history: {},
          combinedFrom: [],
          combinedTo: [],
        })),
      )
      .$returningId();
    await mergeThreads(db, category, new Date('2026-02-02T09:00:00+08:00'));
    const [earlier, later] = await db
      .select()
      .from(eventThreads)
      .where(sql`${eventThreads.category} = ${category}`)
      .orderBy(eventThreads.id);
    expect(earlier.combinedTo).toEqual(expected ? [b.id] : []);
    expect(later.combinedFrom).toEqual(expected ? [a.id] : []);
  });

  it('measures a three-thread chain on the first run without adding a direct link across two Taipei days', async ({ onTestFinished }) => {
    const category = 'test-chain';
    const tags = ['甲市', '停電'];
    const times = ['2026-12-30', '2026-12-31', '2027-01-01'].map((day) => new Date(`${day}T20:00:00+08:00`));
    const [a, b, c] = await db
      .insert(eventThreads)
      .values(
        times.map((time) => ({
          category,
          firstTime: time,
          lastTime: time,
          hours: 1,
          allTags: tags,
          majorTags: tags,
          history: {},
          combinedFrom: [],
          combinedTo: [],
        })),
      )
      .$returningId();
    // Later analytics fixtures use event IDs without a corresponding thread.
    onTestFinished(async () => {
      await db.delete(eventThreads).where(sql`${eventThreads.id} IN (${a.id}, ${b.id}, ${c.id})`);
    });
    for (let run = 0; run < 2; run++) {
      expect(await mergeThreads(db, category, new Date('2027-01-02T04:00:00+08:00'))).toBe(2);
      const rows = await db.select().from(eventThreads).where(sql`${eventThreads.category} = ${category}`).orderBy(eventThreads.id);
      expect(rows.map((r) => r.combinedFrom)).toEqual([[], [a.id], [b.id]]);
      expect(rows.map((r) => r.combinedTo)).toEqual([[b.id], [c.id], []]);
      for (const row of rows) expect(row).toMatchObject({ hoursTotal: 49, equalFirstTime: times[0], equalLastTime: times[2] });
    }
  });

  it('indexes a feed and dedupes scheme/tracking variants by url_key', async () => {
    const first = await runIndex(db, spec, { fetch: async (u: string) => res(u, feed('https')) });
    expect(first.inserted).toBe(4);
    const again = await runIndex(db, spec, { fetch: async (u: string) => res(u, feed('http')) });
    expect(again.inserted).toBe(0);
    const [{ n }] = await db.select({ n: sql<number>`COUNT(*)` }).from(articles);
    expect(Number(n)).toBe(4);
    const [{ t }] = await db.select({ t: sql<number>`COUNT(*)` }).from(articleTags);
    expect(Number(t)).toBe(5); // 川普+習近平, 川普+關稅, 川普
  });

  it('fetches untagged articles and tags them from the title when the page has no keywords', async () => {
    const vocab = await loadTitleVocab(db, { minArticles: 1, minShort: 1 });
    const body = Array.from({ length: 50 }, (_, i) => `第${i}項地方採訪報導指出公共建設應公開招標並邀請居民討論。`).join('');
    const page = `<html><head><meta property="og:image" content="https://attach.setn.com/x.jpg"><meta name="author" content="王記者"><meta name="summary" content="媒體提供的原文摘要"></head><body><article><p>根據路透社報導，當局公布新政策。</p><p>${body}</p></article></body></html>`;
    const r = await runArticles(db, spec, { fetch: async (u: string) => res(u, page), vocab, limit: 10 });
    expect(r.fetched).toBe(4); // body extraction includes already-tagged feed articles
    const [row] = await db
      .select({
        tags: articles.tags,
        status: articles.fetchStatus,
        image: articles.image,
        summary: articles.summary,
        summarySource: articles.summarySource,
        body: articles.body,
        authors: articles.authors,
        bodyStatus: articles.bodyStatus,
        attributions: articles.attributions,
      })
      .from(articles)
      .where(sql`${articles.title} = '沒有標籤的川普關稅新聞'`);
    expect(row.status).toBe('title');
    expect(row.tags).toEqual(expect.arrayContaining(['川普', '關稅']));
    expect(row.image).toBe('https://attach.setn.com/x.jpg');
    expect(row.summary).toBe('媒體提供的原文摘要');
    expect(row.summarySource).toBe('meta:summary');
    expect(row.body).toContain(body);
    expect(row.bodyStatus).toBe('ok');
    expect(row.authors).toEqual(['王記者']);
    expect(row.attributions).toEqual([expect.objectContaining({ media: 'reuters', countryCode: 'GB' })]);
    expect(
      (
        await runArticles(db, spec, {
          fetch: async () => {
            throw Error('already stored: must not refetch');
          },
        })
      ).fetched,
    ).toBe(0);
  });

  it('computes a ranking snapshot from own articles', async () => {
    await runRankingJob({ db }, ['all']);
    const [snap] = await db.select().from(rankingSnapshots);
    expect(snap.articleCount).toBe(4);
    const top = await db
      .select({ tag: rankingEntries.tag, count: rankingEntries.count })
      .from(rankingEntries)
      .orderBy(rankingEntries.rank)
      .limit(1);
    expect(top[0]).toEqual({ tag: '川普', count: 4 });
  });

  it('indexes plain sitemaps without titles, keeps only recent dated entries, and fills titles from the page', async () => {
    const edh: SourceSpec = {
      media: 'edh',
      group: 'hourly',
      list: { urls: [{ cat: 'news', url: 'https://edh.tw/sitemap.xml' }] },
      article: { enabled: false, batch: 20, delayMs: 0 },
    };
    const lastmod = (h: number) => new Date(now.getTime() - h * 3600e3).toISOString();
    const sitemap = `<urlset>
      <url><loc>https://edh.tw/</loc><lastmod>${lastmod(1)}</lastmod></url>
      <url><loc>https://edh.tw/articles/new1</loc><lastmod>${lastmod(2)}</lastmod></url>
      <url><loc>https://edh.tw/articles/old1</loc><lastmod>2021-01-01T00:00:00Z</lastmod></url>
      <url><loc>https://edh.tw/articles/undated</loc></url>
    </urlset>`;
    const r = await runIndex(db, edh, { fetch: async (u: string) => res(u, sitemap) });
    expect(r.inserted).toBe(1);
    const page =
      '<html><head><meta property="og:title" content="健康新聞標題"><meta name="keywords" content="健康,飲食"><meta property="article:published_time" content="2026-09-20T08:00:00+08:00"></head></html>';
    await runArticles(db, edh, { fetch: async (u: string) => res(u, page), limit: 10 });
    const [row] = await db
      .select({ title: articles.title, tags: articles.tags, publishedAt: articles.publishedAt })
      .from(articles)
      .where(sql`${articles.media} = 'edh'`);
    // lastmod is not a publish date: the page's article:published_time wins.
    expect(row).toEqual({ title: '健康新聞標題', tags: ['健康', '飲食'], publishedAt: new Date('2026-09-20T00:00:00Z') });
    const tagTimes = await db
      .selectDistinct({ publishedAt: articleTags.publishedAt })
      .from(articleTags)
      .innerJoin(articles, sql`${articles.id} = ${articleTags.articleId}`)
      .where(sql`${articles.media} = 'edh'`);
    expect(tagTimes).toEqual([{ publishedAt: new Date('2026-09-20T00:00:00Z') }]);
  });

  it('takes the headline of undated topic links and dates feature pages by their earliest story', async () => {
    const womany: SourceSpec = {
      media: 'womany',
      group: 'news',
      list: { urls: [{ cat: 'news', url: 'https://womany.net/read/feed.atom' }] },
      article: { enabled: false, batch: 20, delayMs: 0 },
    };
    const story = 'https://womany.net/read/article/21960';
    const feature = 'https://womany.net/collections/x';
    await runIndex(db, womany, {
      listed: {
        errors: [],
        items: [
          { url: story, title: '媽媽，妳是我的心臟 女人迷編輯 Shanni 11651 個互動', publishedAt: null },
          { url: feature, title: '特別企劃', publishedAt: null },
        ],
      },
    });
    const pages: Record<string, string> = {
      [story]:
        '<html><head><meta property="og:title" content="給媽媽的家書：妳是我的心臟"><meta property="article:published_time" content="2019-11-07T08:00:00+08:00"></head></html>',
      [feature]: '<html><head><meta property="og:title" content="特別企劃"></head></html>',
    };
    await runArticles(db, womany, { fetch: async (u: string) => res(u, pages[u]), limit: 10 });
    const storyFirstAt = new Date('2021-03-01T00:00:00Z');
    await db
      .insert(topics)
      .values({ media: 'womany', url: feature, title: '特別企劃', firstSeen: now, lastSeen: now, kind: 'feature', storyFirstAt });
    expect(await dateFeatureArticles(db)).toBeGreaterThan(0);
    const rows = await db
      .select({ url: articles.url, title: articles.title, publishedAt: articles.publishedAt })
      .from(articles)
      .where(sql`${articles.media} = 'womany'`)
      .orderBy(articles.url);
    expect(rows).toEqual([
      { url: feature, title: '特別企劃', publishedAt: storyFirstAt },
      { url: story, title: '給媽媽的家書：妳是我的心臟', publishedAt: new Date('2019-11-07T00:00:00Z') },
    ]);
    // Later tests count every article.
    await db.delete(articles).where(sql`${articles.media} = 'womany'`);
    await db.delete(topics);
  });

  it('stops on HTTP 429 and bounds HTTP/content retries to three attempts', async () => {
    const ch: SourceSpec = {
      media: 'commonhealth',
      group: 'hourly',
      list: { urls: [{ cat: 'news', url: 'https://www.commonhealth.com.tw/sitemap.xml' }] },
      article: { enabled: true, batch: 20, delayMs: 0 },
    };
    await db.insert(articles).values(
      [1, 2, 3].map((i) => ({
        media: 'commonhealth',
        publishedAt: now,
        crawledAt: now,
        url: `https://www.commonhealth.com.tw/article/${i}`,
        urlKey: `www.commonhealth.com.tw/article/${i}`,
        title: `康健${i}`,
        tags: [],
        source: 'own',
      })),
    );
    const status = async () =>
      (
        await db
          .select({ url: articles.url, s: articles.fetchStatus })
          .from(articles)
          .where(sql`${articles.media} = 'commonhealth'`)
          .orderBy(articles.url)
      ).map((r) => r.s);
    let calls = 0;
    const throttled = await runArticles(db, ch, {
      fetch: async (u: string) => {
        calls++;
        return res(u, '', 429);
      },
      concurrency: 1,
    });
    expect({ calls, updated: throttled.updated, failed: throttled.failed }).toEqual({ calls: 1, updated: 0, failed: 0 });
    expect(await status()).toEqual([null, null, null]);

    await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500) });
    expect(await status()).toEqual(['error', 'error', 'error']);
    // Not retried within the hour...
    expect((await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500) })).fetched).toBe(0);
    // ...but an hour later once, and the second failure is final.
    const later = () => new Date(Date.now() + 2 * 3600e3);
    await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500), now: later });
    expect(await status()).toEqual(['failed', 'failed', 'failed']);
    expect((await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500), now: later })).fetched).toBe(0);
    // One final body retry is allowed after six hours, then attempts stay bounded.
    const finalRetry = () => new Date(Date.now() + 9 * 3600e3);
    expect((await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500), now: finalRetry })).fetched).toBe(3);
    expect(
      (await runArticles(db, ch, { fetch: async (u: string) => res(u, '', 500), now: () => new Date(Date.now() + 20 * 3600e3) })).fetched,
    ).toBe(0);
    await db.delete(articles).where(sql`${articles.media} = 'commonhealth'`);
  });

  it('drops partner stories from an aggregator and does not re-list them', async () => {
    const yahoo: SourceSpec = {
      media: 'yahoo',
      group: 'hourly',
      list: {
        urls: [{ cat: 'reporter', url: 'https://tw.news.yahoo.com/yahoo-reporter/' }],
        discover: { pattern: String.raw`-\d{9}\.html$` },
        articleId: String.raw`-(\d{9})\.html$`,
      },
      article: { enabled: true, batch: 20, delayMs: 0, provider: 'Yahoo' },
    };
    const section =
      '<a href="/own-story-111111111.html">Yahoo 特派記者的報導標題</a><a href="/partner-story-222222222.html">合作媒體的報導標題文字</a>';
    const article = (provider: string) =>
      `<meta property="article:published_time" content="${now.toISOString()}"><meta name="news_keywords" content="選舉,立法院"><script>{\\"provider\\":{\\"name\\":\\"${provider}\\"}}</script>`;
    const fetch = async (u: string) =>
      res(u, u.endsWith('yahoo-reporter/') ? section : article(u.includes('222222222') ? '理財周刊' : 'Yahoo新聞編輯室'));
    expect((await runIndex(db, yahoo, { fetch })).inserted).toBe(2);
    const r = await runArticles(db, yahoo, { fetch });
    expect({ updated: r.updated, rejected: r.rejected }).toEqual({ updated: 1, rejected: 1 });
    expect((await runIndex(db, yahoo, { fetch })).inserted).toBe(0);
    const rows = await db.select({ url: articles.url }).from(articles).where(sql`${articles.media} = 'yahoo'`);
    expect(rows.map((x) => x.url)).toEqual(['https://tw.news.yahoo.com/own-story-111111111.html']);
    await db.delete(articleTags).where(sql`${articleTags.articleId} IN (SELECT id FROM articles WHERE media = 'yahoo')`);
    await db.delete(articles).where(sql`${articles.media} = 'yahoo'`);
  });

  it('keeps imported and archived rows whose shared url_key leads to a partner story (#30)', async () => {
    const yahoo: SourceSpec = {
      media: 'yahoo',
      group: 'hourly',
      list: {
        urls: [{ cat: 'reporter', url: 'https://tw.news.yahoo.com/yahoo-reporter/' }],
        discover: { pattern: String.raw`-\d{9}\.html$` },
        articleId: String.raw`-(\d{9})\.html$`,
      },
      article: { enabled: true, batch: 20, delayMs: 0, provider: 'Yahoo' },
    };
    const old = new Date('2016-08-21T01:00:00Z');
    const legacy = { media: 'yahoo', publishedAt: old, crawledAt: old, title: '舊文', tags: [], source: 'legacy' };
    await db.insert(articles).values([
      { ...legacy, url: 'https://tw.news.yahoo.com/old-imported-010000049.html', urlKey: 'tw.news.yahoo.com#010000049' },
      { ...legacy, url: 'https://tw.news.yahoo.com/old-archived-010000050.html', urlKey: 'tw.news.yahoo.com#010000050', source: 'own' },
    ]);
    const ids = Object.fromEntries(
      (await db.select({ id: articles.id, urlKey: articles.urlKey }).from(articles).where(sql`${articles.media} = 'yahoo'`)).map((r) => [
        r.urlKey,
        r.id,
      ]),
    );
    const imported = ids['tw.news.yahoo.com#010000049'];
    const archived = ids['tw.news.yahoo.com#010000050'];
    await db.insert(articleOrigins).values({
      sourceKey: 'tag-analysis/tag/tag_yahoo/750074',
      rawHash: 'a'.repeat(64),
      articleId: imported,
      generation: 'g',
      sourceObject: 'o',
      adapterVersion: 'legacy-article-import-v4',
      linkedAt: now,
    });
    await db.insert(articleArchives).values({
      articleId: archived,
      contentHash: 'b'.repeat(64),
      objectKey: 'k',
      objectHash: 'c'.repeat(64),
      archiveRemote: 'r',
      archivedAt: now,
      verifiedAt: now,
    });
    // Today's partner stories happen to end in the same nine digits as the old rows.
    const section =
      '<a href="/partner-new-010000049.html">合作媒體的今日報導</a><a href="/partner-other-010000050.html">另一則合作媒體報導</a>';
    const page = `<meta property="article:published_time" content="${now.toISOString()}"><script>{\\"provider\\":{\\"name\\":\\"優活健康網\\"}}</script>`;
    const fetch = async (u: string) => res(u, u.endsWith('yahoo-reporter/') ? section : page);
    await runIndex(db, yahoo, { fetch });
    const adopted = await db.select({ id: articles.id, source: articles.source }).from(articles).where(sql`${articles.id} = ${imported}`);
    expect(adopted).toEqual([{ id: imported, source: 'own' }]);
    // The archived own row is only re-fetched on an admin request.
    expect(await runArticles(db, yahoo, { fetch })).toMatchObject({ rejected: 1 });
    expect(await runArticles(db, yahoo, { fetch, only: [archived] })).toMatchObject({ rejected: 1 });
    const kept = await db
      .select({ id: articles.id, source: articles.source, fetchedAt: articles.fetchedAt, attempts: articles.contentAttempts })
      .from(articles)
      .where(sql`${articles.media} = 'yahoo'`)
      .orderBy(articles.id);
    expect(kept.map((r) => [r.id, r.source])).toEqual([
      [imported, 'legacy'],
      [archived, 'own'],
    ]);
    expect(kept[0].fetchedAt).toBeNull();
    expect(kept[1]).toMatchObject({ attempts: 3 });
    expect(kept[1].fetchedAt).not.toBeNull();
    // Rejected keys are not adopted again, and nothing left for the article stage.
    await runIndex(db, yahoo, { fetch });
    expect((await db.select({ source: articles.source }).from(articles).where(sql`${articles.id} = ${imported}`))[0].source).toBe('legacy');
    expect(await runArticles(db, yahoo, { fetch })).toEqual({ fetched: 0, updated: 0, failed: 0, rejected: 0 });
    await db.delete(articleOrigins).where(sql`1=1`);
    await db.delete(articleArchives).where(sql`1=1`);
    await db.delete(articles).where(sql`${articles.media} = 'yahoo'`);
  });

  it('restores deleted legacy articles under their origin IDs without overwriting anything (#30)', async () => {
    const origin = (sourceKey: string, articleId: number) => ({
      sourceKey,
      rawHash: sourceKey.slice(-1).repeat(64),
      articleId,
      generation: 'g',
      sourceObject: 'o',
      adapterVersion: 'legacy-article-import-v4',
      linkedAt: now,
    });
    await db
      .insert(articleOrigins)
      .values([origin('tag/yahoo/1', 36495779), origin('tag/yahoo/2', 36495790), origin('tag/yahoo/3', 36495791)]);
    const taken = { media: 'yahoo', publishedAt: now, crawledAt: now, title: '已存在', tags: [], source: 'legacy' };
    await db.insert(articles).values([
      {
        ...taken,
        id: 36495790,
        url: 'https://tw.news.yahoo.com/present-010000050.html',
        urlKey: 'tw.news.yahoo.com/present-010000050.html',
      },
      // The 2017 story that took the old nine-digit key after the deletion.
      { ...taken, id: 95790865, url: 'https://tw.news.yahoo.com/other-010000049.html', urlKey: 'tw.news.yahoo.com#010000049' },
      {
        ...taken,
        id: 95790866,
        url: 'https://tw.news.yahoo.com/same-url-010000051.html',
        urlKey: 'tw.news.yahoo.com/same-url-010000051.html',
      },
    ]);
    const article = (url: string): RestoreCandidate['article'] => ({
      media: 'yahoo',
      publishedAt: '2016-08-21T01:00:00.000Z',
      crawledAt: '2016-08-21T01:12:02.000Z',
      url,
      title: '2歲還不講話',
      image: null,
      category: null,
      creator: null,
      tags: ['幼兒', '治療'],
      description: '摘要',
    });
    const cand = (n: number, articleId: string, url: string): RestoreCandidate => ({
      sourceKey: `tag/yahoo/${n}`,
      rawHash: String(n).repeat(64),
      articleId,
      article: article(url),
    });
    const candidates = [
      cand(1, '36495779', 'https://tw.news.yahoo.com/2歲還不講話-情緒障礙是主因-010000049.html'),
      cand(2, '36495790', 'https://tw.news.yahoo.com/present-010000050.html'),
      cand(3, '36495791', 'https://tw.news.yahoo.com/same-url-010000051.html'),
      cand(4, '36495792', 'https://tw.news.yahoo.com/no-origin-010000052.html'),
    ];
    const c = await pool.getConnection();
    try {
      const dry = await restoreOriginArticles(c, candidates, { now });
      expect(dry.map((r) => [r.articleId, r.action, r.reason ?? null])).toEqual([
        ['36495779', 'would_restore', null],
        ['36495790', 'skipped', 'article_present'],
        ['36495791', 'skipped', 'url_or_key_taken'],
        ['36495792', 'skipped', 'origin_mismatch'],
      ]);
      expect((await db.select({ id: articles.id }).from(articles).where(sql`${articles.id} = 36495779`)).length).toBe(0);
      const applied = await restoreOriginArticles(c, candidates, { apply: true, now });
      expect(applied.filter((r) => r.action === 'restored').map((r) => r.articleId)).toEqual(['36495779']);
      expect(applied[2]).toMatchObject({ conflictId: '95790866' });
      const [row] = await db
        .select({ source: articles.source, urlKey: articles.urlKey, title: articles.title })
        .from(articles)
        .where(sql`${articles.id} = 36495779`);
      expect(row).toEqual({
        source: 'legacy',
        urlKey: `tw.news.yahoo.com${new URL('https://tw.news.yahoo.com/2歲還不講話-情緒障礙是主因-010000049.html').pathname}`,
        title: '2歲還不講話',
      });
      expect(await db.select({ tag: articleTags.tag }).from(articleTags).where(sql`${articleTags.articleId} = 36495779`)).toHaveLength(2);
      // Re-running is a no-op.
      expect((await restoreOriginArticles(c, candidates, { apply: true, now }))[0]).toMatchObject({
        action: 'skipped',
        reason: 'article_present',
      });
    } finally {
      c.release();
      await db.delete(articleTags).where(sql`${articleTags.articleId} = 36495779`);
      await db.delete(articleOrigins).where(sql`1=1`);
      await db.delete(articles).where(sql`${articles.media} = 'yahoo'`);
    }
  });

  it('counts only collected, titled, dated, recent articles toward traffic coverage', async () => {
    const before = await measureTrafficCoverage(db, now);
    const recent = new Date(now.getTime() - 3600e3);
    const old = new Date(now.getTime() - 72 * 3600e3);
    const base = { title: '完整的測試新聞標題', tags: [], source: 'own', publishedAt: recent, crawledAt: now };
    await db.insert(articles).values([
      { ...base, media: 'udn', url: 'https://udn.com/coverage-valid' },
      { ...base, media: 'ettoday', url: 'https://ettoday.net/coverage-titleless', title: '' },
      { ...base, media: 'tvbs', url: 'https://news.tvbs.com.tw/coverage-pending', publishedAt: now },
      { ...base, media: 'tvbs', url: 'https://news.tvbs.com.tw/coverage-dateless', publishedAt: now, fetchedAt: now },
      { ...base, media: 'mirror', url: 'https://mirrormedia.mg/coverage-old', publishedAt: old },
      { ...base, media: 'storm', url: 'https://storm.mg/coverage-future', publishedAt: new Date(now.getTime() + 3600e3) },
      { ...base, media: 'nownews', url: 'https://nownews.com/coverage-old-crawl', crawledAt: old },
    ]);
    try {
      const after = await measureTrafficCoverage(db, now);
      expect(after.coveredTraffic - before.coveredTraffic).toBeCloseTo(39.01, 3);
      expect(after.coveredSources - before.coveredSources).toBe(1);
    } finally {
      await db.delete(articles).where(sql`${articles.url} LIKE '%/coverage-%'`);
    }
  });

  it('applies retention without touching recent data', async () => {
    const day = 86400e3;
    await db.insert(articles).values([
      {
        media: 'setn',
        url: 'https://www.setn.com/old-1',
        urlKey: 'www.setn.com/old-1',
        title: '舊文',
        publishedAt: new Date(now.getTime() - 100 * day),
        crawledAt: now,
        tags: ['舊'],
        description: '保留標題與標籤',
        body: '過期內文',
        bodyStatus: 'ok',
        contentFetchedAt: now,
        source: 'own',
      },
      {
        media: 'setn',
        url: 'https://www.setn.com/old-2',
        urlKey: 'www.setn.com/old-2',
        title: '從未抓取',
        publishedAt: new Date(now.getTime() - 20 * day),
        crawledAt: now,
        tags: [],
        source: 'own',
      },
    ]);
    await db.insert(jobRuns).values({ name: 'x', startedAt: new Date(now.getTime() - 40 * day), status: 'ok' });
    const out = await runRetentionJob(db);
    expect(out).toMatchObject({ contentArchived: 0, contentEvicted: 0, archiveDisabled: 1, staleArticlesDeleted: 1, jobRunsDeleted: 1 });
    const [preserved] = await db
      .select({ body: articles.body, description: articles.description })
      .from(articles)
      .where(sql`${articles.urlKey} = 'www.setn.com/old-1'`);
    expect(preserved).toEqual({ body: '過期內文', description: '保留標題與標籤' });
    const [{ n }] = await db.select({ n: sql<number>`COUNT(*)` }).from(articles);
    expect(Number(n)).toBe(6);
  });
  it('records content reads in the access table without rewriting the article row (#33)', async () => {
    const day = 86400e3;
    const media = 'access_clock_test';
    const t0 = new Date(Math.floor(now.getTime() / 1000) * 1000);
    const base = { media, publishedAt: new Date(t0.getTime() - 100 * day), crawledAt: new Date(t0.getTime() - 100 * day), tags: [] };
    await db.insert(articles).values([
      { ...base, url: 'https://x.test/read', urlKey: 'x.test/read', title: '有內文', body: '內文', bodyStatus: 'ok' },
      { ...base, url: 'https://x.test/cold', urlKey: 'x.test/cold', title: '冷門', body: '冷門內文', bodyStatus: 'ok' },
      { ...base, url: 'https://x.test/empty', urlKey: 'x.test/empty', title: '無內文' },
    ]);
    const ids = Object.fromEntries(
      (await db.select({ id: articles.id, url: articles.url }).from(articles).where(sql`${articles.media} = ${media}`)).map((r) => [
        r.url.split('/').at(-1)!,
        r.id,
      ]),
    );
    const snapshot = () => db.select().from(articles).where(sql`${articles.media} = ${media}`).orderBy(articles.id);
    const before = await snapshot();
    const access = async (id: number) =>
      (await db.select().from(articleContentAccess).where(sql`${articleContentAccess.articleId} = ${id}`))[0]?.accessedAt;
    try {
      await touchArticleContent(db, ids.read, t0);
      await touchArticleContent(db, ids.read, new Date(t0.getTime() + 3600e3));
      expect(await access(ids.read)).toEqual(t0); // daily resolution
      await touchArticleContent(db, ids.read, new Date(t0.getTime() + day + 1000));
      expect(await access(ids.read)).toEqual(new Date(t0.getTime() + day + 1000));
      await touchArticleContent(db, ids.empty, t0);
      expect(await access(ids.empty)).toBeUndefined();
      expect(await snapshot()).toEqual(before);

      const store = {
        remote: 'test:archive',
        putVerified: async () => ({ key: 'k', hash: 'h' }),
        getVerified: async () => Buffer.alloc(0),
      };
      const out = await archiveColdContent(db, store, t0, 25);
      expect(out).toMatchObject({ archived: 1, evicted: 1 });
      const after = await snapshot();
      expect(after.find((r) => r.id === ids.cold)?.body).toBeNull();
      expect(after.find((r) => r.id === ids.read)?.body).toBe('內文');
    } finally {
      await db.execute(
        sql`DELETE FROM ${articleContentAccess} WHERE article_id IN (${sql.join(
          Object.values(ids).map((id) => sql`${id}`),
          sql`,`,
        )})`,
      );
      await db.execute(sql`DELETE FROM ${articleArchives} WHERE archive_remote = 'test:archive'`);
      await db.execute(sql`DELETE FROM ${articles} WHERE ${articles.media} = ${media}`);
    }
  });
  it('reserves backlog capacity and retries missing bodies on a bounded schedule', async () => {
    const media = 'content_queue_test';
    const queueSpec = { ...spec, media };
    const ids = await db
      .insert(articles)
      .values(
        Array.from({ length: 8 }, (_, i) => ({
          media,
          title: `正文排程測試${i}`,
          url: `https://example.com/queue/${i}`,
          tags: ['已有標籤'],
          publishedAt: new Date(now.getTime() - (8 - i) * 3600e3),
          crawledAt: now,
        })),
      )
      .$returningId();
    try {
      await runArticles(db, queueSpec, { limit: 5, fetch: async (u) => res(u, '<html></html>') });
      const attempted = await db
        .select({ id: articles.id, attempts: articles.contentAttempts })
        .from(articles)
        .where(sql`${articles.media} = ${media} AND ${articles.contentFetchedAt} IS NOT NULL`);
      expect(attempted.map((r) => r.id)).toContain(ids[0].id);
      expect(attempted.map((r) => r.id)).toContain(ids.at(-1)!.id);
      expect(attempted).toHaveLength(5);
      await runArticles(db, queueSpec, { limit: 10, fetch: async (u) => res(u, '<html></html>') });
      expect((await runArticles(db, queueSpec, { limit: 10, fetch: async (u) => res(u, '<html></html>') })).fetched).toBe(0);
      for (const elapsed of [7, 14]) {
        expect(
          (
            await runArticles(db, queueSpec, {
              limit: 10,
              now: () => new Date(now.getTime() + elapsed * 3600e3),
              fetch: async (u) => res(u, '<html></html>'),
            })
          ).fetched,
        ).toBe(8);
      }
      expect(
        (
          await runArticles(db, queueSpec, {
            limit: 10,
            now: () => new Date(now.getTime() + 21 * 3600e3),
            fetch: async (u) => res(u, '<html></html>'),
          })
        ).fetched,
      ).toBe(0);
    } finally {
      await db.delete(articles).where(sql`${articles.media} = ${media}`);
    }
  });

  it('serves cached full bodies and computes real cross-media similarity without contacting upstream', async () => {
    // The newest one: the retention test also leaves a 100-day-old setn body,
    // which the public content API no longer serves.
    const [original] = await db
      .select()
      .from(articles)
      .where(sql`${articles.media} = 'setn' AND ${articles.bodyStatus} = 'ok'`)
      .orderBy(desc(articles.publishedAt))
      .limit(1);
    const [copy] = await db
      .insert(articles)
      .values({
        media: 'cna',
        title: '相同內文，不同標題',
        url: 'https://cna.com.tw/test-copy',
        // A known publication precedes acquisition; equal timestamps denote an
        // unconfirmed listing date and must not imply a publication order.
        publishedAt: new Date(now.getTime() - 5 * 60e3),
        crawledAt: now,
        tags: [],
        body: original.body,
        bodyStatus: 'ok',
        authors: ['另一記者'],
        contentFetchedAt: now,
      })
      .$returningId();
    const app = await buildApp({ tagDbUrl: null, uiOrigin: 'http://127.0.0.1:1', rateLimit: false }, { db });
    try {
      const response = await app.inject(`/api/v1/articles/${original.id}/content`);
      expect(response.statusCode).toBe(200);
      expect(response.json().content.body).toBe(original.body);
      const listing = await app.inject('/api/v1/media/setn/content?limit=1');
      expect(listing.json().articles).toHaveLength(1);
      expect(listing.json().articles[0]).not.toHaveProperty('body');
      expect(listing.json().nextCursor).toBeTruthy();
      const indexed = await runSimilarityJob(db);
      expect(indexed.pairs).toBeGreaterThan(0);
      expect(indexed.pending).toBe(0);
      // A second run finds nothing new: each pair is scored once.
      expect((await runSimilarityJob(db)).articles).toBe(0);
      const params = similarityParams({ hours: '48', threshold: '0.65' })!;
      const data = await loadSimilarity(db, params);
      expect(data.edges.some((edge) => edge.kind === 'similarity' && [edge.source, edge.target].includes('cna'))).toBe(true);
      expect(data.edges.some((edge) => edge.kind === 'citation' && edge.target === 'reuters')).toBe(true);
      expect(data.coverage.find((c) => c.media === 'yam')?.excludedFromStatistics).toBe(true);
      expect(data.index).toMatchObject({ pending: 0, windowDays: 7 });
      const evidence = await loadEvidence(db, await cachedIndexView(db, params), {
        mode: 'similarity',
        node: 'cna',
        direction: 'all',
        query: '',
        page: 0,
      });
      expect(evidence.items.some((item) => item.kind === 'origin' && [item.articleId, item.sourceId].includes(copy.id))).toBe(true);
      expect(evidence.articles[copy.id]).not.toHaveProperty('body');
      const similar = await app.inject(`/api/v1/articles/${copy.id}/similarity`);
      const match = similar.json().matches.find((m: { article: { id: number } }) => m.article.id === original.id);
      expect(match).toMatchObject({ kind: 'identical', score: 1 });
      expect(match.evidence.length).toBeLessThanOrEqual(100);
      const daily = await app.inject('/api/v1/similarity/daily');
      expect(daily.statusCode).toBe(200);
      expect(daily.json().totals.pairs.reduce((a: number, b: number) => a + b, 0)).toBeGreaterThan(0);
      // The copy came after the original, so cna copied and setn was copied, each once per article.
      const outlet = (id: string) => daily.json().media.find((m: { media: string }) => m.media === id);
      expect(outlet('cna').copying.reduce((a: number, b: number) => a + b, 0)).toBeGreaterThan(0);
      expect(outlet('cna').copied.length).toBe(daily.json().days.length);
      expect((await app.inject('/api/v1/similarity?from=2026-01-01&to=2026-03-01')).statusCode).toBe(400);
      expect((await app.inject('/api/v1/similarity?threshold=NaN')).statusCode).toBe(400);
      expect((await app.inject('/api/v1/articles/999999999/content')).statusCode).toBe(404);
    } finally {
      await app.close();
      await db.delete(articles).where(sql`${articles.id} = ${copy.id}`);
    }
  });

  it('stores GA4 / Search Console aggregates and serves them without search terms', async () => {
    const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const ga = day.replaceAll('-', '');
    const row = (dims: string[], values: number[]) => ({
      dimensionValues: dims.map((value) => ({ value })),
      metricValues: values.map((v) => ({ value: String(v) })),
    });
    const calls: string[] = [];
    const google = async (u: string, payload?: object) => {
      const body = payload as { dimensions?: Array<string | { name: string }> };
      calls.push(u.split('?')[0]);
      if (u.endsWith(':runRealtimeReport'))
        return body.dimensions
          ? { rows: [row(['00'], [2]), row(['29'], [1])] }
          : { rows: [{ metricValues: [{ value: '3' }, { value: '7' }] }] };
      if (u.endsWith('/metadata')) return { dimensions: [] };
      if (u.includes('searchAnalytics')) {
        if (body.dimensions?.includes('query')) throw Error('queries must never be requested');
        return body.dimensions?.length === 1
          ? { rows: [{ keys: [day], clicks: 2, impressions: 40, position: 8.5 }] }
          : { rows: [{ keys: [day, 'https://tag.observe.tw/eve/9/'], clicks: 2, impressions: 30, position: 4 }] };
      }
      const dims = (body.dimensions ?? [])
        .map((d) => (typeof d === 'string' ? d : d.name))
        .slice(1)
        .join(',');
      if (dims === '') return { rows: [row([ga], [12, 5, 4])] };
      if (dims === 'pagePath,pageTitle')
        return {
          rows: [row([ga, '/eve/9/', '颱風來襲 · 新文易數'], [5, 3]), row([ga, '/ranking/', '新聞關鍵字排行榜 · 新文易數'], [7, 4])],
        };
      if (dims === 'sessionDefaultChannelGroup') return { rows: [row([ga, 'Organic Search'], [3]), row([ga, 'Direct'], [2])] };
      if (dims === 'deviceCategory') return { rows: [row([ga, 'mobile'], [5])] };
      if (dims === 'contentType,contentId')
        return { rows: [row([ga, 'event', '9'], [2]), row([ga, 'tag', '颱風'], [1]), row([ga, 'event', '(not set)'], [1])] };
      if (dims === 'linkDomain')
        return { rows: [row([ga, 'www.setn.com'], [2]), row([ga, 'setn.com'], [1]), row([ga, 'github.com'], [1])] };
      return { rows: [row([ga, 'open_original'], [1])] };
    };
    const config = { credentialsFile: '', propertyId: '1', siteUrl: 'https://tag.observe.tw/' };
    await runAnalyticsJob(db, config, { google });
    await runAnalyticsJob(db, config, { google }); // replaces the window, never duplicates
    await runRealtimeJob(db, config, { google });
    await runRealtimeJob(db, config, { google });
    expect(calls.some((c) => c.includes('searchAnalytics'))).toBe(true);
    const app = await buildApp({ tagDbUrl: null, uiOrigin: 'http://127.0.0.1:1', rateLimit: false }, { db });
    try {
      const r = await app.inject('/api/v1/site-observation?days=7');
      expect(r.statusCode).toBe(200);
      const body = r.json();
      expect(body.updatedAt).not.toBeNull();
      expect(body.live).toMatchObject({ activeUsers: 3, views: 7 });
      expect(body.live.perMinute).toHaveLength(30);
      expect([body.live.perMinute[0], body.live.perMinute[29], body.live.perMinute[15]]).toEqual([1, 2, 0]);
      expect(body.traffic.views).toBe(12);
      expect(body.traffic.daily.at(-1)).toEqual({ date: day, views: 12, sessions: 5, users: 4 });
      expect(body.traffic.channels[0]).toEqual({ name: 'Organic Search', value: 3 });
      expect(body.pages.map((p: { path: string }) => p.path)).toEqual(['/ranking/', '/eve/9/']);
      expect(body.pages[0]).not.toHaveProperty('threadTags');
      expect(body.content).toEqual([{ path: '/eve/9/', kind: 'event', title: '颱風來襲', threadTags: [], views: 5 }]);
      expect(body.pages[1]).toEqual(body.content[0]);
      expect(body.search).toMatchObject({ clicks: 2, impressions: 40, position: 8.5 });
      expect(body.search.pages[0]).toMatchObject({ path: '/eve/9/', threadTags: [], clicks: 2, impressions: 30 });
      expect(body.vitals).toBeNull();
      const stored = await db
        .select({ metric: siteMetrics.metric, key: siteMetrics.key, value: siteMetrics.value })
        .from(siteMetrics)
        .where(sql`${siteMetrics.metric} IN ('select_content', 'original_media', 'original_domain')`);
      expect(stored.sort((a, b) => `${a.metric}${a.key}`.localeCompare(`${b.metric}${b.key}`))).toEqual([
        { metric: 'original_domain', key: 'github.com', value: 1 },
        { metric: 'original_domain', key: 'setn.com', value: 1 },
        { metric: 'original_domain', key: 'www.setn.com', value: 2 },
        { metric: 'original_media', key: 'setn', value: 3 },
        { metric: 'select_content', key: 'event:9', value: 2 },
        { metric: 'select_content', key: 'tag:颱風', value: 1 },
      ]);
      expect((await app.inject('/api/v1/site-observation?days=5')).statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
  it('counts real summary fields in a dated publication window and prefers an editorial example', async () => {
    const at = (hours: number) => new Date(now.getTime() - hours * 3600e3);
    const cases = [
      { summary: '獨立導言', summarySource: 'article:selector', publishedAt: at(1) },
      { summary: '   ', summarySource: 'meta:description', publishedAt: at(2) },
      { summary: '媒體摘要', summarySource: 'meta:description', publishedAt: at(3) },
      { summary: '來源未記錄的摘要', summarySource: null, publishedAt: at(4) },
      { summary: '日期待確認', summarySource: 'feed:description', publishedAt: at(5), crawledAt: at(5), fetchedAt: null },
      { summary: '未來文章', summarySource: 'feed:description', publishedAt: at(-0.5) },
      { summary: '舊文章', summarySource: 'meta:description', publishedAt: at(8 * 24) },
      { summary: '非本站來源', summarySource: 'meta:description', publishedAt: at(1), source: 'legacy' },
      { summary: '專題包裝', summarySource: 'article:selector', publishedAt: at(1) },
    ];
    const fixtureUrl = (index: number) => `https://summary-fixture.example/${index}`;
    await db.insert(articles).values(
      cases.map((row, index) => ({
        media: 'pts',
        title: `摘要統計測試${index}`,
        url: fixtureUrl(index),
        tags: [],
        crawledAt: now,
        fetchedAt: now,
        source: 'own',
        ...row,
      })),
    );
    await db.insert(topics).values({
      media: 'pts',
      url: fixtureUrl(8),
      title: '專題包裝',
      firstSeen: now,
      lastSeen: now,
      kind: 'feature',
    });
    await db.insert(crawlRuns).values([
      { media: 'pts', stage: 'index', startedAt: at(1), finishedAt: at(0.99), status: 'failed' },
      { media: 'pts', stage: 'index', startedAt: at(0.25), finishedAt: at(0.24), status: 'ok' },
      { media: 'pts', stage: 'article', startedAt: at(0.5), finishedAt: at(0.49), status: 'ok', failed: 2 },
      { media: 'pts', stage: 'index', startedAt: at(25), finishedAt: at(24.99), status: 'failed' },
    ]);
    const app = await buildApp({ tagDbUrl: null, uiOrigin: 'http://127.0.0.1:1', rateLimit: false }, { db });
    try {
      const response = await app.inject('/api/v1/media-stats');
      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.summaryWindow).toMatchObject({ hours: 168, basis: 'published_at' });
      const outlet = result.media.find((row: { media: string }) => row.media === 'pts');
      expect(outlet.crawlSchedule).toMatchObject({
        intervalMinutes: 30,
        lastStartedAt: at(0.25)
          .toISOString()
          .replace(/\.\d{3}Z$/, '.000Z'),
        running: false,
      });
      const lastRuns = await lastIndexRuns(db, ['pts']);
      expect(outlet.crawlSchedule.nextEligibleAt).toBe(new Date(lastRuns.get('pts')!.getTime() + 30 * 60e3).toISOString());
      expect(orderDueSources([{ media: 'pts' }], lastRuns, 30 * 60e3, now)).toEqual([]);
      expect(outlet.crawlHealth).toMatchObject({ runs24h: 3, failures24h: 2 });
      expect(outlet.totalCollected).toBe(8); // Includes old, pending and topic records; excludes the legacy import.
      const summary = outlet.summary;
      expect(summary).toMatchObject({ total: 4, withSummary: 3, sources: ['article:selector', 'meta:description', 'unknown'] });
      const [example] = await db.select({ url: articles.url }).from(articles).where(sql`${articles.id} = ${summary.exampleId}`);
      expect(example.url).toBe(fixtureUrl(0));
    } finally {
      await app.close();
    }
  });
  it('shows reports from the full 24-hour window that seeded a newly detected event', async () => {
    const firstTime = new Date('2026-10-08T18:00:00Z');
    const hoursAgo = [25, 24, 20, 2, -2];
    const tag = '新事件報導視窗';
    const inserted = await db
      .insert(articles)
      .values(
        hoursAgo.map((h, i) => ({
          media: 'cna',
          title: `新事件代表報導${i}`,
          url: `https://coverage-fixture.example/${i}`,
          publishedAt: new Date(firstTime.getTime() - h * 3600e3),
          crawledAt: firstTime,
          source: 'own',
          tags: [tag],
        })),
      )
      .$returningId();
    await db.insert(articleTags).values(
      inserted.map(({ id }, i) => ({
        articleId: id,
        tag,
        publishedAt: new Date(firstTime.getTime() - hoursAgo[i] * 3600e3),
      })),
    );
    const [feed, empty] = await feedCoverage(db, firstTime, [[tag], ['未出現的報導']], null);
    expect(feed).toMatchObject({ articles: 3, latestPublishedAt: '2026-10-08T16:00:00.000Z' });
    expect(empty.latestPublishedAt).toBeNull();
    const coverage = await loadThreadCoverage(db, { majorTags: [tag], firstTime, lastTime: firstTime });
    expect(coverage.articles).toBe(3);
    expect(coverage.byOutlet.flatMap((o) => o.articles.map((a) => a.url)).sort()).toEqual([
      'https://coverage-fixture.example/1',
      'https://coverage-fixture.example/2',
      'https://coverage-fixture.example/3',
    ]);
  });
});
