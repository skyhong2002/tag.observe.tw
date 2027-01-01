'use client';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef, useState } from 'react';
import { spreadLabels, trendTicks } from '@/lib/chart-labels.mts';
import { formatTrend } from '@/lib/media-trend.mts';
import MediaIcon from './MediaIcon';
import TrendStroke from './TrendStroke';

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

type Line = { media?: string; dash?: number[]; symbol: string; name: string; color: string; data: (number | null)[] };
export default function MediaTrendPlot({ lines, labels, ratio, dark }: { dark: boolean; lines: Line[]; labels: string[]; ratio: boolean }) {
  const labelWidth = lines[0]?.media ? 180 : 72;
  const ref = useRef<HTMLDivElement>(null);
  const [positions, setPositions] = useState<(number | null)[]>([]);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const chart = echarts.init(node);
    const draw = () => {
      chart.resize();
      const text = dark ? '#d4d4d8' : '#52525b';
      const gap = 22;
      const grid = { top: 20, bottom: 48, left: 50, right: 22 };
      // Keep all series in the legend when their end labels cannot fit in the plot.
      const crowded = (lines.length - 1) * gap > node.clientHeight - grid.top - grid.bottom;
      const showEnds = node.clientWidth > 540 && !crowded;
      if (showEnds) grid.right = labelWidth + 8;
      const ticks = trendTicks(labels.length, node.clientWidth - grid.left - grid.right, labels[0]?.includes(':'));
      chart.setOption(
        {
          animation: false,
          textStyle: { fontFamily: getComputedStyle(node).fontFamily, color: text },
          tooltip: {
            trigger: 'axis',
            confine: true,
            renderMode: crowded ? 'html' : 'richText',
            enterable: crowded,
            extraCssText: 'max-height:200px;max-width:100%;overflow:auto;overscroll-behavior:contain;',
            valueFormatter: (n: number | null) => formatTrend(n, ratio) + (ratio || n == null ? '' : ' 篇'),
          },
          grid,
          xAxis: {
            type: 'category',
            data: labels,
            boundaryGap: false,
            axisTick: { show: false },
            axisLabel: {
              color: text,
              interval: (index: number) => ticks.has(index),
              hideOverlap: true,
              formatter: (s: string) => s.replace(' ', '\n'),
            },
          },
          yAxis: {
            type: 'value',
            min: 0,
            minInterval: ratio || lines.some((l) => l.data.some((n) => n !== null && !Number.isInteger(n))) ? undefined : 1,
            max: ratio && lines.some((l) => l.data.some((n) => n !== null && n >= 80)) ? 100 : undefined,
            splitNumber: 4,
            axisLabel: { color: text, formatter: ratio ? '{value}%' : '{value}' },
            splitLine: { lineStyle: { color: dark ? '#35353b' : '#e4e4e7' } },
          },
          series: lines.map((line) => ({
            name: line.name,
            type: 'line',
            data: line.data,
            color: line.color,
            symbol: line.symbol,
            // A percentage between two missing denominators has no line segment.
            showSymbol: ratio || labels.length <= 24 || line.data.includes(null),
            showAllSymbol: true, // Keep markers independent of the label interval.
            symbolSize: labels.length > 24 ? 4 : 7,
            lineStyle: { width: 2.5, type: line.dash ?? 'solid' },
          })),
        },
        true,
      );
      // Keep the outlet marks in the DOM so they use the site's theme and fallback.
      const ends = lines.map((line) => {
        const last = line.data.at(-1);
        return showEnds && last != null ? chart.convertToPixel({ yAxisIndex: 0 }, last) : null;
      });
      const shift = spreadLabels(ends, gap, node.clientHeight - grid.bottom);
      setPositions(ends.map((y, i) => (y == null ? null : y + shift[i])));
    };
    const resize = new ResizeObserver(draw);
    resize.observe(node);
    draw();
    return () => {
      resize.disconnect();
      chart.dispose();
    };
  }, [lines, labels, ratio, labelWidth, dark]);
  return (
    <div className="relative isolate h-full">
      {/* The transparent canvas also draws the tooltip, which must cover the end labels. */}
      <div ref={ref} className="relative z-10 h-full w-full" />
      {lines.map(
        (line, i) =>
          positions[i] != null && (
            <div
              key={line.media ?? line.name}
              className="pointer-events-none absolute right-0 flex -translate-y-1/2 items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300"
              style={{ top: positions[i], width: labelWidth }}
            >
              <TrendStroke color={line.color} dash={line.dash} />
              {line.media && <MediaIcon media={line.media} title={line.name} size={16} />}
              <span className="truncate">{line.name}</span>
            </div>
          ),
      )}
    </div>
  );
}
