import Link from 'next/link';
import { type TagStatus, taipei, taipeiDate, taipeiHour } from '@/lib/api';
import DraftEvidence from './DraftEvidence';
import MethodLink from './MethodLink';
import TagDiscoveryBadges from './TagDiscoveryBadges';

// The ranking row for this tag, expanded: what the 關鍵字 table shows in one
// line, plus co-occurring tags and long-term history. Rendered above the chart.
// Colours follow the ranking table: 新 and 爆發力 above 分數 in the brand
// orange, ▲ rose, ▼ grey (blue means a camp here). What the numbers mean is in the footer (TagMethod).
const rising = 'text-brand-700 dark:text-brand-400';
export default function TagStatusPanel({ status }: { status: TagStatus }) {
  const r = status.ranking;
  const delta = r && r.rank24h !== null ? r.rank24h - r.rank : null;
  const change = !r
    ? null
    : r.new
      ? { text: '新上榜', tone: rising }
      : delta === null
        ? { text: '—', tone: 'text-zinc-600 dark:text-zinc-400' }
        : delta > 0
          ? { text: `▲${delta}`, tone: 'text-rose-600 dark:text-rose-400', title: `分數名次 ${r.rank}，24 小時前第 ${r.rank24h} 名` }
          : delta < 0
            ? { text: `▼${-delta}`, tone: 'text-zinc-600 dark:text-zinc-400', title: `分數名次 ${r.rank}，24 小時前第 ${r.rank24h} 名` }
            : { text: '＝', tone: 'text-zinc-600 dark:text-zinc-400', title: `分數名次 ${r.rank}，與 24 小時前相同` };
  const tiles: Array<{ label: string; value: string; tone?: string; title?: string }> = r
    ? [
        { label: '名次', value: `#${r.position}` },
        { label: '爆發力', value: r.burst?.toFixed(1) ?? '—', tone: r.burst !== null && r.burst > r.normalized ? rising : undefined },
        { label: '分數', value: r.normalized.toFixed(1) },
        { label: '變動', value: change!.text, tone: change!.tone, title: change!.title },
        { label: '24 小時篇數', value: r.count.toLocaleString('zh-TW') },
        { label: '報導媒體', value: `${r.mediaCount}／${r.basisMediaCount} 家` },
      ]
    : [];
  return (
    <section
      aria-label="關鍵字狀態"
      className="space-y-3 rounded-xl border border-zinc-300 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      {r ? (
        <>
          <Link
            href={`/ranking/?category=${r.category}`}
            className="inline-flex items-center font-medium text-brand-700 hover:underline dark:text-brand-400"
          >
            新聞媒體排行 →
          </Link>
          <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {tiles.map((t) => (
              <div key={t.label} title={t.title}>
                <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t.label}</dt>
                <dd className={`text-lg font-semibold tabular-nums ${t.tone ?? ''}`}>{t.value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="text-zinc-600 dark:text-zinc-300">目前不在新聞媒體排行榜上。</p>
      )}
      {r && (
        <div className="flex flex-wrap items-center gap-3">
          <TagDiscoveryBadges isNew={r.new} signals={r.signals} firstCollection={status.firstCollection} />
          {r.signals?.growth != null && (
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              升溫量 {r.signals.growth > 0 ? '+' : ''}
              {r.signals.growth.toFixed(1)}
              {/* The figure in words: the sign is what a reader needs. */}
              <span className="ml-1">
                （{r.signals.growth > 0 ? '比前幾天升溫' : r.signals.growth < 0 ? '比前幾天降溫' : '和前幾天持平'}）
              </span>
            </span>
          )}
          {r.signals && (
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {r.signals.broad
                ? '至少 3 家媒體跟進（多家跟進）'
                : r.signals.early
                  ? '至少 2 家媒體各報 2 篇以上（早期線索）'
                  : '還沒有兩家媒體各報 2 篇以上'}
            </span>
          )}
        </div>
      )}
      {status.archive && (
        <p
          className="text-xs text-zinc-600 dark:text-zinc-400"
          title="全部收錄報導中，這個關鍵字字串完全相同的第一篇，以及報導最多的一天（台北時間）"
        >
          首次出現：{taipeiDate(status.archive.firstAt)}
          {status.archive.peakDay && ` · 全部歷史單日高峰：${taipeiDate(status.archive.peakDay)}（${status.archive.peakCount} 篇）`}
        </p>
      )}
      {status.firstCollection && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          現存收錄紀錄首次見到：{taipei(status.firstCollection.at)} · 最早已收錄報導：{taipei(status.firstCollection.firstPublishedAt)}
        </p>
      )}
      <DraftEvidence data={status.drafts} />
      {status.related.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">一起出現</span>
          {status.related.map((x) => (
            <Link
              key={x.tag}
              href={`/tag/${encodeURIComponent(x.tag)}`}
              title={`${x.count} 篇同時提到（${Math.round(x.share * 100)}%）`}
              className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-zinc-800 hover:bg-brand-50 hover:text-brand-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-brand-400"
            >
              {x.tag}
              <span className="ml-1 text-xs text-zinc-600 dark:text-zinc-400">{x.count}</span>
            </Link>
          ))}
        </p>
      )}
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        {r && `${taipeiHour(r.hourStart)} 時段的新聞媒體排行榜`}
        {r && status.history && ' · '}
        {status.history &&
          `首次上榜 ${taipei(status.history.firstHour)} · 高峰 ${taipei(status.history.maxHour)}（24 小時 ${status.history.maxCount} 篇）`}
        {(r || status.history) && ' · '}
        <MethodLink />
      </p>
    </section>
  );
}
