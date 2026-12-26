import { describe, expect, it } from 'vitest';
import type { MediaInfo } from '../src/lib/api';
import { resolveSource } from '../src/lib/article-source';

const media = {
  cna: { title: '中央社' },
  cti: { title: '中天新聞網' },
  udn: { title: '聯合新聞網' },
  udnmoney: { title: '經濟日報' },
} as unknown as MediaInfo;
const code = (typed: string) => resolveSource(typed, media)?.media;

describe('the source field of the advanced query', () => {
  it('takes a code, a name or an alias', () => {
    expect(code('cna')).toBe('cna');
    expect(code('中央社')).toBe('cna');
    expect(code(' 中央通訊社 ')).toBe('cna');
  });
  it('knows sources that are cited but not collected here', () => {
    for (const [name, id] of [
      ['彭博社', 'bloomberg'],
      ['Bloomberg', 'bloomberg'],
    ])
      expect(code(name)).toBe(id);
    expect(resolveSource('bloomberg', media)).toEqual({ media: 'bloomberg', name: '彭博社' });
  });
  it('prefers the code citations are filed under when two outlets share a name', () => {
    expect(code('中天新聞網')).toBe('ctitv');
    expect(code('cti')).toBe('cti');
  });
  it('says so when it cannot tell, and lets an unknown code through', () => {
    expect(code('不存在的媒體')).toBeUndefined();
    expect(code('')).toBeUndefined();
    expect(code('some-old-code')).toBe('some-old-code');
  });
});
