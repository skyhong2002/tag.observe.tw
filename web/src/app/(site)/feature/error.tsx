'use client';

import ErrorState, { type ErrorProps } from '@/components/ErrorState';
import SectionTabs from '@/components/SectionTabs';

export default function SegmentError(props: ErrorProps) {
  // The section's other pages may well work: keep the way to them.
  return (
    <>
      <SectionTabs here={'/feature/'} />
      <ErrorState {...props} title="專題暫時無法載入" back={{ href: '/topic/', label: '看議題表' }} />
    </>
  );
}
