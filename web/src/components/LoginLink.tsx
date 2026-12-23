'use client';

import { usePathname } from 'next/navigation';
import type { AnchorHTMLAttributes, SyntheticEvent } from 'react';
import { loginHref } from '@/lib/session';

/**
 * A link to sign in and come back to exactly this address, filters and page
 * included. The path is enough to draw it; the query is read when it is used,
 * because reading it while rendering would tie the page to its search params.
 */
export default function LoginLink({ next, ...props }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { next?: string }) {
  const path = usePathname();
  const complete = (event: SyntheticEvent<HTMLAnchorElement>) => {
    if (!next) event.currentTarget.href = loginHref(location.pathname + location.search);
  };
  // Pointer down covers opening it in a new tab, click covers the keyboard.
  return <a {...props} href={loginHref(next ?? path)} onPointerDown={complete} onClick={complete} />;
}
