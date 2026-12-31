'use client';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { formatTrend } from '@/lib/media-trend.mts';

echarts.use([LineChart, GridComponent, TooltipComponent, LabelLayout, CanvasRenderer]);

type Line = { symbol: string; name: string; color: string; data: (number | null)[] };
export default function MediaTrendPlot({ lines, labels, ratio }: { lines: Line[]; labels: string[]; ratio: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const chart = echarts.init(node);
    const draw = () => {
      chart.resize();
      const dark = document.documentElement.dataset.theme === 'dark';
      const text = dark ? '#d4d4d8' : '#52525b';
      const wide = node.clientWidth > 540;
      chart.setOption(
        {
          animation: false,
          textStyle: { fontFamily: getComputedStyle(node).fontFamily, color: text },
          tooltip: {
            trigger: 'axis',
            confine: true,
            renderMode: 'richText',
            valueFormatter: (n: number | null) => formatTrend(n, ratio) + (ratio || n == null ? '' : ' 篇'),
          },
          grid: { top: 20, bottom: 48, left: 50, right: wide ? 130 : 22 },
          xAxis: {
            type: 'category',
            data: labels,
            boundaryGap: false,
            axisTick: { show: false },
            axisLabel: { color: text, hideOverlap: true, formatter: (s: string) => s.replace(' ', '\n') },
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
            showAllSymbol: ratio || line.data.includes(null),
            symbolSize: labels.length > 24 ? 4 : 7,
            lineStyle: { width: 2.5 },
            endLabel: {
              show: wide && line.data.at(-1) != null,
              formatter: '{a}',
              width: 116,
              overflow: 'truncate',
              color: text,
              lineHeight: 18,
            },
            labelLayout: { moveOverlap: 'shiftY' },
          })),
        },
        true,
      );
    };
    const resize = new ResizeObserver(draw);
    resize.observe(node);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    draw();
    return () => {
      resize.disconnect();
      theme.disconnect();
      chart.dispose();
    };
  }, [lines, labels, ratio]);
  return <div ref={ref} className="h-64 w-full" />;
}
