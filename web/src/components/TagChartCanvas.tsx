'use client';
import { BarChart, LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useCallback, useEffect, useRef, useState } from 'react';
import { prependTagSeries, type TagSeries, trendRange } from '@/lib/tag-series-history.mts';
import { taipeiTime } from '@/lib/taipei-time';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, DataZoomComponent, CanvasRenderer]);

/** Top and height of the three panels: articles, rank, score. */
const TOPS = [48, 212, 312];
const HEIGHTS = [130, 62, 62];

export default function TagChart({ initial }: { initial: TagSeries }) {
  const [data, setData] = useState(initial);
  const [range, setRange] = useState(() => trendRange(0, initial.hours, initial.points.length));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const current = useRef(initial);
  const view = useRef(range);
  const fetching = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const loadEarlier = useCallback(
    async (reveal = false) => {
      const existing = current.current;
      if (fetching.current || !existing.hasMore) return;
      fetching.current = true;
      setLoading(true);
      setError(false);
      const abort = new AbortController();
      controller.current = abort;
      const timeout = setTimeout(() => abort.abort(), 12000);
      try {
        const params = new URLSearchParams({ category: existing.category, hours: String(initial.hours), until: existing.from });
        const response = await fetch(`/api/v1/tags/${encodeURIComponent(existing.tag)}/series?${params}`, { signal: abort.signal });
        if (!response.ok) throw new Error(`Trend history ${response.status}`);
        const older = (await response.json()) as TagSeries;
        const combined = prependTagSeries(existing, older);
        if (abort.signal.aborted) return;
        const start = view.current.start + older.points.length - (reveal ? initial.hours : 0);
        view.current = trendRange(start, initial.hours, combined.points.length);
        current.current = combined;
        setRange(view.current);
        setData(combined);
      } catch {
        if (!abort.signal.aborted || controller.current === abort) setError(true);
      } finally {
        clearTimeout(timeout);
        fetching.current = false;
        setLoading(false);
      }
    },
    [initial.hours],
  );

  const pan = useCallback(
    (start: number) => {
      const next = trendRange(start, initial.hours, current.current.points.length);
      chartRef.current?.dispatchAction({ type: 'dataZoom', startValue: next.start, endValue: next.end });
    },
    [initial.hours],
  );

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current);
    chartRef.current = chart;
    chart.on('datazoom', () => {
      const zoom = (chart.getOption().dataZoom as Array<{ startValue: number; endValue: number }>)[0];
      if (!zoom) return;
      view.current = trendRange(zoom.startValue, initial.hours, current.current.points.length);
      setRange(view.current);
      if (view.current.start <= 2) void loadEarlier();
    });
    const onWheel = (event: WheelEvent) => {
      if (!event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      const delta = event.deltaX || event.deltaY;
      const step = (delta / Math.max(1, chart.getWidth() - 80)) * initial.hours;
      pan(view.current.start + Math.sign(step) * Math.max(1, Math.abs(step)));
    };
    const el = ref.current;
    el.addEventListener('wheel', onWheel, { passive: false });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    setReady(true);
    // A spare window makes the first drag work without narrowing the selected period.
    void loadEarlier();
    return () => {
      controller.current?.abort();
      controller.current = null;
      observer.disconnect();
      el.removeEventListener('wheel', onWheel);
      chart.dispose();
      chartRef.current = null;
    };
  }, [initial.hours, loadEarlier, pan]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const points = data.points;
    const scope = `所有媒體 ${data.basis.media.length} 家`;
    const labels = points.map((p) => {
      const stamp = taipeiTime(p.t, true);
      return `${stamp.slice(5, 10)}\n${stamp.slice(11, 13)}:00`;
    });
    chart.setOption({
      animation: false,
      tooltip: { trigger: 'axis' },
      title: ['篇數（篇／小時）', `名次（${scope}；第 1 名在上）`, `24 小時分數（${scope}）`].map((text, i) => ({
        text,
        left: 0,
        top: TOPS[i] - 24,
        padding: 0,
        textStyle: { fontSize: 13, fontWeight: 500 },
      })),
      legend: { data: ['每小時篇數', '24 小時移動平均'], left: 0, top: 0, padding: 0, itemWidth: 18 },
      // One scale per panel: rank and score never share an axis with the article counts.
      grid: TOPS.map((top, i) => ({ left: 40, right: 12, top, height: HEIGHTS[i] })),
      xAxis: TOPS.map((_, i) => ({ type: 'category', gridIndex: i, data: labels, axisLabel: { show: i === 2, hideOverlap: true } })),
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: [0, 1, 2],
          startValue: view.current.start,
          endValue: view.current.end,
          rangeMode: ['value', 'value'],
          zoomLock: true,
          zoomOnMouseWheel: false,
          moveOnMouseWheel: false,
          zoomOnMouseMove: false,
        },
        {
          type: 'slider',
          xAxisIndex: [0, 1, 2],
          startValue: view.current.start,
          endValue: view.current.end,
          rangeMode: ['value', 'value'],
          zoomLock: true,
          brushSelect: false,
          showDataShadow: false,
          showDetail: false,
          height: 8,
          bottom: 8,
          borderColor: 'transparent',
          borderRadius: 4,
          backgroundColor: 'rgba(113,113,122,0.08)',
          fillerColor: 'rgba(113,113,122,0.24)',
          left: 40,
          right: 12,
          handleSize: 0,
          moveHandleSize: 0,
        },
      ],
      yAxis: [
        { type: 'value', gridIndex: 0, min: 0, splitNumber: 3 },
        // Rank reads top-down: #1 sits at the top of its panel.
        {
          type: 'value',
          gridIndex: 1,
          inverse: true,
          min: 1,
          max: Math.max(3, ...points.map((p) => p.rank ?? 1)),
          minInterval: 1,
          splitNumber: 2,
        },
        { type: 'value', gridIndex: 2, min: 0, splitNumber: 2 },
      ],
      series: [
        {
          name: '24 小時移動平均',
          type: 'line',
          smooth: false,
          symbol: 'none',
          data: points.map((p) => (p.average24h === null ? null : Number(p.average24h.toFixed(2)))),
          lineStyle: { width: 2, color: '#c2410c' },
          itemStyle: { color: '#c2410c' },
          areaStyle: { color: '#c2410c', opacity: 0.1 },
        },
        { name: '每小時篇數', type: 'bar', data: points.map((p) => p.hourlyCount), itemStyle: { color: '#a1a1aa', opacity: 0.6 } },
        {
          name: '名次',
          type: 'line',
          xAxisIndex: 1,
          yAxisIndex: 1,
          symbol: 'circle',
          symbolSize: 4,
          connectNulls: false,
          data: points.map((p) => p.rank),
          lineStyle: { color: '#71717a', width: 1.5 },
          itemStyle: { color: '#71717a' },
          tooltip: { valueFormatter: (v: unknown) => (v == null ? '未入榜' : `第 ${v} 名`) },
        },
        {
          name: '24 小時加權分數',
          type: 'line',
          xAxisIndex: 2,
          yAxisIndex: 2,
          symbol: 'none',
          data: points.map((p) => (p.score === null ? null : Number(p.score.toFixed(2)))),
          lineStyle: { color: '#71717a', width: 1.5 },
          itemStyle: { color: '#71717a' },
        },
      ],
    });
    const applyLabelColour = () => {
      if (!ref.current) return;
      const color = getComputedStyle(ref.current).color;
      chart.setOption({
        title: [0, 1, 2].map(() => ({ textStyle: { color } })),
        legend: { textStyle: { color }, inactiveColor: color, pageTextStyle: { color } },
        xAxis: [0, 1, 2].map(() => ({ axisLabel: { color }, nameTextStyle: { color } })),
        yAxis: [0, 1, 2].map(() => ({ axisLabel: { color }, nameTextStyle: { color } })),
      });
    };
    applyLabelColour();
    const themeObserver = new MutationObserver(applyLabelColour);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => themeObserver.disconnect();
  }, [data]);

  const label = (index: number) => {
    const point = data.points[index];
    if (!point) return '';
    return `${taipeiTime(point.t, true).slice(5, 13)}:00`;
  };
  const atLatest = range.end === data.points.length - 1;
  // Only where the missing hours would be: further right the dates and 更早 are back.
  const failed = error && range.start <= 2;
  return (
    <section
      aria-label={`#${data.tag} 報導趨勢時間軸`}
      aria-busy={loading}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Arrow keys pan the chart's time axis.
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const offset = {
          ArrowLeft: -Math.max(1, Math.floor(initial.hours / 4)),
          ArrowRight: Math.max(1, Math.floor(initial.hours / 4)),
          PageUp: -initial.hours,
          PageDown: initial.hours,
        }[event.key];
        if (offset !== undefined) {
          event.preventDefault();
          pan(view.current.start + offset);
        }
      }}
      className="focus-visible:outline-2 focus-visible:outline-brand-500"
    >
      {/* The chart is dragged with a finger, so what stands above it keeps one height through every state:
          on phones the dates have a line of their own, and a failed load takes their place. */}
      <div className="flex min-h-10 flex-wrap items-center gap-x-3 text-xs">
        <button
          type="button"
          disabled={!ready || loading || (!data.hasMore && range.start === 0)}
          onClick={() => (range.start > 0 ? pan(range.start - initial.hours) : void loadEarlier(true))}
          className="min-h-9 font-medium text-zinc-600 hover:text-brand-700 disabled:text-zinc-400 dark:text-zinc-300 dark:hover:text-brand-400"
        >
          {loading ? '載入中…' : failed ? '重試載入' : data.hasMore || range.start > 0 ? '← 更早' : '已到最早'}
        </button>
        <span
          role={failed ? 'status' : undefined}
          className={`h-5 truncate leading-5 tabular-nums max-sm:order-last max-sm:basis-full ${failed ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-600 dark:text-zinc-400'}`}
        >
          {failed ? '歷史資料載入失敗，請點「重試載入」。' : `${label(range.start)} — ${label(range.end)}`}
        </span>
        <button
          type="button"
          onClick={() => pan(data.points.length - initial.hours)}
          // Already there: nothing to go back to, so no button. Its place stays.
          className={`${!ready || atLatest ? 'invisible' : ''} ml-auto min-h-9 rounded-lg border border-zinc-300 px-3 font-medium text-zinc-700 hover:border-brand-700 hover:text-brand-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-brand-400`}
        >
          回到最新
        </button>
      </div>
      <div
        ref={ref}
        className="tag-trend-chart h-[27rem] w-full"
        role="img"
        aria-label="每小時新聞篇數與 24 小時移動平均、名次、24 小時分數"
      />
    </section>
  );
}
