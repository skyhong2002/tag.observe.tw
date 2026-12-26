'use client';

import ErrorState, { type ErrorProps } from '@/components/ErrorState';

export default function SegmentError(props: ErrorProps) {
  return <ErrorState {...props} title="事件表暫時無法載入" back={{ href: '/article/', label: '看最新文章' }} />;
}
