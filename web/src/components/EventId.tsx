/**
 * What an event is called everywhere: its number and its main keywords. The headline next to it is one
 * outlet's, chosen again every hour, so it changes from page to page; this line does not.
 */
export function ObservedTitle({ page }: { page: Pick<import('@/lib/observation').ObservedPage, 'path' | 'title' | 'threadTags'> }) {
  const id = page.path.match(/^\/eve\/(\d+)\/$/)?.[1];
  if (!id) return page.title;
  if (!page.threadTags?.some((tag) => tag.trim())) return `事件名稱暫缺（#${id}）`;
  return <EventId id={id} tags={page.threadTags} />;
}

export default function EventId({
  id,
  tags = [],
  className = '',
}: {
  id: string | number | null | undefined;
  tags?: readonly string[];
  className?: string;
}) {
  const names = tags.filter((t) => t.trim()).slice(0, 3);
  if (!id && !names.length) return null;
  return (
    <span className={`text-[13px] leading-5 text-zinc-600 dark:text-zinc-400 ${className}`}>
      {id && <span className="mr-1.5 whitespace-nowrap tabular-nums">事件 #{id}</span>}
      <span className="font-medium text-zinc-800 dark:text-zinc-200">
        {names.map((name, i) => (
          <span key={name} className="inline-block">
            {name}
            {i < names.length - 1 && '、'}
          </span>
        ))}
      </span>
    </span>
  );
}
