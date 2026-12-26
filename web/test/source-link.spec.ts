import { expect, it } from 'vitest';
import { tailLength, urlPieces } from '../src/components/SourceLink';

const kept = (url: string) => {
  const last = urlPieces(url).at(-1) ?? '';
  return last.slice(-tailLength(last));
};

it('keeps a short ending whole, so an article number never breaks', () => {
  expect(kept('https://example.com/news/story/125066/9875905')).toBe('9875905');
  expect(kept('https://example.com/realtime/示範標題')).toBe('示範標題');
});

it('lets a long ending wrap, counting Chinese characters as two', () => {
  expect(kept('https://example.com/a/abcdefghijklmnopqrstuvwxyz')).toHaveLength(6);
  expect(kept('https://example.com/living/20240306194522009952')).toHaveLength(6);
  expect(kept('https://example.com/realtime/示範標題示範標題示範標題示範標題示範標')).toHaveLength(6);
});
