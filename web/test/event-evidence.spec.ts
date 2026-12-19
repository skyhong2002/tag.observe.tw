import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import EventEvidence, { EvidenceResults } from '../src/components/EventEvidence';
import type { Article, EvidenceResponse } from '../src/lib/evidence-types.mts';

const article: Article = {
  id: 1,
  title: '甲市公布預算',
  url: 'https://example.test/1',
  outlet: '範例新聞',
  publishedAt: '2026-12-19T15:37:00Z',
};
const topic = {
  id: 'one',
  title: '甲市公布明年度預算',
  hourAt: '2026-12-19T14:00:00Z',
  source: 'https://youtube.observe.tw/ai/hours?date=2026-12-19#hour-22',
  videos: [{ channel: '範例頻道', url: 'https://www.youtube.com/watch?v=123456789ab' }],
};
const match = { topic, reasons: ['同談預算'], uncertainties: ['地點推估'], articleIds: [1] };
const sample: EvidenceResponse = {
  groups: [
    { id: 'b', label: '乙市人事', articles: [{ ...article, id: 2, title: '乙市公布副市長名單' }], matches: [] },
    { id: 'a', label: '甲市預算', articles: [article], matches: [match] },
  ],
  unmatched: [{ ...article, id: 3, title: '其他新聞' }],
  dates: ['2026-12-19'],
  status: 'ok',
  stale: false,
  truncated: false,
};

function render(data: Partial<EvidenceResponse> = {}) {
  return load(renderToStaticMarkup(createElement(EvidenceResults, { data: { ...sample, ...data } })));
}

it('starts closed, with a real disclosure control and no request or third-party embed in the event HTML', () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  try {
    const $ = load(renderToStaticMarkup(createElement(EventEvidence, { threadId: 17 })));
    const button = $('#evidence h2 button[aria-expanded=false]');
    expect(button.text()).toContain('展開子事件');
    expect($(`#${button.attr('aria-controls')}[hidden]`)).toHaveLength(1);
    expect($('a, iframe, img')).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});

it('leads with a paired subevent and keeps news, AI topic hour, and video attribution distinct', () => {
  const $ = render();
  expect($('select option')).toHaveLength(3);
  expect($('nav button[aria-pressed=true]').text()).toContain('甲市預算');
  expect($('ol > li').first().text()).toContain('刊登於');
  expect($('ol > li').first().text()).toContain('23:37');
  const text = $('ol > li').last().text();
  expect(text).toContain('議題時段');
  expect(text).toContain('22 時');
  expect(text).toContain('影片發布時間未知');
  expect(text).toContain('同談預算');
  expect(text).toContain('地點推估');
  expect(text).toContain('範例頻道');
  expect($('details a').attr('href')).toBe(article.url);
  expect($('a[href^="https://www.youtube.com/"]').attr('href')).toBe(topic.videos[0].url);
  expect($('a[href*="ai/hours"]').attr('href')).toBe(topic.source);
  expect($('body').text()).toContain('先後順序不代表引用關係');
  expect($('body').text()).toContain('影片著作權屬原頻道');
});

it('flags repeated videos, limits initial rows, and reports incomplete data', () => {
  const $ = render({
    groups: [{ ...sample.groups[1], matches: Array.from({ length: 20 }, (_, i) => ({ ...match, topic: { ...topic, id: String(i) } })) }],
    status: 'partial',
    stale: true,
    truncated: true,
  });
  expect($('ol > li')).toHaveLength(12);
  expect($('body').text()).toContain('同一影片出現在多則議題');
  expect($('body').text()).toContain('最多納入');
  expect($('[role=status]').text()).toContain('可能不完整');
  expect($('[role=status]').text()).toContain('快取');
});

it.each([
  ['empty', '查無'],
  ['unavailable', '暫時無法'],
  ['ok', '沒有足夠線索'],
] as const)('keeps news available for %s', (status, message) => {
  const $ = render({ groups: [sample.groups[0]], status });
  expect($('[role=status]').text()).toContain(message);
  expect($('ol').text()).toContain('乙市公布副市長名單');
  expect($('a[href^="https://www.youtube.com/"]')).toHaveLength(0);
});

it('handles no reports or just an ungrouped headline without a usable URL', () => {
  expect(render({ groups: [], unmatched: [] })('[role=status]').text()).toContain('沒有可供比對的新聞');
  const $ = render({ groups: [], unmatched: [{ ...article, url: 'javascript:void(0)' }] });
  expect($('h3').text()).toContain('未歸入子事件');
  expect($('ol').text()).toContain(article.title);
  expect($('ol a')).toHaveLength(0);
});

it('only prints a video publication time from the video itself, even across Taipei midnight', () => {
  const timestamp = '2026-12-19T16:12:00.000Z';
  const withTime = { ...topic, videos: [{ ...topic.videos[0], publishedAt: timestamp }] };
  const $ = render({ groups: [{ ...sample.groups[1], matches: [{ ...match, topic: withTime }] }] });
  expect($('time[datetime="2026-12-19T14:00:00Z"]').text()).toContain('議題時段');
  expect($(`time[datetime="${timestamp}"]`).text()).toMatch(/影片發布於 .*12\/20 00:12/);
});
