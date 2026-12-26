'use client';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkAreaComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef, useState } from 'react';
import { spreadLabels } from '@/lib/chart-labels.mts';
import { dayWithWeekday, shortDay, taipeiDayKey, taipeiTime } from '@/lib/taipei-time';

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkAreaComponent,
  TitleComponent,
  LabelLayout,
  CanvasRenderer,
]);

export interface EventSeriesPoint {
  t: string;
  blue: number;
  green: number;
  other: number;
  tags: Record<string, { score: number | null; rank: number | null }> | null;
}
// Tag lines skip the blue/green hues, which belong to the camps in the bars.
const TAG_COLORS = {
  light: ['#c2410c', '#7c3aed', '#be185d', '#a16207', '#57534e', '#b91c1c'],
  dark: ['#fb923c', '#c4b5fd', '#f472b6', '#facc15', '#d6d3d1', '#f87171'],
};
// Each camp also has its own fill pattern, so the stacks read without colour.
const CAMPS = [
  {
    key: 'green',
    name: '偏綠',
    light: '#059669',
    dark: '#10b981',
    decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 5], rotation: Math.PI / 4 },
  },
  { key: 'other', name: '其他', light: '#52525b', dark: '#52525b', decal: { symbol: 'none' } },
  {
    key: 'blue',
    name: '偏藍',
    light: '#2563eb',
    dark: '#3b82f6',
    decal: {
      symbol: 'circle',
      symbolSize: 0.7,
      dashArrayX: [
        [6, 6],
        [0, 6, 6, 0],
      ],
      dashArrayY: [6, 0],
    },
  },
] as const;
const clip = (tag: string, n: number) => (tag.length > n ? `${tag.slice(0, n)}…` : tag);

const label = (iso: string, span: 'day' | 'hour' = 'hour') => {
  const day = taipeiDayKey(iso);
  return span === 'day' ? dayWithWeekday(day) : `${shortDay(day)} ${taipeiTime(iso).slice(-5, -3)}:00`;
};
/** Start of the Taipei day holding `ms`. */
const dayStart = (ms: number) => Math.floor((ms + 8 * 3600e3) / 864e5) * 864e5 - 8 * 3600e3;

function useDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.dataset.theme === 'dark');
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

