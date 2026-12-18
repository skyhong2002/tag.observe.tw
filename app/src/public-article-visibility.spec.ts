import { describe, expect, it } from 'vitest';
import { hiddenArticleId, parseHiddenArticleIds } from './public-article-visibility.ts';

describe('public article visibility', () => {
  it('parses valid IDs and ignores malformed values', () => {
    expect([...parseHiddenArticleIds('160061304, 160061302 160107786 nope 0 9007199254740992')]).toEqual([160061304, 160061302, 160107786]);
  });

  it('matches only direct article API routes for configured IDs', () => {
    const hidden = parseHiddenArticleIds('160061304');
    expect(hiddenArticleId('/api/v1/articles/160061304/content', hidden)).toBe(160061304);
    expect(hiddenArticleId('/api/v1/articles/160061304/related?x=1', hidden)).toBe(160061304);
    expect(hiddenArticleId('/api/v1/articles/160061305/content', hidden)).toBeNull();
    expect(hiddenArticleId('/api/v1/articles?limit=50', hidden)).toBeNull();
    expect(hiddenArticleId('/article/160061304/', hidden)).toBeNull();
  });
});
