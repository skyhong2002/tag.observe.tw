'use client';

import { usePathname } from 'next/navigation';
import ErrorState, { type ErrorProps } from '@/components/ErrorState';
import SectionTabs from '@/components/SectionTabs';

export default function SegmentError(props: ErrorProps) {
  const path = usePathname();
  // The section's other pages may well work: keep the way to them.
  return (
    <>
      <SectionTabs here={path === '/media/traffic/' ? path : '/media/'} />
      <ErrorState {...props} title="媒體資料暫時無法載入" back={{ href: '/event/', label: '看事件表' }} />
    </>
  );
}
