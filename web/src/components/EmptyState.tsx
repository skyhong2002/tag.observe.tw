import Link from 'next/link';
import type { ReactNode } from 'react';
import { primaryAction, secondaryAction } from '@/lib/action-styles';

/**
 * The site's one way to say a read worked and there is nothing to list: what
 * is not there, why that happens, and where to go next (the likeliest first).
 * A failed read is an ErrorState, never this.
 */
export default function EmptyState({
  title,
  children,
  actions = [],
  heading: Heading = 'h2',
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: Array<{ href: string; label: string }>;
  heading?: 'h1' | 'h2' | 'h3';
}) {
  return (
    <section className="rounded-xl border border-dashed border-zinc-300 px-5 py-8 dark:border-zinc-700">
      <Heading className="text-lg font-semibold">{title}</Heading>
      {children && <div className="mt-2 max-w-2xl space-y-2 text-sm text-zinc-600 dark:text-zinc-400">{children}</div>}
      {actions.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {actions.map((action, i) => (
            <Link key={action.href} href={action.href} className={i === 0 ? primaryAction : secondaryAction}>
              {action.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
