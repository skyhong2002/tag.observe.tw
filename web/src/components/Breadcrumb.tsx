import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';

/** Where a detail page sits: links to the pages above it, then this page. One look on every page. */
export default function Breadcrumb({
  items,
  current,
  className = '',
}: {
  items: Array<{ href: string; label: ReactNode }>;
  current: string;
  className?: string;
}) {
  return (
    <nav
      aria-label="麵包屑"
      className={`breadcrumb flex flex-wrap items-center gap-x-2 text-sm text-zinc-600 dark:text-zinc-400 ${className}`}
    >
      {items.map((item) => (
        <Fragment key={item.href}>
          <Link href={item.href} className="hover:underline">
            {item.label}
          </Link>
          <span aria-hidden="true">/</span>
        </Fragment>
      ))}
      <span aria-current="page" className="max-w-[16rem] truncate text-zinc-900 dark:text-zinc-100">
        {current}
      </span>
    </nav>
  );
}
