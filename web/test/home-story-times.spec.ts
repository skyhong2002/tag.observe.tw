import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import StoryTimes from '../src/app/_home/StoryTimes';

const first = '2026-11-01T16:00:00Z';
const latest = '2026-11-08T16:05:00Z';
const render = (props: Parameters<typeof StoryTimes>[0]) => load(renderToStaticMarkup(createElement(StoryTimes, props)));

it('distinguishes recent coverage from the first chart hour for continuing stories in Taipei time', () => {
  const $ = render({ first, last: latest, latest });
  expect($('body').text()).toMatch(/同標籤最新報導 .*11\/09 00:05.*延續事件，首次上榜 .*11\/02 00:00/);
  expect($('time').first().attr('datetime')).toBe(latest);
  expect($('time').last().attr('datetime')).toBe(first);
});

it('does not invent a publication date or duration for an old snapshot or a new event', () => {
  expect(render({ first, last: latest })('body').text()).toContain('延續事件');
  expect(render({ first, last: first, latest })('body').text()).not.toContain('延續');
  expect(render({ first })('body').text()).toMatch(/^· 首次上榜 /);
  expect(render({ latest })('body').text()).not.toContain('首次上榜');
  expect(render({ first, latest: first })('body').text()).not.toContain('延續');
  expect(render({})('body').text()).toBe('');
});
