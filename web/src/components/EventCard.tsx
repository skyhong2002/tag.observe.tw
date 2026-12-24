import Link from 'next/link';
import type { ReactNode } from 'react';
import { CampBadge, CampLine, FullBar } from '@/components/CampBar';
import CampPair from '@/components/CampPair';
import EventId from '@/components/EventId';
import FitRow from '@/components/FitRow';
import MediaHoverLink from '@/components/MediaHoverLink';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import Phrases from '@/components/Phrases';
import SafeImage from '@/components/SafeImage';
import SourceLink from '@/components/SourceLink';
import Sparkline from '@/components/Sparkline';
import type { MediaInfo } from '@/lib/api';
import { cleanEventHeadline, clipHeadline, selectEventCover, selectEventLead } from '@/lib/event-presentation.mts';
import { eventName } from '@/lib/event-types.mts';
import { isAllowedImage } from '@/lib/images';
import { count } from '@/lib/numbers';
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
  if (e.prevRank === null)
    parts.push({ text: '新上榜', tone: 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900', label: '本小時新上榜' });
  else if (typeof e.prevRank === 'number' && e.prevRank !== e.rank) {
    const up = e.prevRank > e.rank;
    const n = Math.abs(e.prevRank - e.rank);
    parts.push({
      text: `${up ? '↑' : '↓'}${n}`,
      // Green and blue mean the camps on this site and orange what can be pressed: a rise is the darker ink.
      tone: up ? 'font-medium text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400',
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
      <span>{label}</span>
      <span className={`${width} h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800`} aria-hidden>
        <span className="block h-full rounded-full bg-zinc-600 dark:bg-zinc-400" style={{ width: `${pct}%` }} />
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
        {c.outlets.length} 家{!compact && ` · ${count(c.articles)} 篇`}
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
          className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-medium text-zinc-900 hover:underline dark:bg-zinc-800 dark:text-zinc-100"
        >
          {t}
        </Link>
      ))}
      {others.map((t) => (
        <Link
          prefetch={false}
          key={t.tag}
          href={`/tag/${encodeURIComponent(t.tag)}`}
          className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-zinc-700 hover:underline dark:bg-zinc-800 dark:text-zinc-300"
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
  only,
  wide = false,
}: {
  e: EventItem;
  media: MediaInfo;
  limit?: number;
  skip?: Array<EventNews | null | undefined>;
  /** These reports instead of the first `limit` left. */
  only?: EventNews[];
  /** Two side by side, under a card-wide comparison. */
  wide?: boolean;
}) {
  const list = only ?? e.news.filter((n) => !skip.includes(n)).slice(0, limit);
  if (list.length === 0) return null;
  return (
    <ul className={`text-sm ${wide ? 'grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2' : 'space-y-3'}`}>
      {list.map((n, i) => (
        <li key={n.url + String(i)} className="news-row">
          <p className="flex min-h-5 flex-wrap items-center gap-x-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            {n.camp && <CampDot camp={n.camp} />}
            <MediaHoverLink media={n.media} icon={14} className="max-lg:-my-3 pointer-coarse:-my-3 hover:underline">
              {media[n.media]?.title ?? n.media}
            </MediaHoverLink>
          </p>
          {/* The tap area grows on the paragraph, not on the clamped link: a taller clamp shows half of the next line. */}
          <p className="py-0.5">
            <Link prefetch={false} href={articleHref(n)} className="line-clamp-2 leading-6 hover:underline lg:line-clamp-1">
              <Phrases text={n.title} words={e.major} />
            </Link>
          </p>
          <SourceLink url={n.url} showUrl />
        </li>
      ))}
    </ul>
  );
}

/** The first report from each camp, for the CampPair of a lead card; null where the event's picks have none. */
export function campPair(e: Pick<EventItem, 'news'>): { blue: EventNews | null; green: EventNews | null } {
  const pick = (camp: Camp) => e.news.find((n) => n.camp === camp) ?? null;
  return { blue: pick('blue'), green: pick('green') };
}

function Compare({ e, className = '' }: { e: EventItem; className?: string }) {
  const href = eventHref(e);
  if (!href) return null;
  return (
    <a
      href={`${href}headlines/`}
      className={`inline-flex min-h-8 items-center text-sm text-brand-700 hover:underline dark:text-brand-400 ${className}`}
    >
      {e.coverage?.outlets.length ? `比較 ${e.coverage.outlets.length} 家標題` : '比較各家標題'} →
    </a>
  );
}

function Title({ e, className, at }: { e: EventItem; className: string; at?: string }) {
  const href = eventHref(e);
  const text = eventHeadline(e);
  const words = [...e.major, ...e.tags.map((t) => t.tag)];
  return (
    <h2 className={className}>
      {href ? (
        <Link prefetch={false} href={at ? `${href}?at=${encodeURIComponent(at)}` : href} className="hover:underline">
          <Phrases text={text} words={words} />
        </Link>
      ) : (
        <Phrases text={text} words={words} />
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
  const named = (n: EventNews | null) => n && { ...n, name: media[n.media]?.title ?? n.media };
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
    const shown = [img, pair?.blue, pair?.green];
    return (
      <li
        id={eventAnchor(e.rank)}
        className="flex scroll-mt-20 flex-col gap-3 rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
      >
        {/* The headline beside its picture, then the comparison across the whole card. */}
        <div className="flex items-start gap-3 md:gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {rank}
              <EventId id={e.relatedEventPk} tags={eventName(e)} />
            </div>
            <Title e={e} at={at} className="text-lg font-semibold leading-snug sm:text-xl md:text-2xl md:leading-snug" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <ScoreBar score={e.score} max={max} width="w-24 max-sm:w-12" label={scoreLabel} />
              <Movement e={e} />
              {meta}
              <span className="max-sm:hidden">
                <RankTrail e={e} className="h-7 w-24" span={trailSpan} />
              </span>
            </div>
          </div>
          {img && <Cover img={img} width={448} className="w-20 rounded-md max-md:aspect-square md:aspect-video md:w-56 md:rounded-lg" />}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {e.coverage && <FullBar c={e.coverage} />}
          {/* A blind spot is a claim about the story, so it stays in sight on phones too. */}
          {e.coverage && <CampBadge c={e.coverage} className="self-start" />}
          {pair && (pair.green || pair.blue) && <CampPair green={named(pair.green)} blue={named(pair.blue)} words={e.major} />}
          <MoreOnPhone e={e}>
            <Headlines e={e} media={media} limit={2} skip={shown} wide />
            <Tags e={e} limit={6} />
            {e.coverage && <OutletStrip c={e.coverage} media={media} max={16} />}
            <PhoneTrail e={e} span={trailSpan} />
            {footer}
          </MoreOnPhone>
        </div>
      </li>
    );
  }
  // One headline from each camp stays in sight on a phone; the third, the keywords and the outlets open with the card.
  const sides = campPair(e);
  const first = [sides.green, sides.blue].filter((n): n is EventNews => !!n && n !== img);
  const leading = first.length ? first : e.news.filter((n) => n !== img).slice(0, 1);
  return (
    <li
      id={eventAnchor(e.rank)}
      className="flex scroll-mt-20 flex-col gap-2 rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {rank}
        <EventId id={e.relatedEventPk} tags={eventName(e)} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ScoreBar score={e.score} max={max} width="w-16 max-sm:w-12" label={scoreLabel} />
        <Movement e={e} />
        {meta}
        <span className="max-sm:hidden">
          <RankTrail e={e} span={trailSpan} />
        </span>
      </div>
      <div className="flex gap-3 max-sm:flex-row-reverse">
        {img && <Cover img={img} width={224} className="aspect-video w-28 self-start rounded-md max-sm:aspect-square max-sm:w-20" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Title e={e} at={at} className="font-semibold leading-snug" />
          {e.coverage && <CampLine c={e.coverage} />}
        </div>
      </div>
      <Headlines e={e} media={media} only={leading} />
      <MoreOnPhone e={e}>
        <Headlines e={e} media={media} limit={3 - leading.length} skip={[img, ...leading]} />
        <Tags e={e} limit={5} />
        {e.coverage && <OutletStrip c={e.coverage} media={media} />}
        <PhoneTrail e={e} span={trailSpan} />
        {footer}
      </MoreOnPhone>
    </li>
  );
}

/** The report's picture: beside the headline on phones, a column of its own on wide screens. */
function Cover({ img, width, className }: { img: EventNews; width: number; className: string }) {
  return (
    <Link
      prefetch={false}
      href={articleHref(img)}
      tabIndex={-1}
      aria-hidden
      className={`block shrink-0 overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${className}`}
    >
      <SafeImage
        src={img.image as string}
        alt=""
        width={width}
        height={Math.round((width * 9) / 16)}
        className="h-full w-full object-cover"
      />
    </Link>
  );
}

/** On a phone the day's rank line opens with the card instead of taking a row above its headline. */
function PhoneTrail({ e, span }: { e: EventItem; span?: string }) {
  return (
    <span className="flex items-center gap-2 text-xs text-zinc-600 empty:hidden has-[>span:only-child]:hidden sm:hidden dark:text-zinc-400">
      <span>名次走勢</span>
      <RankTrail e={e} className="h-7 w-32" span={span} />
    </span>
  );
}

/** The rest of a card, in view on wide screens and behind one button on phones, and the way to every headline. */
function MoreOnPhone({ e, children }: { e: EventItem; children: ReactNode }) {
  return (
    <div className="relative flex flex-1 flex-col gap-2">
      <PhoneDisclosure quiet label={`「${eventHeadline(e)}」的其他標題、關鍵字與媒體`}>
        <div className="flex flex-col gap-2 max-sm:pt-2">{children}</div>
      </PhoneDisclosure>
      <Compare e={e} className="mt-auto self-end max-sm:absolute max-sm:top-0 max-sm:right-0" />
    </div>
  );
}
