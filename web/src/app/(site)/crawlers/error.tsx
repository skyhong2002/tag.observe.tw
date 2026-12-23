'use client';

import { usePathname } from 'next/navigation';
import ErrorState, { type ErrorProps } from '@/components/ErrorState';
import SectionTabs from '@/components/SectionTabs';

export default function SegmentError(props: ErrorProps) {
  const path = usePathname();
  // The section's other pages may well work: keep the way to them.
  return (
    <>
      <SectionTabs here={path === '/crawlers/traffic/' ? path : '/crawlers/'} />
      <ErrorState {...props} title="爬蟲資訊暫時無法載入" back={{ href: '/media/', label: '看媒體收錄概況' }} />
    </>
  );
}
