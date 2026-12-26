import Link from 'next/link';
import { table } from '@/lib/table-styles';
import SortIndicator from './SortIndicator';

/** URL-backed sort for server-rendered tables. */
export default function SortHeading({
  label,
  active,
  descending,
  href,
  align = 'left',
}: {
  label: string;
  active: boolean;
  descending: boolean;
  href: string;
  align?: 'left' | 'lead' | 'right';
}) {
  return (
    <th
      scope="col"
      className={align === 'lead' ? table.leadHead : align === 'right' ? table.num : table.cell}
      aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}
    >
      <Link
        href={href}
        scroll={false}
        className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap hover:underline ${active ? 'text-zinc-950 dark:text-white' : ''}`}
      >
        {label}
        <SortIndicator active={active} descending={descending} />
      </Link>
    </th>
  );
}
