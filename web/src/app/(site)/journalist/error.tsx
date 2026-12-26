'use client';

import ErrorState, { type ErrorProps } from '@/components/ErrorState';

export default function SegmentError(props: ErrorProps) {
  return <ErrorState {...props} title="記者資料暫時無法載入" back={{ href: '/byline/', label: '看所有署名' }} />;
}
