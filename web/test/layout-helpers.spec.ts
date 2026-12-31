import { expect, it } from 'vitest';
import { eachInTurn } from '../src/lib/batch.mts';
import { spreadLabels, trendTicks } from '../src/lib/chart-labels.mts';
import { edgeCrossings, routeEdge } from '../src/lib/graph-edge-route.mts';
import { matchRanges, partRanges, phraseChunks } from '../src/lib/phrases.mts';

const headlines: Array<[string, string[], string[]]> = [
  // headline, its tags, what may never be cut
  ['影／黃仁勳辭職川普首發聲！嘆「這真是太可怕了」', ['黃仁勳'], ['黃仁勳', '川普', '發聲！', '「這']],
  ['抽中一張賺近9萬元！這大廠6年營收暴增近1.8倍　申購日期全曝光', [], ['9萬元！', '6年', '1.8倍　']],
  ['「黃仁勳溢價」將逐步消退 法人評估對台股供應鏈影響', ['黃仁勳'], ['「黃仁勳', '消退 ', '台股']],
  ['黃仁勳閃辭輝達！下一步去哪？　馬斯克重磅表態', [], ['輝達！', '馬斯克']],
  ['頂級安全主管年薪破400萬美元', [], ['400萬美元']],
];

it('cuts a headline only between words, and never between a number and its unit', () => {
  for (const [text, tags, whole] of headlines) {
    const chunks = phraseChunks(text, tags);
    expect(chunks.join('')).toBe(text);
    for (const part of whole)
      expect(
        chunks.some((c) => c.includes(part)),
        `${part} in ${chunks.join('|')}`,
      ).toBe(true);
    // No line starts with a space or closing punctuation, or ends with an opening bracket.
    for (const chunk of chunks) expect(chunk).not.toMatch(/^[\s！？，、。」』）]|[「『（]$/u);
  }
});

it('marks search matches and one-sided words by their place in the text', () => {
  expect(matchRanges('NVIDIA 與 nvidia', 'nvidia')).toEqual([
    { start: 0, end: 6 },
    { start: 9, end: 15 },
  ]);
  expect(matchRanges('標題', '')).toEqual([]);
  expect(
    partRanges([
      { text: '甲乙', different: false },
      { text: '丙', different: true },
    ]),
  ).toEqual([{ start: 2, end: 3 }]);
});

it('keeps the names beside a chart apart and on the panel', () => {
  const at = [100, 102, 110, null, 30];
  const to = spreadLabels(at, 16, 120).map((shift, i) => (at[i] ?? 0) + shift);
  const heights = [to[4], to[0], to[1], to[2]];
  for (let i = 1; i < heights.length; i++) expect(heights[i] - heights[i - 1]).toBeGreaterThanOrEqual(16);
  expect(Math.max(...heights)).toBeLessThanOrEqual(120);
  expect(spreadLabels([10, null, 60], 16, 120)).toEqual([0, 0, 0]);
});

it('spaces trend labels by plot width while keeping the first and last time', () => {
  expect([...trendTicks(31, 840, false)]).toEqual([0, 5, 10, 15, 20, 25, 30]);
  expect([...trendTicks(31, 240, false)]).toEqual([0, 10, 20, 30]);
  expect([...trendTicks(72, 840, true)]).toEqual([0, 12, 24, 36, 48, 60, 71]);
  expect([...trendTicks(72, 240, true)]).toEqual([0, 24, 48, 71]);
  expect([...trendTicks(7, 840, false)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect([...trendTicks(1, 240, false)]).toEqual([0]);
  expect([...trendTicks(0, 240, false)]).toEqual([]);
});

it('leads a connection round an outlet that stands in its way', () => {
  const a = { id: 'a', x: 50, y: 200 };
  const b = { id: 'b', x: 650, y: 200 };
  const between = [{ id: 'c', x: 350, y: 200, radius: 30 }];
  const frame = { width: 700, height: 400 };
  const curveness = routeEdge(a, b, 0.04, between, frame);
  expect(edgeCrossings(a, b, 0.04, between)).toBeGreaterThan(0);
  expect(edgeCrossings(a, b, curveness, between)).toBe(0);
  expect(routeEdge(a, b, 0.04, [], frame)).toBe(0.04);
});

it('works through chosen rows one at a time and names the ones that were refused', async () => {
  let open = 0;
  const steps: number[] = [];
  const failed = await eachInTurn(
    [1, 2, 3].map((id) => ({ id, name: `#${id}` })),
    async ({ id }) => {
      expect(++open).toBe(1);
      await Promise.resolve();
      open--;
      if (id === 2) throw new Error('這筆已經處理過');
    },
    (done) => steps.push(done),
  );
  expect(steps).toEqual([0, 1, 2]);
  expect(failed).toEqual([{ id: 2, name: '#2', message: '這筆已經處理過' }]);
});
