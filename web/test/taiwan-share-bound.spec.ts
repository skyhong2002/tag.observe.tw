import { load } from 'cheerio';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { parseDomainTraffic } from '../../app/src/media-traffic/live.ts';
import MediaTrafficProfile from '../src/components/MediaTrafficProfile';
import TrafficComparison from '../src/components/TrafficComparison';
import { buildComparison } from '../src/lib/traffic-comparison.mts';

vi.mock('@/components/FilterSuggestInput', () => ({ default: () => null }));
vi.mock('@/components/MediaHoverLink', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/MediaIcon', () => ({ default: () => null }));
vi.mock('@/components/MethodLink', () => ({ default: () => null }));
vi.mock('@/components/SortIndicator', () => ({ default: () => null }));
vi.mock('@/components/TabButtons', () => ({ default: () => null }));
vi.mock('@/components/TableScroller', () => ({ default: ({ children }: { children: ReactNode }) => children, RowDetails: () => null }));
vi.mock('@/components/TaiwanShareEditor', () => import('../src/components/TaiwanShareEditor'));
vi.mock('@/components/TrafficSparkline', () => ({ default: () => null }));
vi.mock('@/lib/action-styles', () => import('../src/lib/action-styles'));
vi.mock('@/lib/request', () => import('../src/lib/request'));
vi.mock('@/lib/session', () => ({ useSession: () => ({ user: { role: 'admin' } }) }));
vi.mock('@/lib/api', () => ({ taipei: String }));
vi.mock('@/lib/media-names.mts', () => import('../src/lib/media-names.mts'));
vi.mock('@/lib/media-traffic.mts', () => import('../src/lib/media-traffic.mts'));
vi.mock('@/lib/table-styles', () => import('../src/lib/table-styles'));
vi.mock('@/lib/taipei-time', () => import('../src/lib/taipei-time'));
vi.mock('@/lib/traffic-comparison.mts', () => import('../src/lib/traffic-comparison.mts'));
vi.mock('../../app/data/media-names.json', () => ({ default: { media: {} } }));
vi.mock('../../app/data/media-traffic-hosts.json', () => ({ default: { hosts: {} } }));

const source = {
  media: 'news',
  name: '地方報',
  websiteUrl: 'https://news.example/',
  referenceNames: [],
  referenceRows: [],
  existing: true,
  websiteEvidence: null,
  notes: '',
};
const checkedAt = '2026-10-08T00:00:00Z';

function display(country: string, value: number | null, corrected = false) {
  const domain = parseDomainTraffic(
    {
      SiteName: 'news.example',
      EstimatedMonthlyVisits: { '2026-09-01': 10000 },
      Engagments: { Year: 2026, Month: 9 },
      TopCountryShares: value === null ? [] : [{ CountryCode: country, Value: value }],
    },
    'news.example',
    new Date(checkedAt),
  );
  const live = { status: 'ok' as const, checkedAt, error: null, domains: [domain] };
  const override = { share: 0.25, note: '測試校訂', updatedAt: checkedAt };
  const data = buildComparison([], [source], null, new Set(), live, null, corrected ? { news: override } : {});
  const table = load(renderToStaticMarkup(createElement(TrafficComparison, { data, initial: {}, weekly: {}, output: {} })));
  const cells = table('tr[data-media="news"] td');
  const cell = cells.eq(4);
  const editor = cell.find('dialog p').text();
  cell.find('dialog,button').remove();
  const profile = load(renderToStaticMarkup(createElement(MediaTrafficProfile, { outlet: data.outlets[0] })));
  return {
    label: cell.text(),
    visits: cells.eq(5).text(),
    title: cell.attr('title'),
    editor,
    summary: profile('p').first().text(),
    original: profile('p [title]').attr('title'),
  };
}

it.each([
  [0, '上限 0%', '上限 0%'],
  [0.0004, '< 0.1%', '低於 0.1%'],
  [0.0005, '< 0.1%', '低於 0.1%'],
  [0.001, '< 0.1%', '低於 0.1%'],
  [0.05, '< 5%', '低於 5%'],
] as const)('keeps the Taiwan share bound %s consistent across the table, profile and corrections', (value, label, description) => {
  const summary = `台灣不在前五大來源國家，占比${description}`;
  const row = display('US', value);
  expect(row).toMatchObject({ label, title: summary, summary });
  expect(row.editor).toContain(`不在前五大國家，${description}`);
  const fixed = display('US', value, true);
  const title = `人工修正（Similarweb 為 ${description}）：測試校訂・2026/10/08`;
  expect(fixed).toMatchObject({ label: '人工校訂25%', title, original: title, editor: row.editor });
});

it('uses the original share for visits and only marks unlisted shares as bounds', () => {
  expect(display('US', 0.0004)).toMatchObject({ visits: '< 4' });
  expect(display('TW', 0.0004)).toMatchObject({ visits: '4', title: '2026/09 台灣估算約 4 次造訪' });
  expect(display('TW', 0)).toMatchObject({ label: '0%', title: '2026/09 台灣估算約 0 次造訪' });
  expect(display('TW', null)).toMatchObject({ label: '—', title: undefined });
});
