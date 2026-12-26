'use client';

import { useRouter } from 'next/navigation';
import ErrorState from './ErrorState';

/**
 * ErrorState for a server component that could not get one part of its page and
 * keeps the rest. The retry renders the page on the server again; failed
 * responses are never kept in Next's data cache, so the read really happens
 * again. Not for the ISR home page, whose refresh returns the stored copy.
 */
export default function LoadFailure(props: {
  title: string;
  detail?: string;
  back?: { href: string; label: string };
  /** The missing part is what the page is for: keep this copy out of search indexes. */
  noindex?: boolean;
}) {
  const router = useRouter();
  return <ErrorState {...props} back={props.back ?? null} inline retry={() => router.refresh()} />;
}
