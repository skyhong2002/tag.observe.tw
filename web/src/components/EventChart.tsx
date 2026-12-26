'use client';
import { type ComponentProps, lazy } from 'react';
import DeferredChart from './DeferredChart';

const Chart = lazy(() => import('./EventChartCanvas'));

export type { EventSeriesPoint } from './EventChartCanvas';
export default function EventChart(props: ComponentProps<typeof Chart>) {
  return (
    <DeferredChart
      className="h-[30.5rem] w-full sm:h-[31.5rem]"
      label={`事件主要標籤分數與${props.span === 'day' ? '每日' : '每小時'}報導篇數`}
    >
      <Chart {...props} />
    </DeferredChart>
  );
}
