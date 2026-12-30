import { load } from 'cheerio';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vitest';
import { parseDomainTraffic } from '../../app/src/media-traffic/live.ts';
import { loadTaiwanReaders } from '../src/app/(site)/media/traffic/load';
import MediaComparison from '../src/app/(site)/similarity/MediaComparison';
import { filterGraphMedia, graphEvidenceScope } from '../src/lib/graph-filters.mts';

const { samples, sort } = vi.hoisted(() => ({
  // Media id, monthly visits, Taiwan share. Reverse the input so ties must actually sort by name.
  samples: [
    ['zero', 0, 0.5],
    ['unknown', 360, null],
    ['tie', 900, 0.5],
    ['small', 8, 0.05],
    ['rounded', 298, 0.5],
    ['mismatch', 360, 0.5],
    ['large', 1200, 0.5],
    ['half', 300, 0.5],
    ['bound', 60000, 'outside'],
    ['absent', null, null],
  ] as const,
  sort: { key: 'articles', descending: true },
}));

// Seed just the column and direction. The real table builds the rows, sorts and renders them.
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return {
    ...react,
    useState(init: unknown) {
      return react.useState(init === 'articles' ? sort.key : init === true ? sort.descending : init);
    },
  };
});
vi.mock('@/components/FilterSuggestInput', () => ({ default: () => null }));
vi.mock('@/components/MediaIcon', () => ({ default: () => null }));
vi.mock('@/components/MethodLink', () => ({ default: () => null }));
vi.mock('@/components/SortIndicator', () => ({ default: () => null }));
vi.mock('@/components/TableScroller', () => ({ default: ({ children }: { children: ReactNode }) => children, RowDetails: () => null }));
vi.mock('@/lib/graph-edge-style.mts', () => import('../src/lib/graph-edge-style.mts'));
vi.mock('@/lib/media-graph.mts', () => import('../src/lib/media-graph.mts'));
vi.mock('@/lib/media-traffic.mts', () => import('../src/lib/media-traffic.mts'));
vi.mock('@/lib/table-styles', () => import('../src/lib/table-styles'));
vi.mock('@/lib/traffic-comparison.mts', () => import('../src/lib/traffic-comparison.mts'));
vi.mock('@/lib/api', () => ({ API_ORIGIN: '' }));
vi.mock('../../app/data/media-names.json', () => ({ default: { media: {} } }));
vi.mock('../../app/data/media-traffic-hosts.json', () => ({ default: { hosts: {} } }));
vi.mock('../../app/data/crawl-disabled.json', () => ({ default: { excludedMedia: [] } }));
vi.mock('../../app/data/media-traffic.json', () => ({ default: { snapshots: [] } }));
vi.mock('../../app/data/news-source-catalog.json', () => ({
  default: { sources: samples.map(([media]) => ({ media, name: media, websiteUrl: `https://${media}.example/` })) },
}));

let readers: Awaited<ReturnType<typeof loadTaiwanReaders>>;
beforeAll(async () => {
  const checkedAt = '2026-10-08T00:00:00Z';
  const domains = samples.flatMap(([id, visits, share]) => {
    if (visits === null) return [];
    const host = `${id}.example`;
    const countries =
      share === 'outside'
        ? [
            ['US', 0.3],
            ['JP', 0.2],
            ['FR', 0.1],
            ['DE', 0.08],
            ['KR', 0.05],
          ]
        : [['TW', share]];
    const raw = {
      SiteName: host,
      EstimatedMonthlyVisits: { '2026-09-01': visits },
      Engagments: { Year: 2026, Month: 9 },
      TopCountryShares: share === null ? [] : countries.map(([CountryCode, Value]) => ({ CountryCode, Value })),
    };
    return [parseDomainTraffic(raw, host, new Date(checkedAt))];
  });
  const responses: Record<string, unknown> = {
    'media-traffic-live': { version: 1, source: 'similarweb-extension', status: 'ok', checkedAt, error: null, domains },
    'media-traffic-comparison': { generatedAt: checkedAt, collectionStartedAt: null, media: [], months: [] },
    'media-radar': { status: 'unconfigured', checkedAt: null, error: null, domains: [] },
    'media-taiwan-shares': { shares: {} },
    'media-stats': { generatedAt: checkedAt, media: samples.map(([media]) => ({ media, last7d: 70, collectingSince: '2026-09-01' })) },
    'media-output': {
      version: 1,
      status: 'ok',
      error: null,
      checkedAt,
      media: samples.map(([media]) => ({
        media,
        checkedAt,
        host: `${media}.example`,
        sitemaps: [],
        days: {},
        capped: false,
        articles7d: 70,
        onHost7d: media === 'mismatch' ? 35 : 70,
      })),
    },
  };
  vi.stubGlobal('fetch', async (url: string) => Response.json(responses[url.replace('/api/v1/', '')]));
  try {
    readers = await loadTaiwanReaders();
  } finally {
    vi.unstubAllGlobals();
  }
});

function table(key: string, descending: boolean) {
  Object.assign(sort, { key, descending });
  // A citation ring keeps all ten outlets eligible under the graph's connected-media filter.
  const nodes = samples.map(([id], i) => ({
    id,
    name: id,
    articles: 30 - i,
    outgoing: 1,
    incoming: 1,
    similar: 0,
    earliest: 0,
    later: 0,
  }));
  const edges = nodes.map(({ id }, i) => ({
    source: id,
    target: nodes[(i + 1) % nodes.length].id,
    kind: 'citation' as const,
    count: 1,
  }));
  const graph = { nodes, edges } as Parameters<typeof MediaComparison>[0]['data'];
  const scope = filterGraphMedia(graph.nodes, graph.edges, {}, [], { camp: 'all', tag: '', limit: 10 });
  const data = graphEvidenceScope(graph, scope.nodes, scope.focus);
  const $ = load(renderToStaticMarkup(createElement(MediaComparison, { data, readers, onSelect: vi.fn() })));
  return $('tbody th')
    .toArray()
    .map((cell) => $(cell).text())
    .join(' ');
}

it('distinguishes missing counts, an upper bound and both rounding steps for 300 September articles', () => {
  expect(readers.absent).toBeUndefined();
  expect(readers.unknown).toBeUndefined();
  expect(readers.mismatch).toMatchObject({ visits: 180 });
  expect(readers.mismatch.perArticle).toBeUndefined();
  expect(readers.bound).toMatchObject({ below: true, visits: 3000, perArticle: { visits: 10 } });
  expect(readers.zero).toMatchObject({ visits: 0, perArticle: { visits: 0 } });
  expect(readers.small).toMatchObject({ visits: 0, perArticle: { visits: 0 } });
  expect(readers.rounded).toMatchObject({ visits: 149, perArticle: { visits: 0 } });
  expect(readers.half).toMatchObject({ visits: 150, perArticle: { visits: 1 } });
  expect(readers.tie.perArticle?.visits).toBe(2);
  expect(readers.large.perArticle?.visits).toBe(2);
});

it.each([
  ['perArticle', true, 'large tie half rounded small zero absent bound mismatch unknown'],
  ['perArticle', false, 'absent bound mismatch unknown rounded small zero half large tie'],
  ['readers', true, 'large tie mismatch half rounded small zero absent bound unknown'],
  ['readers', false, 'absent bound unknown small zero rounded half mismatch tie large'],
  ['name', true, 'zero unknown tie small rounded mismatch large half bound absent'],
  ['name', false, 'absent bound half large mismatch rounded small tie unknown zero'],
] as const)('sorts %s (descending %s) with name ties', (key, descending, expected) => {
  expect(table(key, descending)).toBe(expected);
});
