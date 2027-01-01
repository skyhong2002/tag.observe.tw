import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import MediaTrend from '../src/components/MediaTrend';
import { comparison, DAY, eventTrend, outletStyles, rankedOutlets, readTrend, totals, values } from '../src/lib/media-trend.mts';

vi.mock('@/components/SectionTabs', () => ({ tabClass: () => '', tabRowClass: '' }));
vi.mock('@/lib/media-trend.mts', () => import('../src/lib/media-trend.mts'));
vi.mock('@/lib/media-icons', () => import('../src/lib/media-icons'));
vi.mock('@/lib/taipei-time', () => import('../src/lib/taipei-time'));

describe('media comparisons', () => {
  it('lists every outlet with its logo and a selectable checkbox, in order of coverage', () => {
    const until = '2026-12-31T16:00:00Z';
    const keys = ['udn', 'ftv', 'ltn', 'setn', 'chinatimes', 'ebc', 'msn', 'unknown'];
    const $ = load(
      renderToStaticMarkup(
        createElement(MediaTrend, {
          title: '事件',
          event: true,
          trend: {
            since: '2026-12-30T16:00:00Z',
            until,
            unit: 'day',
            outlets: keys.map((media, i) => ({ media, camp: 'other' as const, counts: [i + 1] })),
          },
          names: { unknown: '其他報社' },
          now: Date.parse(until),
        }),
      ),
    );
    const toggle = $('#media-trend button[aria-controls]');
    expect(toggle.text()).toContain('選擇媒體');
    expect(toggle.attr('aria-expanded')).toBe('false');
    expect(toggle.siblings('fieldset').find('legend').text()).toBe('比較對象');
    const picker = $('#media-trend [hidden]').filter((_, el) => $(el).attr('id') === toggle.attr('aria-controls'));
    expect(toggle.parent().find('input')).toHaveLength(0);
    expect(picker.text()).not.toContain('最多');
    expect(picker.find('input:checked')).toHaveLength(4);
    expect(picker.find('input:enabled')).toHaveLength(keys.length);
    expect(picker.find('label img')).toHaveLength(keys.length - 1);
    expect(picker.find('label').first().find('[aria-hidden]').text()).toBe('其');
    expect(picker.find('label').last().text()).toContain('udn');
  });

  it.each([false, true])('keeps brand colors across rankings and separates similar logos (dark=%s)', (dark) => {
    const [udn, cti, ctitv] = outletStyles(['udn', 'cti', 'ctitv'], dark);
    expect(outletStyles(['ctitv', 'udn', 'cti'], dark)[1].color).toBe(udn.color);
    expect(udn.color).not.toBe(cti.color);
    expect(cti.dash).not.toEqual(ctitv.dash);
    const unknown = outletStyles(['missing', 'another'], dark);
    expect(unknown[0].color).toBe(unknown[1].color);
    expect(unknown[0].dash).not.toEqual(unknown[1].dash);
  });

  it('cycles the stroke patterns after exhausting them for similar colors', () => {
    const strokes = outletStyles(
      Array.from({ length: 10 }, (_, i) => 'unknown-' + i),
      false,
    ).map((style) => style.dash);
    expect(strokes.slice(5)).toEqual(strokes.slice(0, 5));
  });

  it('uses the reviewed red apple in both themes and falls back to neutral for missing logos', () => {
    const keys = ['nextapple', 'vogue', 'toString'];
    expect(outletStyles(keys, false).map((s) => s.color)).toEqual(['#c53027', '#52525b', '#52525b']);
    expect(outletStyles(keys, true).map((s) => s.color)).toEqual(['#fb5a50', '#d4d4d8', '#d4d4d8']);
  });

  it('keeps the same strokes across themes even for several blue outlets', () => {
    const keys = ['news_pchome', 'setn', 'ftv'];
    const strokes = (dark: boolean) => outletStyles(keys, dark).map((s) => s.dash);
    expect(strokes(true)).toEqual(strokes(false));
  });

  it.each(['hour', 'day'] as const)('defaults to within-media percentages over 24 hours on a filtered %s chart', (unit) => {
    const until = '2026-12-31T16:00:00Z';
    const html = renderToStaticMarkup(
      createElement(MediaTrend, {
        title: '跨年',
        trend: {
          since: '2026-12-30T16:00:00Z',
          until,
          unit,
          outlets: [{ media: 'a', camp: 'blue', counts: Array(unit === 'hour' ? 24 : 1).fill(1) }],
        },
        filters: { tag: '跨年' },
        names: { a: '甲報' },
        now: Date.parse(until),
      }),
    );
    expect(html).toMatch(/aria-pressed="true"[^>]*>媒體內占比/);
    if (unit === 'hour') {
      expect(html).toContain('value="24" selected="">24 小時窗口');
      expect(html).toContain('value="average" selected="">移動平均');
    } else {
      expect(html).toContain('value="1" selected="">每日原值');
      expect(html).not.toContain('計算方式');
    }
  });

  it('defaults to the 24-hour moving average of counts without a query filter', () => {
    const until = '2026-12-31T16:00:00Z';
    const html = renderToStaticMarkup(
      createElement(MediaTrend, {
        title: '全部報導',
        trend: { since: '2026-12-30T16:00:00Z', until, unit: 'hour', outlets: [{ media: 'a', camp: 'blue', counts: Array(24).fill(1) }] },
        unfiltered: true,
        filters: {},
        names: { a: '甲報' },
        now: Date.parse(until),
      }),
    );
    expect(html).toMatch(/aria-pressed="true"[^>]*>篇數/);
    expect(html).not.toContain('媒體內占比');
    expect(html).toContain('value="24" selected="">24 小時窗口');
    expect(html).toContain('value="average" selected="">移動平均');
  });

  it('averages hourly percentages equally, skipping missing denominators but keeping genuine zeros', () => {
    const counts = [1, 0, 1, 0];
    const base = [2, 0, 10, 5];
    expect(values('within', counts, base, 2, 3)).toEqual([30, 5]);
    expect(values('within', counts, base, 2, 3, 'weighted')[0]).toBeCloseTo(100 / 6);
    expect(values('within', [0, 0], [0, 0], 1, 2)).toEqual([null]);
  });

  it.each(['hour', 'day'] as const)('keeps only the daily table and leaves methodology outside the %s chart', (unit) => {
    const until = '2026-12-31T16:00:00Z';
    const counts = Array(unit === 'hour' ? 24 : 1).fill(1);
    const html = renderToStaticMarkup(
      createElement(MediaTrend, {
        title: '事件',
        event: true,
        trend: { since: '2026-12-30T16:00:00Z', until, unit, outlets: [{ media: 'a', camp: 'blue', counts }] },
        names: { a: '甲報' },
        now: Date.parse(until),
      }),
    );
    expect(html).toContain('甲報');
    if (unit === 'hour') expect(html).toContain('value="1" selected="">每小時原值');
    expect(html).toMatch(/aria-pressed="true"[^>]*>篇數/);
    expect(html).not.toContain('媒體內占比');
    expect(html).not.toContain('圖表期間');
    expect(html).not.toContain('自訂日期');
    expect(html).not.toContain('逐時數據');
    expect(html.includes('每日數據')).toBe(unit === 'day');
    expect(html).not.toContain('收錄可能不完整');
  });

  it('defaults to a 24-hour average once an event has two complete windows', () => {
    const until = '2026-12-31T17:00:00Z';
    const html = renderToStaticMarkup(
      createElement(MediaTrend, {
        title: '事件',
        event: true,
        trend: { since: '2026-12-30T16:00:00Z', until, unit: 'hour', outlets: [{ media: 'a', camp: 'blue', counts: Array(25).fill(1) }] },
        names: { a: '甲報' },
        now: Date.parse(until),
      }),
    );
    expect(html).toContain('value="24" selected="">24 小時窗口');
    expect(html).toContain('value="average" selected="">移動平均');
  });

  it('shows an empty state without a separate date picker', () => {
    const until = '2026-12-31T16:00:00Z';
    const html = renderToStaticMarkup(
      createElement(MediaTrend, {
        title: '查詢',
        trend: { since: '2026-12-30T16:00:00Z', until, unit: 'hour', outlets: [] },
        filters: { tag: '跨年' },
        names: {},
        now: Date.parse(until),
      }),
    );
    expect(html).not.toContain('圖表期間');
    expect(html).toContain('這段期間沒有收錄符合的報導');
  });

  it('keeps outlets that contributed only during lookback, after those with visible volume', () => {
    const outlets = rankedOutlets(
      [
        { media: 'a', camp: 'blue', counts: [3, 1, 0] },
        { media: 'b', camp: 'other', counts: [0, 0, 1] },
      ],
      2,
    );
    expect(outlets.map((o) => o.media)).toEqual(['b', 'a']);
    expect(values('count', outlets[1].counts, [], 2, 3, 'sum')).toEqual([4]);
    expect(values('share', outlets[1].counts, totals(outlets, 3), 2, 3)).toEqual([80]);
  });
  it('keeps only complete Taipei days and ranks by visible counts', () => {
    const view = comparison(
      {
        unit: 'day',
        since: '2026-12-25T12:00:00+08:00',
        until: '2026-12-29T12:00:00+08:00',
        outlets: [
          { media: 'a', camp: 'blue', counts: [90, 0, 1, 10, 0] },
          { media: 'b', camp: 'green', counts: [0, 1, 2, 0, 0] },
          { media: 'c', camp: 'green', counts: [0, 0, 0, 2, 2] },
        ],
      },
      Date.parse('2026-12-28T08:00:00+08:00'),
    );
    expect(view.times).toEqual(['2026-12-25T16:00:00.000Z', '2026-12-26T16:00:00.000Z']);
    expect(view.outlets.map((o) => o.media)).toEqual(['b', 'a']);
    expect(totals(view.outlets, 2)).toEqual([1, 3]);
  });
  it('preserves empty hours, gaps in ratios and distinct denominators', () => {
    const trend = eventTrend({
      from: '2026-12-31T15:00:00Z',
      to: '2026-12-31T18:00:00Z',
      byOutlet: [
        {
          media: 'a',
          title: 'A',
          camp: 'other',
          icon: null,
          articles: [15, 17].map((id) => ({ id, publishedAt: `2026-12-31T${id}:05:00Z`, title: 'A', url: '', image: null, hits: 1 })),
        },
      ],
    });
    const counts = trend.outlets[0].counts;
    expect(counts).toEqual([1, 0, 1]);
    expect(values('cumulative', counts, [])).toEqual([1, 1, 2]);
    expect(values('share', counts, [2, 0, 1])).toEqual([50, null, 100]);
    expect(values('within', counts, [4, 2, 10])).toEqual([25, 0, 10]);
  });

  it('uses history before the first visible point, includes zeros, and weights shares by volume', () => {
    const counts = [0, 2, 1, 6];
    expect(values('count', counts, [], 2, 3)).toEqual([1, 3]);
    expect(values('count', counts, [], 2, 3, 'sum')).toEqual([3, 9]);
    expect(values('share', counts, [0, 2, 8, 20], 2, 3)).toEqual([30, 30]);
    expect(values('count', counts, [], 0, 3)).toEqual([null, null, 1, 3]);
    expect(values('cumulative', counts, [], 2)).toEqual([1, 7]);
  });
  it('joins 31 days plus 29 warm-up days without crossing the API limit or losing filters', async ({ onTestFinished }) => {
    const start = Date.parse('2026-09-04T00:00:00+08:00');
    let cursor = start;
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const params = new URL(String(url), 'https://example.org').searchParams;
      const since = params.get('since')!;
      const until = params.get('until')!;
      expect(params.get('tag')).toBe('跨年');
      expect(params.get('media')).toBe('udn');
      expect(Date.parse(since)).toBe(cursor);
      const n = (Date.parse(until) - cursor) / DAY;
      expect(n).toBeLessThanOrEqual(31);
      const outlets = cursor === start ? [] : [{ media: 'udn', camp: 'blue', counts: Array(n).fill(1) }];
      cursor = Date.parse(until);
      return Response.json({ facets: { trend: { since, until, unit: 'day', outlets } } });
    });
    onTestFinished(() => {
      request.mockRestore();
    });
    const rows = await readTrend({ start, end: start + 60 * DAY, step: DAY }, { tag: '跨年', media: 'udn' }, new AbortController().signal);
    expect(request).toHaveBeenCalledTimes(2);
    expect(rows[0].counts).toEqual([...Array(30).fill(0), ...Array(30).fill(1)]);
  });
  it('folds a one-day baseline into a single point and rejects an incomplete response', async ({ onTestFinished }) => {
    const since = '2026-12-30T16:00:00.000Z',
      until = '2026-12-31T16:00:00.000Z';
    const response = (n: number) =>
      Response.json({
        facets: { trend: { since, until, unit: 'hour', outlets: [{ media: 'udn', camp: 'blue', counts: Array(n).fill(1) }] } },
      });
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response(24)).mockResolvedValueOnce(response(23));
    onTestFinished(() => {
      request.mockRestore();
    });
    const run = () => readTrend({ start: Date.parse(since), end: Date.parse(until), step: DAY }, {}, new AbortController().signal);
    expect((await run())[0].counts).toEqual([24]);
    await expect(run()).rejects.toThrow('Incomplete trend');
  });
});
