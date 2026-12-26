import type { ReactNode } from 'react';
import MediaIcon from '@/components/MediaIcon';
import MediaTagChips from '@/components/MediaTagChips';
import FollowButton from '@/components/reader/FollowButton';
import { type loadMediaProfile, profileStatus } from '@/lib/media-profile';

/** The top of an outlet's pages, the same whichever of its tabs is open: who it is, its tags and how much it files. */
export default function OutletHeader({
  media,
  title,
  country,
  profile,
  followable = !!profile,
  note,
  figures,
}: {
  media: string;
  title: string;
  country?: string | null;
  /** Absent for a source that is only quoted, never collected, and while the counts cannot be read. */
  profile: Awaited<ReturnType<typeof loadMediaProfile>>;
  /** This outlet's reports are collected, whether or not its counts could be read. */
  followable?: boolean;
  note?: ReactNode;
  /** Instead of the outlet's own article counts. */
  figures?: Array<{ label: string; value: number | null | undefined }>;
}) {
  const shown =
    figures ??
    (followable
      ? [
          { label: '今日收錄', value: profile?.today },
          { label: '近 24 小時', value: profile?.last24h },
          { label: '近 7 天', value: profile?.last7d },
        ]
      : []);
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-zinc-300 pb-4 dark:border-zinc-700">
      <div>
        <div className="flex items-center gap-2.5">
          <MediaIcon media={media} title={title} size={28} className="rounded" />
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {followable && <FollowButton kind="media" target={media} className="ml-1" />}
        </div>
        <p className="meta-dots mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          {country && <span>{country}</span>}
          {profile && <span>{profileStatus[profile.status]}</span>}
          {note && <span>{note}</span>}
        </p>
        {profile && <MediaTagChips camp={profile.camp} labels={profile.labels} domains={profile.tagDomains} />}
      </div>
      {shown.length > 0 && (
        <dl className="flex gap-5 sm:gap-7 sm:text-right">
          {shown.map((item) => (
            <div key={item.label}>
              <dt className="text-xs text-zinc-600 dark:text-zinc-400">{item.label}</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                {item.value?.toLocaleString('zh-TW') ?? '—'}
                <span className="ml-1 text-xs font-normal text-zinc-600 dark:text-zinc-400">篇</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
