import { describe, expect, it } from 'vitest';
import { comparison, eventTrend, totals, values } from '../src/lib/media-trend.mts';

describe('media comparisons', () => {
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
});
