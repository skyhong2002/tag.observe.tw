import { load } from 'cheerio';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vitest';
import { parseDomainTraffic } from '../../app/src/media-traffic/live.ts';
import { loadComparison } from '../src/app/(site)/media/traffic/load';
import TrafficComparison from '../src/components/TrafficComparison';

const samples = vi.hoisted(
  () =>
    [
      // Media, September visits (null means August only), Taiwan share.
      ['zero', 0, 0.5],
      ['missing', null, 0.5],
      ['unknown', 0, null],
      ['sharezero', 100, 0],
      ['rounded', 8, 0.05],
      ['positive', 100, 0.5],
      ['bound', 100, 'outside'],
      ['override', 0, 0.5],
    ] as const,
);

vi.mock('@/components/FilterSuggestInput', () => ({ default: () => null }));
vi.mock('@/components/MediaHoverLink', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/MediaIcon', () => ({ default: () => null }));
vi.mock('@/components/MethodLink', () => ({ default: () => null }));
vi.mock('@/components/SortIndicator', () => ({ default: () => null }));
vi.mock('@/components/TabButtons', () => ({ default: () => null }));
vi.mock('@/components/TableScroller', () => ({ default: ({ children }: { children: ReactNode }) => children, RowDetails: () => null }));
vi.mock('@/components/TaiwanShareEditor', () => ({ default: () => null }));
vi.mock('@/components/TrafficSparkline', () => import('../src/components/TrafficSparkline'));
vi.mock('@/lib/session', () => ({ useSession: () => null }));
vi.mock('@/lib/api', () => ({ API_ORIGIN: '', taipei: String }));
vi.mock('@/lib/media-names.mts', () => import('../src/lib/media-names.mts'));
vi.mock('@/lib/media-traffic.mts', () => import('../src/lib/media-traffic.mts'));
vi.mock('@/lib/table-styles', () => import('../src/lib/table-styles'));
vi.mock('@/lib/taipei-time', () => import('../src/lib/taipei-time'));
vi.mock('@/lib/traffic-comparison.mts', () => import('../src/lib/traffic-comparison.mts'));
vi.mock('../../app/data/media-names.json', () => ({ default: { media: {} } }));
vi.mock('../../app/data/media-traffic-hosts.json', () => ({ default: { hosts: {} } }));
vi.mock('../../app/data/crawl-disabled.json', () => ({ default: { excludedMedia: [] } }));
vi.mock('../../app/data/media-traffic.json', () => ({ default: { snapshots: [] } }));
vi.mock('../../app/data/news-source-catalog.json', () => ({
  default: { sources: samples.map(([media]) => ({ media, name: media, websiteUrl: `https://${media}.example/` })) },
}));

let data: Awaited<ReturnType<typeof loadComparison>>;
beforeAll(async () => {
  const checkedAt = '2026-10-08T00:00:00Z';
  const countries = ['US', 'JP', 'FR', 'DE', 'KR'].map((CountryCode, i) => ({ CountryCode, Value: [0.3, 0.2, 0.1, 0.08, 0.05][i] }));
  const domains = samples.map(([id, visits, share]) => {
    const host = `${id}.example`;
    const raw = {
      SiteName: host,
      EstimatedMonthlyVisits: { '2026-08-01': 40, ...(visits === null ? {} : { '2026-09-01': visits }) },
      Engagments: { Year: 2026, Month: 9 },
      TopCountryShares: share === 'outside' ? countries : share === null ? undefined : [{ CountryCode: 'TW', Value: share }],
    };
    return parseDomainTraffic(raw, host, new Date(checkedAt));
  });
  const responses: Record<string, unknown> = {
    'media-traffic-live': { status: 'ok', checkedAt, error: null, domains },
    'media-traffic-comparison': { generatedAt: checkedAt, collectionStartedAt: null, media: [], months: [] },
    'media-radar': { status: 'unconfigured', checkedAt: null, error: null, domains: [] },
    'media-taiwan-shares': { shares: { override: { share: 0.25, note: '測試校訂', updatedAt: checkedAt } } },
  };
  vi.stubGlobal('fetch', async (url: string) => Response.json(responses[url.replace('/api/v1/', '')]));
  try {
    data = await loadComparison();
  } finally {
    vi.unstubAllGlobals();
  }
});

function render(month: string) {
  return load(renderToStaticMarkup(createElement(TrafficComparison, { data, initial: { month }, weekly: {}, output: {} })));
}

it.each([
  ['zero', '50%', '0', '2026/09 台灣估算約 0 次造訪'],
  ['missing', '50%', '—', undefined],
  ['unknown', '—', '—', undefined],
  ['sharezero', '0%', '0', '2026/09 台灣估算約 0 次造訪'],
  ['rounded', '5%', '0', '2026/09 台灣估算約 0 次造訪'],
  ['positive', '50%', '50', '2026/09 台灣估算約 50 次造訪'],
  ['bound', '< 5%', '< 5', '台灣不在前五大來源國家，占比低於 5%'],
  ['override', '人工校訂25%', '0', '人工修正（Similarweb 為 50%）：測試校訂・2026/10/08'],
] as const)('keeps the share, visits and estimate title consistent for %s', (id, share, visits, title) => {
  const cells = render('202609')(`tr[data-media="${id}"] td`);
  expect(cells.eq(4).text()).toBe(share);
  expect(cells.eq(5).text()).toBe(visits);
  expect(cells.eq(4).attr('title')).toBe(title);
});

it('uses the profile month for the title even when viewing an older month', () => {
  const $ = render('202608');
  const zero = $('tr[data-media="zero"] td');
  expect(zero.eq(5).text()).toBe('20');
  expect(zero.eq(4).attr('title')).toBe('2026/09 台灣估算約 0 次造訪');
  expect($('tr[data-media="missing"] td').eq(4).attr('title')).toBeUndefined();
});
