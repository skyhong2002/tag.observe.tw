import Link from 'next/link';
import { CAMP_LONG, CAMP_TEXT, CampDot } from '@/components/EventCampDot';
import MediaHoverLink from '@/components/MediaHoverLink';
import Phrases from '@/components/Phrases';
import SafeImage from '@/components/SafeImage';
import SourceLink from '@/components/SourceLink';
import { taipei, taipeiHour } from '@/lib/api';
import {
  CAMP_ORDER,
  type Camp,
  type CoverageOutlet,
  dayIso,
  dayKey,
  type HourGroup,
  hourIso,
  type ThreadHour,
  type TimedArticle,
} from '@/lib/event-thread.mts';
import { count } from '@/lib/numbers';
import { articleHref } from '@/lib/reading.mts';
import { dayWithWeekday } from '@/lib/taipei-time';
import { CampJump, CampRows } from './CampComparison';
import HeadlineRowView from './HeadlineRowView';

// Presentational pieces of the event thread page. Pure shaping lives in
// lib/event-thread.mts so it can be unit-tested; this file only lays it out.

export { CAMP_TEXT, CampDot } from '@/components/EventCampDot';

const card = 'rounded-xl border border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-900';

export function SectionTitle({ id, children, note }: { id: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div>
      <h2 id={id} className="scroll-mt-20 text-base font-semibold">
        {children}
      </h2>
      {note && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{note}</p>}
    </div>
  );
}

