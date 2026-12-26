import { expect, it } from 'vitest';
import { distinctivePairParts } from '../../web/src/lib/headline-emphasis.mts';

const marks = (parts: Array<{ text: string; different: boolean }>) => parts.filter((p) => p.different).map((p) => p.text);
const pairs: Array<[string, string, string[]]> = [
  ['甲市長婚禮風波連環爆！網友見「兩名證人共通點」', '甲市長辭職懶人包》4天前市府還說「不會中斷」！', ['甲市長']],
  ['餐廳中毒案一審出爐！北市衛生局少做1件事', '首起邦克列酸中毒6死27傷！餐廳負責人、廚師等4人一審全輕判', ['餐廳']],
  ['快新聞／《順報》真的有星座了！林小明夢幻聯動王大師', '《順報》有星座了！林小明邀王大師操刀', ['林小明', '王大師', '順報']],
];

it('marks at most two whole phrases, at most a third of a headline, and keeps every character', () => {
  for (const [left, right, words] of pairs) {
    const parts = distinctivePairParts(left, right, words);
    [left, right].forEach((title, i) => {
      expect(parts[i].map((p) => p.text).join('')).toBe(title);
      const own = marks(parts[i]);
      expect(own.length).toBeLessThanOrEqual(2);
      expect(own.join('').length).toBeLessThanOrEqual(Math.max(4, title.length / 3));
      for (const mark of own) {
        expect([left, right][1 - i]).not.toContain(mark);
        expect(mark).toMatch(/^[\p{L}\p{N}].*[\p{L}\p{N}]$/u);
      }
    });
  }
});

it('never cuts a name or a list of figures in half', () => {
  const [, right] = distinctivePairParts(...pairs[1]);
  for (const mark of marks(right)) expect(mark).not.toMatch(/6死$/);
  const [left] = distinctivePairParts(...pairs[2]);
  for (const mark of marks(left)) expect(mark).not.toMatch(/王$|^大師/);
});

it('marks nothing when the headlines say the same', () => {
  const title = '總統府公布新人事案';
  expect(distinctivePairParts(title, title).flatMap(marks)).toEqual([]);
});

it('ignores punctuation, and leaves empty or very long titles whole', () => {
  expect(distinctivePairParts('相同標題！', '相同標題？').flatMap(marks)).toEqual([]);
  expect(distinctivePairParts('', '')).toEqual([[], []]);
  const long = '字𠮷'.repeat(400);
  expect(
    distinctivePairParts(long, '短標題')[0]
      .map((p) => p.text)
      .join(''),
  ).toBe(long);
});
