import * as cheerio from 'cheerio';
import { expect, it } from 'vitest';

// GHSA-wp8c-jm64-5g84: parse5 <8.1.1 threw RangeError on two consecutive low
// surrogates, so one crawled page could abort cheerio.load for the whole job.
it('parses crawled HTML containing consecutive low surrogates', () => {
  const $ = cheerio.load('<p>a\uDC00\uDC00b</p>');
  expect($('p').text()).toHaveLength(4);
});
