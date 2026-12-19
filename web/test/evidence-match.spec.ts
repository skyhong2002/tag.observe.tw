import { expect, it } from 'vitest';
import { matchEvidence } from '../src/lib/evidence-match.mts';
import type { Article, Topic } from '../src/lib/evidence-types.mts';

const hour = '2026-12-19T22:00:00+08:00';
function article(id: number, title: string, publishedAt = hour): Article {
  return { id, title, publishedAt, url: `https://example.test/${id}`, outlet: '測試報' };
}
function topic(title: string, hourAt = hour): Topic {
  return { id: title, title, hourAt, videos: [], source: 'https://youtube.observe.tw/ai/hours' };
}

it('keeps city cabinets separate, while a comparison can support both without merging them', () => {
  const taipei = article(1, '臺北市府公布首波小內閣，向新北借將');
  const newTaipei = article(2, '新北市小內閣公布首波人事');
  const both = article(3, '雙北首波小內閣比較');
  const elsewhere = article(4, '屏東小內閣名單');
  const local = topic('北市小內閣教育局長換人');
  const regional = topic('新北公布小內閣名單');
  const comparison = topic('雙北比較小內閣名單');
  const result = matchEvidence([taipei, newTaipei, both, elsewhere], [local, regional, comparison]);
  const group = (item: Article) => result.groups.find((g) => g.articles.includes(item));
  expect(group(taipei)?.articles).toEqual([taipei]);
  expect(group(newTaipei)?.articles).toEqual([newTaipei]);
  expect(group(both)?.articles).toEqual([both]);
  expect(group(taipei)?.matches.map((m) => m.topic)).toEqual([local, comparison]);
  expect(group(newTaipei)?.matches.map((m) => m.topic)).toEqual([regional, comparison]);
  expect(group(both)?.matches.map((m) => m.topic)).toEqual([comparison]);
  expect(group(taipei)?.matches[1].uncertainties.join()).toContain('多地');
  expect(result.unmatched).toEqual([elsewhere]);
});

it('infers the place cautiously, flags it, and only links consistent portfolios', () => {
  const local = [
    article(1, '陳明文公布基隆市小內閣'),
    article(2, '基隆小內閣洗牌，陳明文任命教育局長'),
    article(3, '陳明文小內閣撤換交通局長'),
  ];
  const result = matchEvidence(local, [topic('基隆小內閣交通局長換人')]);
  const match = result.groups[0].matches[0];
  expect(match.articleIds[0]).toBe(3);
  expect(match.articleIds).not.toContain(2);
  expect(match.uncertainties.join()).toContain('推估');
  expect(match.reasons.join()).toContain('交通局長');
});

it('accepts a rephrased action across local midnight and keeps the original timestamps', () => {
  const a = Object.freeze(article(1, '永安艦失火，官兵疏散', '2026-12-19T23:49:12+08:00'));
  const b = Object.freeze({ ...topic('永安艦傳火警', '2026-12-19T16:00:00Z'), videos: [{ url: 'https://example.test/clip' }] });
  const result = matchEvidence([a], [b]);
  const m = result.groups[0].matches[0];
  expect(m.topic).toBe(b);
  expect(m.topic.videos[0]).not.toHaveProperty('publishedAt');
  expect(m.articleIds).toEqual([1]);
  expect(m.reasons.join()).toContain('起火');
  expect(m.reasons.join()).toContain('永安艦');
});

it('retains news groups without any source data, and does not duplicate reports', () => {
  const a = article(1, '北風集團宣布台中晶圓廠擴廠');
  const b = article(2, '台中晶圓廠擴廠，北風集團籌資');
  const c = article(3, '台中立委補選');
  const result = matchEvidence([a, b, c], []);
  expect(result.groups).toHaveLength(1);
  expect(result.groups[0].articles).toEqual([a, b]);
  expect(result.groups[0].matches).toEqual([]);
  expect(result.unmatched).toEqual([c]);
});

it.each([
  ['TSMC宣布投資日本熊本', '台積電將在日本設廠'],
  ['民主進步黨公布補選提名辦法', '民進黨已確認補選規則'],
  ['立法院通過普發現金一萬元', '普發現金1萬元完成三讀'],
])('supports aliases and paraphrases in %s', (a, b) => {
  expect(matchEvidence([article(1, a)], [topic(b)]).groups[0].matches).toHaveLength(1);
});

it.each([
  ['新北小內閣名單出爐', '北市小內閣名單出爐'],
  ['蔣萬安公布小內閣', '蔣萬安會見政黨代表商討合作'],
  ['高雄青年局長卸任', '高雄副市長任命人選出爐'],
  ['台北小內閣公布首波名單', '小內閣公布首波名單'],
  ['中國預告下一次載人登月任務', '美國啟動載人登月任務'],
  ['台積電董事長張明正訪問日本', '台積電董事長張明正宣布投資日本'],
  ['輝達執行長黃明哲請辭', '輝達執行長黃明哲罹病'],
  ['陳明文為國民黨候選人輔選', '民進黨提名陳明文'],
  ['總預算普發現金11萬元三讀', '普發現金1萬元三讀'],
  ['達新公司起火', '達新公司罷工'],
  ['宜蘭商場發生火災', '宜蘭民宅發生火災'],
  ['台積電董事長拜訪輝達', '台積電董事長拜訪微軟'],
  ['教育部長王明明出席公益活動', '教育部長王明明將接受採訪'],
  ['國民黨公布高雄市長選舉人選', '民進黨公布高雄市長選舉人選'],
  ['北市小內閣決議調整敬老金', '北市小內閣首波人事'],
  ['澎湖起火', '澎湖火警'],
  ['行政院長表示最新消息', '行政院長說明最新消息'],
  ['台北某高中口角衝突', '台北高中棒球奪冠'],
])('rejects accidental overlap in %s and %s', (a, b) => {
  const item = article(1, a);
  expect(matchEvidence([item], [topic(b)])).toEqual({ groups: [], unmatched: [item] });
});

