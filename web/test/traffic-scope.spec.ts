import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { parseDomainTraffic } from '../../app/src/media-traffic/live.ts';
import MediaTrafficProfile from '../src/components/MediaTrafficProfile';
import { MediaMethod, MediaOverviewMethod } from '../src/components/method/media';
import { SimilarityMethod } from '../src/components/method/similarity';
import { trafficNumber } from '../src/lib/media-traffic.mts';
import { buildComparison, taiwanReadersByMedia } from '../src/lib/traffic-comparison.mts';

vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('../../app/data/media-names.json', () => ({ default: { media: {} } }));
vi.mock('../../app/data/media-traffic-hosts.json', () => ({ default: { hosts: {} } }));
vi.mock('@/lib/taipei-time', () => import('../src/lib/taipei-time'));
vi.mock('@/lib/traffic-comparison.mts', () => import('../src/lib/traffic-comparison.mts'));

it.each([
  ['media overview', () => createElement(MediaOverviewMethod)],
  ['single outlet', () => createElement(MediaMethod)],
  ['media comparison', () => createElement(SimilarityMethod, { page: 'graph' })],
] as const)('explains the scope of monthly visits without requiring hover in %s', (_, createNotes) => {
  const text = load(renderToStaticMarkup(createNotes()))('body').text();
  const scope = text.split('。').find((sentence) => sentence.includes('月造訪') && sentence.includes('Similarweb'));
  expect(scope).toMatch(/整站.*可能包含非新聞流量/);
});

it('shows an estimated zero and leaves missing months or shares unknown', () => {
  const row = parseDomainTraffic(
    {
      SiteName: 'news.example',
      EstimatedMonthlyVisits: { '2026-09-01': 0 },
      Engagments: { Year: 2026, Month: 9 },
      TopCountryShares: [{ CountryCode: 'TW', Value: 0.5 }],
    },
    'news.example',
    new Date('2026-10-01T00:00:00Z'),
  );
  const source = {
    media: 'example-press',
    name: '地方報',
    websiteUrl: 'https://news.example/',
    referenceNames: [],
    referenceRows: [],
    existing: true,
    websiteEvidence: null,
    notes: '',
  };
  const data = buildComparison([], [source], null, new Set(), { status: 'ok', checkedAt: null, error: null, domains: [row] });
  const outlet = data.outlets[0];
  const text = load(renderToStaticMarkup(createElement(MediaTrafficProfile, { outlet })))('body').text();
  expect(text).toContain('Similarweb · 2026/09');
  expect(text).toContain('整個網域的估算值');
  expect(text).toContain('約 0 次造訪');
  expect(taiwanReadersByMedia(data)['example-press'].visits).toBe(0);
  expect(taiwanReadersByMedia({ ...data, trafficMonths: ['202609', '202610'] })).toEqual({});
  expect(taiwanReadersByMedia({ ...data, outlets: [{ ...outlet, trafficProfile: undefined }] })).toEqual({});
  expect(trafficNumber(null)).toBe('—');
  expect(trafficNumber(0)).toBe('0');
});
