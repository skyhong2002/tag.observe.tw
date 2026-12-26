import { expect, it } from 'vitest';
import type { BylineSummary } from '../src/journalists/credit-entities.ts';
import { bylineParams, sortBylines } from '../src/v1/bylines.ts';

const row = (name: string, articles: number, outlets: Array<[string, number]>) =>
  ({ key: name, name, articles, outlets: outlets.map(([media, count]) => ({ media, name: media, count })) }) as unknown as BylineSummary;
const rows = [
  row('乙', 9, [
    ['b', 8],
    ['a', 1],
  ]),
  row('甲', 5, [['a', 5]]),
  row('丙', 5, [['c', 5]]),
];
const names = (list: BylineSummary[]) => list.map((r) => r.name).join('');

it('sorts every matching byline, by its count at the chosen outlet when there is one', () => {
  expect(names(sortBylines(rows, 'articles', 'desc'))).toBe('乙甲丙');
  expect(names(sortBylines(rows, 'articles', 'asc'))).toBe('甲丙乙');
  expect(names(sortBylines(rows, 'articles', 'desc', 'a')).startsWith('甲乙')).toBe(true);
  expect(names(sortBylines(rows, 'outlet', 'asc'))).toBe('甲乙丙');
  expect(names(rows)).toBe('乙甲丙');
});

it('defaults to the most articles first and refuses unknown orders', () => {
  expect(bylineParams({})).toMatchObject({ sort: 'articles', dir: 'desc' });
  expect(bylineParams({ sort: 'name' })).toMatchObject({ sort: 'name', dir: 'asc' });
  expect(bylineParams({ media: 'a' })?.sortMedia).toBeUndefined();
  expect(bylineParams({ media: 'a', sort: 'articles' })?.sortMedia).toBe('a');
  expect(bylineParams({ sort: 'latest' })).toBeNull();
  expect(bylineParams({ dir: 'up' })).toBeNull();
});
