import { expect, it } from 'vitest';
import type { CoverageArticle, CoverageOutlet } from '../src/lib/event-thread.mts';
import { evidenceWindow } from '../src/lib/evidence-window.mts';

function report(id: number, publishedAt = '2026-12-17T04:00:00Z', hits = 1): CoverageArticle {
  return { id, title: '報導', publishedAt, hits, image: null, description: '不要傳遞內文', url: 'https://news.example/' + id };
}
function outlet(...articles: CoverageArticle[]): CoverageOutlet {
  return { media: 'news', title: '新聞', icon: null, camp: 'other', articles };
}
it('uses Taipei dates across midnight and never adds a future day for a late story', () => {
  const late = report(1, '2026-12-17T15:59:59Z');
  const early = report(2, '2026-12-17T16:00:00Z');
  expect(evidenceWindow([outlet(late)], Date.parse(late.publishedAt)).dates).toEqual(['2026-12-17']);
  expect(evidenceWindow([outlet(late)], Date.parse('2026-12-18T12:00Z')).dates).toEqual(['2026-12-17', '2026-12-18']);
  expect(evidenceWindow([outlet(early)]).dates).toEqual(['2026-12-17', '2026-12-18']);
});
it('bounds long threads by tag hits and then time, preserving coverage and the best represented days', () => {
  const many = Array.from({ length: 301 }, (_, i) => report(i + 1));
  const news = outlet(...many, report(302, '2026-12-15T03:00Z', 5), report(303, '2026-12-16T04:00Z', 4), report(304, '2026-12-18T04:00Z'));
  const { dates, articles, truncated } = evidenceWindow([news]);
  expect(articles).toHaveLength(300);
  expect(articles.slice(0, 3).map((a) => a.id)).toEqual([302, 303, 304]);
  expect(dates).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
  expect(truncated).toBe(true);
  expect(news.articles[0].id).toBe(1);
});
it('drops unsafe links, duplicates, invalid times, summaries and unrelated fields', () => {
  const news = outlet(
    report(1),
    report(2, 'bad'),
    report(1),
    { ...report(3), url: 'javascript:alert(0)' },
    { ...report(4), url: 'https://user@example.org' },
  );
  expect(evidenceWindow([news]).articles).toEqual([
    { id: 1, title: '報導', publishedAt: report(1).publishedAt, outlet: '新聞', url: report(1).url },
  ]);
  expect(evidenceWindow([])).toEqual({ articles: [], dates: [], truncated: false });
});