/** Four headline numbers: the run, the peak, the reach, the split. */
export function StatTiles({ tiles }: { tiles: Array<{ label: string; value: React.ReactNode; note?: React.ReactNode }> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className={`${card} px-4 py-3`}>
          <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t.label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums leading-tight">{t.value}</dd>
          {t.note && <dd className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{t.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Never pass TimedArticle.outlet here: it contains every article at that outlet. */
function HeadlineRow({
  a,
  showCamp = true,
  time = true,
  showOutlet = true,
  compact = false,
  column = false,
}: {
  a: TimedArticle;
  showCamp?: boolean;
  time?: boolean;
  showOutlet?: boolean;
  compact?: boolean;
  column?: boolean;
}) {
  return (
    <HeadlineRowView
      column={column}
      titleNode={<Phrases text={a.title} />}
      a={{
        id: a.id,
        title: a.title,
        url: a.url,
        image: a.image,
        publishedAt: a.publishedAt,
        description: a.description,
        outlet: { media: a.outlet.media, title: a.outlet.title, camp: a.outlet.camp },
      }}
      showCamp={showCamp}
      time={time}
      showOutlet={showOutlet}
      compact={compact}
    />
  );
}

/** The reports to read first, each with its outlet's summary; the first one
 *  runs across the row. */
export function LeadStories({ items }: { items: TimedArticle[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {items.map((a, i) => (
        <li key={a.id} className={`${card} flex gap-3 p-3 ${i === 0 ? 'md:col-span-2 md:p-4' : ''}`}>
          <div className="news-row flex-1 space-y-1">
            <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              <CampDot camp={a.outlet.camp} />
              <MediaHoverLink media={a.outlet.media} icon={14} className="hover:underline">
                {a.outlet.title}
              </MediaHoverLink>
              <span className="tabular-nums">{taipei(a.publishedAt)}</span>
            </p>
            <Link href={articleHref(a)} className={`block font-semibold leading-snug hover:underline ${i === 0 ? 'text-lg' : ''}`}>
              <Phrases text={a.title} />
            </Link>
            {a.description && (
              <p className={`text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 ${i === 0 ? 'line-clamp-4' : 'line-clamp-3'}`}>
                {a.description}
              </p>
            )}
            {/* The article page only keeps an excerpt; the full text is on the outlet's site. */}
            <SourceLink url={a.url} label="原站全文" showUrl />
          </div>
          {a.image && /^https?:\/\//.test(a.image) && (
            <Link href={articleHref(a)} tabIndex={-1} aria-hidden="true" className="flex-none">
              <SafeImage
                src={a.image}
                alt=""
                width={208}
                height={128}
                className={`rounded-md object-cover ${i === 0 ? 'h-24 w-36 md:h-32 md:w-52' : 'h-20 w-28'}`}
                loading="lazy"
              />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Reports that share only one broad tag with the event, folded away. */
export function LooseReports({ items }: { items: TimedArticle[] }) {
  return (
    <details className={`${card} px-3 py-2 text-sm`}>
      <summary className="cursor-pointer select-none py-1 text-zinc-700 dark:text-zinc-300">
        只帶到一個主要標籤的報導（{count(items.length)} 篇）
        <span className="ml-2 text-xs text-zinc-600 dark:text-zinc-400">多半是同一標籤下的其他新聞</span>
      </summary>
      <ul className="mt-1 divide-y divide-zinc-100 dark:divide-zinc-800">
        {items.map((a) => (
          <HeadlineRow key={a.id} a={a} compact />
        ))}
      </ul>
    </details>
  );
}

export type GroupSpan = 'day' | 'hour';

function HourHeading({ g, rankAt, span }: { g: HourGroup; rankAt: Map<number, ThreadHour>; span: GroupSpan }) {
  if (span === 'day') return <DayHeading g={g} rankAt={rankAt} />;
  const iso = hourIso(g.key);
  const h = rankAt.get(g.key);
  return (
    <h3 className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
      {taipeiHour(iso)}
      <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{count(g.items.length)} 篇</span>
      <span className="flex items-center gap-1.5 text-xs font-normal text-zinc-600 dark:text-zinc-400">
        {CAMP_ORDER.filter((c) => g.byCamp[c].length > 0).map((c) => (
          <span key={c} className="inline-flex items-center gap-1">
            <CampDot camp={c} />
            {g.byCamp[c].length}
          </span>
        ))}
      </span>
      {h ? (
        <Link
          href={`/event/?at=${encodeURIComponent(iso)}`}
          className="text-xs font-normal text-brand-700 hover:underline dark:text-brand-400"
        >
          事件表第 {h.rank} 名 →
        </Link>
      ) : (
        <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">未上榜</span>
      )}
    </h3>
  );
}

/** A day's heading: its reports per camp and the story's best rank that day. */
function DayHeading({ g, rankAt }: { g: HourGroup; rankAt: Map<number, ThreadHour> }) {
  const day = dayIso(g.key);
  const ranks = [...rankAt.values()].filter((h) => dayKey(h.hourStart) === g.key);
  const best = ranks.length ? Math.min(...ranks.map((h) => h.rank)) : null;
  return (
    <h3 className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
      {dayWithWeekday(day)}
      <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{count(g.items.length)} 篇</span>
      <span className="flex items-center gap-1.5 text-xs font-normal text-zinc-600 dark:text-zinc-400">
        {CAMP_ORDER.filter((c) => g.byCamp[c].length > 0).map((c) => (
          <span key={c} className="inline-flex items-center gap-1">
            <CampDot camp={c} />
            {g.byCamp[c].length}
          </span>
        ))}
      </span>
      {best ? (
        <Link href={`/event/?day=${day}`} className="text-xs font-normal text-brand-700 hover:underline dark:text-brand-400">
          當天最高第 {best} 名 · 上榜 {ranks.length} 小時 →
        </Link>
      ) : (
        <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">當天未上榜</span>
      )}
    </h3>
  );
}

/** Every report in time order, grouped by day or by hour. */
export function Timeline({ groups, rankAt, span }: { groups: HourGroup[]; rankAt: Map<number, ThreadHour>; span: GroupSpan }) {
  return (
    <ol className="space-y-4">
      {groups.map((g) => (
        <li key={g.key}>
          <HourHeading g={g} rankAt={rankAt} span={span} />
          <ul className={`${card} divide-y divide-zinc-100 px-3 text-sm dark:divide-zinc-800`}>
            {g.items.map((a) => (
              <HeadlineRow key={a.id} a={a} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** Same day (or hour), three columns: what blue-leaning, green-leaning and
 *  other outlets ran side by side, so the framing can be read across. */
export function CampColumns({ groups, rankAt, span }: { groups: HourGroup[]; rankAt: Map<number, ThreadHour>; span: GroupSpan }) {
  const head = (c: Camp, n: number) => (
    <p className={`mb-1 flex items-center gap-1.5 text-xs font-medium ${c === 'other' ? '' : 'max-md:sr-only'} ${CAMP_TEXT[c]}`}>
      <CampDot camp={c} labelled={false} />
      {CAMP_LONG[c]}
      <span className="font-normal text-zinc-600 dark:text-zinc-400">{n ? `${count(n)} 篇` : '沒有報導'}</span>
    </p>
  );
  return (
    <ol className="space-y-5">
      {groups.map((g) => (
        <li key={g.key}>
          <HourHeading g={g} rankAt={rankAt} span={span} />
          <CampJump prefix={`camp-${g.key}`} counts={CAMP_ORDER.map((camp) => ({ camp, n: g.byCamp[camp].length }))} unit="篇" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {CAMP_ORDER.map((c) => (
              <div
                key={c}
                id={`camp-${g.key}-${c}`}
                className={`${card} min-w-0 scroll-mt-32 py-2 max-md:rounded-none max-md:border-0 max-md:bg-transparent md:px-3 ${c === 'other' ? 'max-md:order-last max-md:col-span-2' : ''} ${g.byCamp[c].length === 0 ? 'border-dashed bg-transparent dark:bg-transparent' : ''}`}
              >
                {head(c, g.byCamp[c].length)}
                {g.byCamp[c].length > 0 && (
                  <CampRows label="篇" className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                    {g.byCamp[c].map((a) => (
                      <HeadlineRow key={a.id} a={a} showCamp={false} time={false} column={c !== 'other'} />
                    ))}
                  </CampRows>
                )}
              </div>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Grouped by outlet, most prolific first, with each outlet's full run. */
export function ByOutlet({ byOutlet, order }: { byOutlet: CoverageOutlet[]; order: 'asc' | 'desc' }) {
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {byOutlet.map((o) => (
        <li key={o.media} className={`${card} p-3`}>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-medium">
            <CampDot camp={o.camp} />
            <MediaHoverLink media={o.media} icon={16} className="hover:underline">
              {o.title}
            </MediaHoverLink>
            <span className="ml-auto text-xs font-normal tabular-nums text-zinc-600 dark:text-zinc-400">{count(o.articles.length)} 篇</span>
          </div>
          <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
            {[...o.articles]
              .sort((a, b) => (order === 'asc' ? a.publishedAt.localeCompare(b.publishedAt) : b.publishedAt.localeCompare(a.publishedAt)))
              .map((a) => (
                <HeadlineRow key={a.id} a={{ ...a, outlet: o }} showOutlet={false} />
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
