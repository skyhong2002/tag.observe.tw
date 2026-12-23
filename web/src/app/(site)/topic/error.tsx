'use client';

import ErrorState, { type ErrorProps } from '@/components/ErrorState';
import SectionTabs from '@/components/SectionTabs';

export default function SegmentError(props: ErrorProps) {
  // The section's other pages may well work: keep the way to them.
  return (
    <>
      <SectionTabs here={'/topic/'} />
      <ErrorState {...props} title="議題暫時無法載入" back={{ href: '/event/', label: '看事件表' }} />
    </>
  );
}
