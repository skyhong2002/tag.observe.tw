'use client';
import { type ComponentProps, lazy } from 'react';
import DeferredChart from './DeferredChart';

const Chart = lazy(() => import('./TagChartCanvas'));
export default function TagChart(props: ComponentProps<typeof Chart>) {
  // The controls and the 27rem canvas of TagChartCanvas: two lines on phones, one line above them, with 44 px buttons unless a mouse is used on a wide screen.
  return (
    <DeferredChart
      className="min-h-[31rem] w-full sm:min-h-[29.75rem] lg:pointer-fine:min-h-[29.5rem]"
      label="每小時新聞篇數與 24 小時移動平均、名次、分數"
    >
      <Chart {...props} />
    </DeferredChart>
  );
}