it.each(['2026-12-18T13:59:59Z', '2026-12-20T14:00:01Z', ''])('rejects stale or invalid topic hours %s', (time) => {
  const a = article(1, '永安艦失火');
  expect(matchEvidence([a], [topic(a.title, time)]).unmatched).toEqual([a]);
});

it('does not bridge country-specific stories through an unlocated headline', () => {
  const us = article(1, '美國公布載人登月太空船設計');
  const cn = article(2, '中國公布載人登月太空船設計');
  const generic = article(3, '載人登月太空船設計曝光');
  const { groups } = matchEvidence([generic, us, cn], [topic('中國公布載人登月太空船設計'), topic('美國公布載人登月太空船設計')]);
  expect(groups).toHaveLength(2);
  for (const group of groups) {
    expect(group.matches).toHaveLength(1);
    expect(group.articles[0].title).toBe(group.matches[0].topic.title);
  }
});

it.each([' - 台北郵報 | The Taipei Post', ' - 臺灣郵報', ' - PChome Online 新聞', ' - 政治新聞 - PChome Online 新聞'])(
  'ignores the publisher credit %s as geographic or lexical evidence',
  (suffix) => {
    const stories = [article(1, '棒球員揮出全壘打' + suffix), article(2, '豪雨造成山區道路中斷' + suffix)];
    expect(matchEvidence(stories, []).groups).toHaveLength(0);
    const a = article(3, '新北小內閣出爐' + suffix);
    const result = matchEvidence([a], [topic('台北市公布小內閣'), topic('新北公布小內閣')]);
    expect(result.groups[0].matches.map((m) => m.topic.title)).toEqual(['新北公布小內閣']);
    expect(result.groups[0].label).not.toContain('台北');
  },
);

it.each([
  ['南港集團董事長請辭', '南港集團董事長辭職'],
  ['日本銀行調升利率', '日銀升息'],
  ['立院通過普發現金三萬元', '普發3萬完成三讀'],
  ['星海號船身歪斜', '星海號船身傾斜觸礁'],
])('identifies equivalent wording in %s and %s', (a, b) => {
  expect(matchEvidence([article(1, a)], [topic(b)]).groups[0]?.matches).toHaveLength(1);
});

it.each([
  ['日銀升息半碼', '央行升息半碼'],
  ['中央銀行升息半碼', '中央銀行降息半碼'],
  ['首都公司發表新作', '星海集團發表新作'],
  ['立院表決普發現金2萬元', '立院表決普發現金12萬元'],
])('does not rely on a generic action or conflicting amounts in %s and %s', (a, b) => {
  expect(matchEvidence([article(1, a)], [topic(b)]).groups).toHaveLength(0);
});

it('separates 竹北市 from 台北市 and does not locate 越南投資 in 南投', () => {
  const a = article(1, '竹北市高鐵站附近大樓火警 消防出動');
  const taipei = topic('台北市大樓火警 消防出動');
  const hsinchu = topic('新竹縣竹北大樓火警 消防出動');
  const result = matchEvidence([a], [taipei, hsinchu]);
  expect(result.groups[0].matches.map((m) => m.topic)).toEqual([hsinchu]);
  const vietnam = '台商赴越南投資設廠';
  expect(matchEvidence([article(2, vietnam)], [topic(vietnam)]).groups[0].matches[0].reasons.join()).not.toContain('同提南投');
});
it('explains both cities in a genuine comparison', () => {
  const result = matchEvidence([article(1, '雙北小內閣比一比')], [topic('雙北小內閣名單')]);
  expect(result.groups[0].matches[0].reasons.join()).toContain('台北、新北');
});

it.each(['河南投資案 台商關注', '雲南投資案 台商關注', '海南投資案 台商關注', '華南投信投資布局'])(
  'does not invent a Nantou location across the word boundary in %s',
  (title) => {
    const { groups } = matchEvidence([article(1, title)], [topic(title)]);
    expect(groups[0].matches[0].reasons.join()).not.toContain('同提南投');
  },
);

it('preserves real Nantou locations and the North District of Hsinchu', () => {
  const local = (title: string) => matchEvidence([article(1, title)], [topic(title)]).groups[0].matches[0].reasons.join();
  expect(local('南投資源回收廠火警')).toContain('同提南投');
  expect(local('新竹北區大樓火警')).not.toContain('竹北區');
  expect(local('新竹北區大樓火警')).toContain('同提新竹');
});
