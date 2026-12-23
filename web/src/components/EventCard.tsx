import Link from 'next/link';
import type { ReactNode } from 'react';
import { CAMP_FILL, CAMP_LABEL, CampBadge, CampLine, FullBar } from '@/components/CampBar';
import FitRow from '@/components/FitRow';
import MediaHoverLink from '@/components/MediaHoverLink';
import Phrases from '@/components/Phrases';
import SafeImage from '@/components/SafeImage';
import SourceLink from '@/components/SourceLink';
import Sparkline from '@/components/Sparkline';
import type { MediaInfo } from '@/lib/api';
import { cleanEventHeadline, clipHeadline, selectEventCover, selectEventLead } from '@/lib/event-presentation.mts';
import { headlineDiff } from '@/lib/headline-compare.mts';
import { isAllowedImage } from '@/lib/images';
import type { Camp, EventCoverage, EventItem, EventNews } from '@/lib/pages';
import { articleHref } from '@/lib/reading.mts';
import { CampDot } from './EventCampDot';

// One event of the hourly table, in three weights: `hero` for the top of the
// page, `card` for the next tier, and `row` for the long tail. All three lead
// with the same signals (score vs the top event, movement since last hour,
// which outlets and camps are on it) so the page reads like a front page
// rather than thirty equal boxes.

export type EventTier = 'hero' | 'card' | 'row';

export const eventAnchor = (rank: number) => `event-${rank}`;
export const eventHref = (e: EventItem) => (e.relatedEventPk ? `/eve/${e.relatedEventPk}/` : null);

export function eventHeadline(e: EventItem): string {
  const lead = selectEventLead(e.news, e.major);
  return lead ? clipHeadline(cleanEventHeadline(lead.title)) : e.major.join('、');
}

/** The lead article's photo, else the first one any report offers. */
function cover(e: EventItem): EventNews | null {
  return selectEventCover(e.news, selectEventLead(e.news, e.major), isAllowedImage);
}

