import { drizzle } from 'drizzle-orm/mysql-proxy';
import { describe, expect, it } from 'vitest';
import type { Db } from '../db/client.ts';
import { fallbackTitle, pageKind, siteObservation } from './site-observation.ts';

describe('observed page names', () => {
  it('names pages whose GA title is only the site name from their path', () => {
    expect(fallbackTitle('/article/')).toBe('最新文章');
    expect(fallbackTitle('/tag/蔣萬安/')).toBe('蔣萬安新聞與趨勢');
    expect(fallbackTitle('/journalist/方承業/')).toBe('方承業 的報導');
    expect(fallbackTitle('/article/42/', new Map([[42, '某篇報導']]))).toBe('某篇報導');
    expect(fallbackTitle('/eve/914/')).toBe('事件 #914');
    expect(fallbackTitle('/eve/914/', new Map([[914, '文章']]), new Map([[914, '事件代表標題']]))).toBe('事件代表標題');
    expect(fallbackTitle('/unknown/path/')).toBe('/unknown/path/');
    expect(pageKind('/tag/蔣萬安/')).toBe('tag');
  });

  it('looks up missing event titles in one batch, reusing headlines and tag fallbacks for the content list', async () => {
    const batches: number[][] = [];
    const db = drizzle(async (query, params) => {
      if (query.includes('MIN(CASE')) return { rows: [[null, '2026-11-01']] };
      if (query.includes('GROUP_CONCAT'))
        return {
          rows: [
            ['/eve/914/', 8, null],
            ['/eve/915/', 6, '事件 #915'],
            ['/eve/916/', 4, '已記錄的標題'],
          ],
        };
      if (query.includes('event_threads')) {
        batches.push(params);
        return {
          rows: [
            [914, ['關鍵字'], '代表新聞標題'],
            [915, ['台北', '天氣'], null],
          ],
        };
      }
      return { rows: [] };
    });
    const result = await siteObservation(db as unknown as Db, 7, new Date('2026-11-01T01:00:00Z'));
    expect(batches).toEqual([[914, 915]]);
    expect(result.pages.map((row) => row.title)).toEqual(['代表新聞標題', '台北、天氣', '已記錄的標題']);
    expect(result.content).toEqual(result.pages);
  });
});
