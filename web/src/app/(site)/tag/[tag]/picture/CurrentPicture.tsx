'use client';

import type { TagPerson, TagVisual } from '@/lib/api';
import { requestJson } from '@/lib/request';
import { useLoad } from '@/lib/use-load';

/**
 * The picture a tag has now, for readers who are not signed in. The candidates
 * themselves (readers' uploads among them) stay behind sign-in at the gateway
 * (app/src/pictures/routes.ts); this one is already public on the tag's page.
 */
export default function CurrentPicture({ tag }: { tag: string }) {
  const path = `/api/v1/tags/${encodeURIComponent(tag)}`;
  const { data } = useLoad(tag, async () => {
    const [person, visual] = await Promise.all([
      requestJson<{ person: TagPerson | null }>(`${path}/person`),
      requestJson<{ visual: TagVisual | null }>(`${path}/visual`),
    ]);
    const image = person.person?.avatar?.url ?? visual.visual?.large ?? visual.visual?.image ?? null;
    return { image, emoji: image ? null : (visual.visual?.emoji ?? null) };
  });
  // Unread is not "no picture"; the page says what it is for either way.
  if (!data) return null;
  if (!data.image && !data.emoji)
    return <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">這個標籤現在還沒有圖，你可以上傳第一張。</p>;
  return (
    <figure className="mt-4 w-36 rounded-lg border-2 border-brand-600 p-1.5 text-xs">
      <span className="flex h-[120px] items-center justify-center overflow-hidden">
        {data.emoji ? (
          <span className="text-6xl leading-none">{data.emoji}</span>
        ) : (
          // biome-ignore lint/performance/noImgElement: an SVG or small WebP from this site, as on the candidates below.
          <img src={data.image ?? undefined} alt="" className="max-h-[120px] max-w-full object-contain" />
        )}
      </span>
      <figcaption className="mt-1">現在使用的圖</figcaption>
    </figure>
  );
}