/** Movement since the previous snapshot and how long the thread has run. */
export function Movement({ e, className = '' }: { e: EventItem; className?: string }) {
  const parts: Array<{ text: string; tone: string; label: string }> = [];
  if (e.prevRank === null) parts.push({ text: '新上榜', tone: 'bg-brand-700 text-white', label: '本小時新上榜' });
  else if (typeof e.prevRank === 'number' && e.prevRank !== e.rank) {
    const up = e.prevRank > e.rank;
    const n = Math.abs(e.prevRank - e.rank);
    parts.push({
      text: `${up ? '↑' : '↓'}${n}`,
      // Green and blue mean the camps on this site; a rise takes the brand colour.
      tone: up ? 'text-rose-700 dark:text-rose-400' : 'text-zinc-600 dark:text-zinc-400',
      label: `較前一小時${up ? '上升' : '下降'} ${n} 名`,
    });
  }
  if (e.hours && e.hours >= 2)
    parts.push({
      // Long-running threads read better in days than in hundreds of hours.
      text: e.hours >= 48 ? `累計上榜約 ${Math.round(e.hours / 24)} 天` : `上榜 ${e.hours} 小時`,
      tone: 'text-zinc-600 dark:text-zinc-400',
      label: `累計上榜 ${e.hours} 小時`,
    });
  if (parts.length === 0) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs tabular-nums ${className}`}>
      {parts.map((p) => (
        <span key={p.text} className={`rounded px-1 py-px ${p.tone}`} title={p.label}>
          {p.text}
        </span>
      ))}
    </span>
  );
}

/** The thread's rank over the last 24 snapshot hours (or whatever `span` the
 *  trail covers), #1 at the top. Only worth drawing once a few hours are on it:
 *  two or three points at the left of a day-wide box read as a broken chart.
 *  Drawn in the neutral ink, not sky blue, which means the blue camp here. */
export function RankTrail({ e, className = 'h-6 w-20', span = '最近 24 小時' }: { e: EventItem; className?: string; span?: string }) {
  const trail = e.rankTrail ?? [];
  const seen = trail.filter((r): r is number => r !== null);
  if (seen.length < 4) return null;
  const best = Math.min(...seen);
  return (
    <span
      role="img"
      className="inline-flex items-center border-b border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
      title={`${span}名次：${trail.map((r) => (r === null ? '－' : r)).join(' ')}；最高第 ${best} 名`}
      aria-label={`${span}名次走勢，最高第 ${best} 名`}
    >
      <Sparkline values={trail} rank color="currentColor" className={className} />
    </span>
  );
}

/** Score as a bar relative to the hour's top event, so gaps are visible. */
export function ScoreBar({
  score,
  max,
  width = 'w-16',
  label = '爆發力',
}: {
  score: number;
  max: number;
  width?: string;
  /** 爆發力 for one hour; the daily view sums the day's hours into 全天熱度. */
  label?: string;
}) {
  const pct = max > 0 ? Math.max(4, Math.round((score / max) * 100)) : 0;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400" title={`${label} ${score.toFixed(1)}`}>
      <span className="sr-only">{label}</span>
      <span className={`${width} h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800`} aria-hidden>
        <span className="block h-full rounded-full bg-brand-600 dark:bg-brand-500" style={{ width: `${pct}%` }} />
      </span>
      <span className="tabular-nums">{score >= 100 ? score.toFixed(0) : score.toFixed(1)}</span>
    </span>
  );
}

/** Who is on the story: as many outlet marks as fit on one line, then counts. */
export function OutletStrip({
  c,
  media,
  compact = false,
  max,
}: {
  c: EventCoverage;
  media: MediaInfo;
  compact?: boolean;
  /** At most this many icons; the count beside them still covers every outlet. */
  max?: number;
}) {
  if (!c || c.outlets.length === 0) return null;
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
      {/* "+N" counts every outlet not shown, so icons and the count beside them agree. */}
      <FitRow label="報導媒體" max={max}>
        {c.outlets.map((o) => (
          <MediaHoverLink
            key={o.media}
            media={o.media}
            title={media[o.media]?.title ?? o.media}
            icon={compact ? 14 : 16}
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded p-0.5 hover:bg-zinc-100 pointer-coarse:min-h-11 pointer-coarse:min-w-11 dark:hover:bg-zinc-800"
          >
            <span className="sr-only">{media[o.media]?.title ?? o.media}</span>
          </MediaHoverLink>
        ))}
      </FitRow>
      <span className="shrink-0 tabular-nums">
        {c.outlets.length} 家{!compact && ` · ${c.articles} 篇`}
      </span>
    </div>
  );
}

function Tags({ e, limit, size = 'text-xs' }: { e: EventItem; limit: number; size?: string }) {
  const others = e.tags.filter((t) => !e.major.includes(t.tag)).slice(0, Math.max(0, limit - e.major.length));
  return (
    <div className={`flex flex-wrap gap-1 ${size}`}>
      {e.major.map((t) => (
        <Link
          prefetch={false}
          key={t}
          href={`/tag/${encodeURIComponent(t)}`}
          className="rounded-full bg-brand-700 px-2 py-0.5 font-medium text-white"
        >
          {t}
        </Link>
      ))}
      {others.map((t) => (
        <Link
          prefetch={false}
          key={t.tag}
          href={`/tag/${encodeURIComponent(t.tag)}`}
          className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {t.tag}
        </Link>
      ))}
    </div>
  );
}

/** Headlines from other outlets, without the repeated press photo. `skip`
 *  holds what the card already shows (cover, camp comparison). */
function Headlines({
  e,
  media,
  limit,
  skip = [],
}: {
  e: EventItem;
  media: MediaInfo;
  limit: number;
  skip?: Array<EventNews | null | undefined>;
}) {
  const list = e.news.filter((n) => !skip.includes(n)).slice(0, limit);
  if (list.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {list.map((n, i) => (
        <li key={n.url + String(i)} className="flex items-start gap-1.5">
          {n.camp && <CampDot camp={n.camp} />}
          <MediaHoverLink media={n.media} icon={14} className="mt-0.5 shrink-0">
            <span className="sr-only">{media[n.media]?.title ?? n.media}</span>
          </MediaHoverLink>
          <div className="min-w-0 flex-1">
            <Link
              prefetch={false}
              href={articleHref(n)}
              className="line-clamp-1 max-lg:line-clamp-2 max-lg:min-h-11 pointer-coarse:min-h-11 hover:underline"
            >
              {n.title}
            </Link>
            <SourceLink url={n.url} showUrl />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Same story, one headline from each camp, differing words underlined: the
 *  home page's 同題不同標 inside the lead card. */
/** The headline pair for CampHeadlines: first report from each camp, if both exist. */
function campPair(e: EventItem): { blue: EventNews; green: EventNews } | null {
  const pick = (camp: Camp) => e.news.find((n) => n.camp === camp);
  const blue = pick('blue'),
    green = pick('green');
  return blue && green ? { blue, green } : null;
}

function CampHeadlines({ pair: { blue, green }, media }: { pair: { blue: EventNews; green: EventNews }; media: MediaInfo }) {
  const [b, g] = headlineDiff(blue.title, green.title);
  const side = (n: EventNews, parts: typeof b, camp: Camp) => (
    <div className="min-w-0 space-y-0.5">
      <p className="flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
        <span className={`h-1.5 w-1.5 rounded-full ${CAMP_FILL[camp]}`} aria-hidden />
        {CAMP_LABEL[camp]}
        <MediaHoverLink media={n.media} icon={12} className="hover:underline">
          {media[n.media]?.title ?? n.media}
        </MediaHoverLink>
      </p>
      <Link prefetch={false} href={articleHref(n)} className="block text-sm leading-snug hover:underline">
        {parts.map((part, i) => (
          <span key={String(i)} className={part.different ? 'underline decoration-zinc-400 decoration-1 underline-offset-4' : undefined}>
            {part.text}
          </span>
        ))}
      </Link>
      <SourceLink url={n.url} showUrl />
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg bg-zinc-50 p-3 sm:grid-cols-2 dark:bg-zinc-800/60">
      {side(green, g, 'green')}
      {side(blue, b, 'blue')}
    </div>
  );
}

function Compare({ e, className = '' }: { e: EventItem; className?: string }) {
  const href = eventHref(e);
  if (!href) return null;
  return (
    <a href={`${href}headlines/`} className={`text-xs text-brand-700 hover:underline dark:text-brand-400 ${className}`}>
      各媒體標題對照 →
    </a>
  );
}

function Title({ e, className, at }: { e: EventItem; className: string; at?: string }) {
  const href = eventHref(e);
  const text = eventHeadline(e);
  return (
    <h2 className={className}>
      {href ? (
        <Link prefetch={false} href={at ? `${href}?at=${encodeURIComponent(at)}` : href} className="hover:underline">
          <Phrases text={text} />
        </Link>
      ) : (
        <Phrases text={text} />
      )}
    </h2>
  );
}

export default function EventCard({
  e,
  tier,
  max,
  media,
  meta,
  trailSpan,
  at,
  scoreLabel,
  footer,
}: {
  e: EventItem;
  tier: EventTier;
  max: number;
  media: MediaInfo;
  /** Extra signals next to the movement badges (the archive's best rank and run). */
  meta?: ReactNode;
  trailSpan?: string;
  at?: string;
  scoreLabel?: string;
  /** Below the card's headlines (the daily view's related threads). */
  footer?: ReactNode;
}) {
  const img = cover(e);
  const pair = tier === 'hero' ? campPair(e) : null;
  const rank = <span className="text-lg font-semibold tabular-nums text-zinc-600 dark:text-zinc-400">{e.rank}</span>;
  if (tier === 'row') {
    return (
      <li id={eventAnchor(e.rank)} className="grid scroll-mt-20 grid-cols-[2rem_minmax(0,1fr)] gap-x-2 gap-y-1 py-2.5">
        <span className="text-base font-semibold tabular-nums text-zinc-600 dark:text-zinc-400">{e.rank}</span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <Title e={e} at={at} className="font-medium leading-snug" />
            <Movement e={e} />
            {meta}
            <RankTrail e={e} className="h-5 w-16" span={trailSpan} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <ScoreBar score={e.score} max={max} width="w-12" label={scoreLabel} />
            <Tags e={e} limit={3} size="text-xs" />
            {e.coverage && <CampLine c={e.coverage} compact />}
          </div>
          {footer}
        </div>
      </li>
    );
  }
  if (tier === 'hero') {
    return (
      <li
        id={eventAnchor(e.rank)}
        className="grid grid-cols-1 scroll-mt-20 gap-4 rounded-xl border border-zinc-300 bg-white p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] dark:border-zinc-800 dark:bg-zinc-900"
      >
        {img && (
          <Link
            prefetch={false}
            href={articleHref(img)}
            tabIndex={-1}
            aria-hidden
            className="aspect-video max-sm:order-last overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800"
          >
            <SafeImage src={img.image as string} alt="" width={640} height={360} className="h-full w-full object-cover" />
          </Link>
        )}
        <div className={`flex min-w-0 flex-col gap-2 ${img ? '' : 'md:col-span-2'}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {rank}
            <ScoreBar score={e.score} max={max} width="w-24" label={scoreLabel} />
            <Movement e={e} />
            {meta}
            <RankTrail e={e} className="h-7 w-24" span={trailSpan} />
          </div>
          {/* The lead story: the headline leads, then the split and the two camps' headlines; fewer
              keywords, icons and extra links than before so the title is not lost among them. */}
          <Title e={e} at={at} className="text-xl font-semibold leading-snug md:text-2xl md:leading-snug" />
          <Tags e={e} limit={5} />
          {e.coverage && (
            <div className="space-y-1.5">
              <FullBar c={e.coverage} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                <CampBadge c={e.coverage} />
                <OutletStrip c={e.coverage} media={media} max={10} />
              </div>
            </div>
          )}
          {pair && <CampHeadlines pair={pair} media={media} />}
          <Headlines e={e} media={media} limit={2} skip={[img, pair?.blue, pair?.green]} />
          {footer}
          <Compare e={e} className="self-end" />
        </div>
      </li>
    );
  }
  return (
    <li
      id={eventAnchor(e.rank)}
      className="flex scroll-mt-20 flex-col gap-2 rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {rank}
        <ScoreBar score={e.score} max={max} width="w-16" label={scoreLabel} />
        <Movement e={e} />
        {meta}
        <RankTrail e={e} span={trailSpan} />
      </div>
      <div className="flex gap-3">
        {img && (
          <Link
            prefetch={false}
            href={articleHref(img)}
            tabIndex={-1}
            aria-hidden
            className="aspect-video w-28 shrink-0 self-start overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800"
          >
            <SafeImage src={img.image as string} alt="" width={224} height={126} className="h-full w-full object-cover" />
          </Link>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Title e={e} at={at} className="font-semibold leading-snug" />
          <Tags e={e} limit={5} />
          {e.coverage && <CampLine c={e.coverage} />}
        </div>
      </div>
      {e.coverage && <OutletStrip c={e.coverage} media={media} />}
      <Headlines e={e} media={media} limit={3} skip={[img]} />
      {footer}
      <Compare e={e} className="mt-auto self-end" />
    </li>
  );
}
