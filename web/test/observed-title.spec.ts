import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ObservedTitle } from '../src/components/EventId';

function title(path: string, threadTags?: string[]) {
  const page = { path, title: '某家媒體的標題', threadTags };
  return load(renderToStaticMarkup(createElement(ObservedTitle, { page })))('body').text();
}

it('labels an unavailable event name instead of showing a bare number or a rotating headline', () => {
  for (const tags of [undefined, [], ['  ']]) expect(title('/eve/9/', tags)).toBe('事件名稱暫缺（#9）');
});

it('keeps the thread keywords for named events and the page title for other content', () => {
  expect(title('/eve/9/', ['颱風', '交通'])).toBe('事件 #9颱風、交通');
  expect(title('/article/9/')).toBe('某家媒體的標題');
});
