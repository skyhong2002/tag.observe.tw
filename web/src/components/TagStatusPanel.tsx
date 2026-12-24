import Link from 'next/link';
import { type TagStatus, taipei, taipeiDate, taipeiHour } from '@/lib/api';
import { count } from '@/lib/numbers';
import DraftEvidence from './DraftEvidence';
import MethodLink from './MethodLink';
import TagDiscoveryBadges from './TagDiscoveryBadges';

// The details behind TagScopes' two ranks: 爆發力 and its place in the
// 新聞媒體 ranking, spread across outlets, co-occurring tags and long-term
// history. Orange marks a rise and nothing else. What the numbers mean is in
// the footer (TagMethod).
// Orange is what can be pressed; a rise is the darker ink.
const rising = 'font-medium text-zinc-900 dark:text-zinc-100';
export default function TagStatusPanel({ status }: { status: TagStatus }) {
  const r = status.ranking;
  const tiles: Array<{ label: string; value: string; note: string; tone?: string }> = r
    ? [
        {
          label: '爆發力',
          value: r.burst?.toFixed(1) ?? '—',
          note: `新聞媒體 ${r.basisMediaCount} 家中排第 ${r.position}`,
          tone: r.burst !== null && r.burst > r.normalized ? rising : undefined,
        },
        {
          label: '升溫量',
          value: r.signals?.growth != null ? `${r.signals.growth > 0 ? '+' : ''}${r.signals.growth.toFixed(1)}` : '—',
          // The figure in words: the sign is what a reader needs.
          note:
            r.signals?.growth == null
              ? '缺少過往資料'
              : r.signals.growth > 0
                ? '比前幾天升溫'
                : r.signals.growth < 0
                  ? '比前幾天降溫'
                  : '和前幾天持平',
          tone: (r.signals?.growth ?? 0) > 0 ? rising : undefined,
        },
        {
          label: '報導媒體',
          value: `${r.mediaCount} 家`,
          note: `新聞媒體 ${r.basisMediaCount} 家中`,
        },
      ]
    : [];
  return (
    <section
      aria-label="關鍵字狀態"
      className="space-y-3 rounded-xl border border-zinc-300 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 className="text-sm font-medium text-zinc-600 dark:text-zinc-300">關鍵字狀態</h2>
      {r ? (
        <dl className="grid grid-cols-3 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="min-w-0">
              <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t.label}</dt>
              <dd className={`text-lg font-semibold tabular-nums ${t.tone ?? ''}`}>{t.value}</dd>
              <dd className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">{t.note}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-zinc-600 dark:text-zinc-300">目前不在新聞媒體排行榜上。</p>
      )}
      {r && (
        <div className="flex flex-wrap items-center gap-3">
          <TagDiscoveryBadges isNew={r.new} signals={r.signals} firstCollection={status.firstCollection} />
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
          {status.archive.peakDay && ` · 全部歷史單日高峰：${taipeiDate(status.archive.peakDay)}（${count(status.archive.peakCount)} 篇）`}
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
              title={`${count(x.count)} 篇同時提到（${Math.round(x.share * 100)}%）`}
              className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-zinc-800 hover:bg-brand-50 hover:text-brand-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-brand-400"
            >
              {x.tag}
              <span className="ml-1 text-xs text-zinc-600 dark:text-zinc-400">{count(x.count)}</span>
            </Link>
          ))}
        </p>
      )}
      <p className="meta-dots text-xs text-zinc-600 dark:text-zinc-400">
        {r && <span>{taipeiHour(r.hourStart)} 時段的新聞媒體排行榜</span>}
        {status.history && (
          <>
            <span>新聞媒體排行首次上榜 {taipei(status.history.firstHour)}</span>
            <span>
              高峰 {taipei(status.history.maxHour)}（24 小時 {count(status.history.maxCount)} 篇）
            </span>
          </>
        )}
        <span>
          <MethodLink />
        </span>
      </p>
    </section>
  );
}