export default function EventChart({
  points,
  tags,
  active,
  ranks,
  span = 'hour',
}: {
  points: EventSeriesPoint[];
  /** One point per hour, or per Taipei day (points already summed by day). */
  span?: 'day' | 'hour';
  tags: string[];
  /** The event's own span, shaded on both panels. */
  active: { from: string; to: string };
  /** Event-table rank per point (same order as `points`); null off the table. */
  ranks?: Array<number | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dark = useDark();
  useEffect(() => {
    const element = ref.current;
    return () => {
      if (element) echarts.getInstanceByDom(element)?.dispose();
    };
  }, []);
  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.getInstanceByDom(ref.current) ?? echarts.init(ref.current);
    const width = ref.current.clientWidth;
    const ink = dark ? '#d4d4d8' : '#52525b',
      grid = dark ? '#27272a' : '#f4f4f5';
    const fmt = (iso: string) => label(iso, span);
    const labels = points.map((p) => fmt(p.t));
    const rankData = ranks ?? points.map(() => null);
    const hasRank = rankData.some((r) => r !== null);
    const rankColor = dark ? '#fafafa' : '#18181b';
    // The axis stops at the last complete hour, so a thread still on the table
    // ends past it; ECharts misplaces an area whose edge is not a category.
    // Clamp both edges onto the axis, and drop the band if it falls outside.
    const first = Date.parse(points[0]?.t ?? ''),
      last = Date.parse(points.at(-1)?.t ?? '');
    // By day, the band covers the days the event touched.
    const edge = (ms: number) => (span === 'day' ? dayStart(ms) : ms);
    const from = Math.max(edge(Date.parse(active.from)), first),
      to = Math.min(edge(Date.parse(active.to)), last);
    const band = from <= to ? [[{ xAxis: fmt(new Date(from).toISOString()) }, { xAxis: fmt(new Date(to).toISOString()) }]] : [];
    const markArea = { silent: true, itemStyle: { color: dark ? 'rgba(250,250,250,0.06)' : 'rgba(24,24,27,0.05)' }, data: band };
    // Three panels on one time axis, each with its own single scale: what the
    // tags scored, where the event stood, how much was written.
    const panels = hasRank ? (['score', 'rank', 'count'] as const) : (['score', 'count'] as const);
    const narrow = width < 600;
    const heights = { score: narrow ? 170 : 180, rank: 70, count: narrow ? 110 : 120 };
    const HEAD = 34;
    let y = 0;
    const tops = panels.map((panel) => {
      const top = y + HEAD;
      y = top + heights[panel];
      return top;
    });
    const at = (panel: 'score' | 'rank' | 'count') => (panels as readonly string[]).indexOf(panel);
    const last2 = panels.length - 1;
    const axis = (i: number) => ({
      type: 'category',
      gridIndex: i,
      data: labels,
      boundaryGap: true,
      axisLine: { lineStyle: { color: grid } },
      axisTick: { show: false },
      axisLabel: {
        show: i === last2,
        color: ink,
        hideOverlap: true,
        interval: Math.max(0, Math.ceil(points.length / Math.max(2, Math.min(8, Math.floor(width / 80)))) - 1),
      },
    });
    const yAxis = (i: number) => ({
      type: 'value',
      gridIndex: i,
      min: 0,
      splitNumber: 3,
      axisLabel: { color: ink },
      splitLine: { lineStyle: { color: grid } },
      minInterval: 1,
    });
    // Every tag line is named at its own end, so no legend has to be matched by colour.
    const letters = narrow ? 5 : 10;
    const names = tags.map((t) => clip(t, letters));
    const textWidth = (t: string) => [...t].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 12 : 7.5), 0);
    const right = Math.ceil(12 + Math.max(24, ...names.map(textWidth)));
    // The score axis is set here rather than left to ECharts, so where each line ends is known and the
    // names beside the ends can be moved apart: 16 px each, in the order the lines finish.
    const scores = tags.flatMap((tag) => points.map((p) => p.tags?.[tag]?.score ?? 0));
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => s * 4 >= Math.max(1, ...scores)) ?? 1000;
    const scoreMax = Math.max(step, Math.ceil(Math.max(1, ...scores) / step) * step);
    const nameShift = spreadLabels(
      tags.map((tag) => {
        const score = points.findLast((p) => p.tags?.[tag]?.score != null)?.tags?.[tag]?.score;
        return score == null ? null : heights.score * (1 - score / scoreMax);
      }),
      16,
      heights.score,
    );
    const colors = TAG_COLORS[dark ? 'dark' : 'light'];
    const rankWord = span === 'day' ? '當天最高名次' : '名次';
    const title = (panel: 'score' | 'rank' | 'count') =>
      panel === 'score'
        ? '主要標籤的分數（愈高愈熱）'
        : panel === 'rank'
          ? `事件表${rankWord}（第 1 名在最上面）`
          : `報導篇數（${span === 'day' ? '每日' : '每小時'}）`;
    chart.setOption({
      animation: false,
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (items: Array<{ seriesName: string; value: number; marker: string; dataIndex: number; seriesIndex: number }>) => {
          const p = points[items[0]?.dataIndex ?? 0];
          const lines = items.map((it) => {
            if (it.seriesName === '事件表名次')
              return `${it.marker}事件表${span === 'day' ? '當天最高' : ''}名次　${it.value == null ? '未上榜' : `第 ${it.value} 名`}`;
            const rank = it.seriesIndex < tags.length ? p.tags?.[it.seriesName]?.rank : null;
            return `${it.marker}${it.seriesName}　${it.value}${rank ? `（第 ${rank} 名）` : ''}`;
          });
          return [fmt(p.t), ...lines].join('<br/>');
        },
      },
      title: panels.map((panel, i) => ({
        text: title(panel),
        left: 0,
        top: tops[i] - 26,
        padding: 0,
        textStyle: { color: ink, fontSize: 13, fontWeight: 500 },
      })),
      legend: {
        type: 'plain',
        data: CAMPS.map((c) => c.name),
        top: tops[at('count')] - 28,
        right: 0,
        padding: 0,
        itemWidth: 18,
        itemGap: 8,
        textStyle: { color: ink, fontSize: 13 },
        inactiveColor: ink,
      },
      grid: panels.map((panel, i) => ({ left: 44, right, top: tops[i], height: heights[panel] })),
      xAxis: panels.map((_, i) => axis(i)),
      yAxis: panels.map((panel, i) =>
        panel === 'rank'
          ? {
              ...yAxis(i),
              inverse: true,
              min: 1,
              max: Math.max(5, ...rankData.filter((r): r is number => r !== null)),
            }
          : panel === 'score'
            ? { ...yAxis(i), max: scoreMax, interval: step }
            : yAxis(i),
      ),
      series: [
        ...tags.map((tag, i) => ({
          name: tag,
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          symbol: 'none',
          lineStyle: { width: 2, type: ['solid', 'dashed', 'dotted'][i % 3] },
          color: colors[i % colors.length],
          data: points.map((p) => p.tags?.[tag]?.score ?? null),
          endLabel: {
            show: true,
            formatter: names[i],
            color: colors[i % colors.length],
            fontSize: 12,
            fontWeight: 600,
            distance: 6,
            offset: [0, nameShift[i]],
          },
          markArea: i === 0 ? markArea : undefined,
        })),
        ...(hasRank
          ? [
              {
                name: '事件表名次',
                type: 'line',
                xAxisIndex: at('rank'),
                yAxisIndex: at('rank'),
                symbol: 'circle',
                symbolSize: span === 'day' ? 7 : 4,
                label: { show: span === 'day', formatter: '{c}', position: 'top', color: rankColor, fontSize: 12 },
                connectNulls: false,
                lineStyle: { width: 1.5, color: rankColor },
                itemStyle: { color: rankColor },
                color: rankColor,
                data: rankData,
              },
            ]
          : []),
        ...CAMPS.map((c, i) => ({
          name: c.name,
          type: 'bar',
          stack: 'camp',
          xAxisIndex: at('count'),
          yAxisIndex: at('count'),
          barMaxWidth: span === 'day' ? 40 : 14,
          color: dark ? c.dark : c.light,
          itemStyle: { borderColor: dark ? '#18181b' : '#ffffff', borderWidth: 1, decal: { color: 'rgba(255,255,255,0.45)', ...c.decal } },
          data: points.map((p) => p[c.key]),
          markArea: i === 0 ? markArea : undefined,
        })),
      ],
    });
    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [points, tags, active, dark, ranks, span]);
  return (
    <div
      ref={ref}
      className="h-[30.5rem] w-full sm:h-[31.5rem]"
      role="img"
      aria-label={`事件主要標籤分數與${span === 'day' ? '每日' : '每小時'}報導篇數`}
    />
  );
}
