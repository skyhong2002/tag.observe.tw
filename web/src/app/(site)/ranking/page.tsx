import Link from 'next/link';
import DraftEvidence from '@/components/DraftEvidence';
import FilterChips, { filterChipClass } from '@/components/FilterChips';
import LoadFailure from '@/components/LoadFailure';
import MediaIcons from '@/components/MediaIcons';
import MethodLink from '@/components/MethodLink';
import PendingLabel from '@/components/PendingLabel';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import RankingWordCloud from '@/components/RankingWordCloud';
import { TabRow } from '@/components/SectionTabs';
import SortIndicator from '@/components/SortIndicator';
import Sparkline from '@/components/Sparkline';
import TableScroller from '@/components/TableScroller';
import TagDiscoveryBadges from '@/components/TagDiscoveryBadges';
import { primaryAction } from '@/lib/action-styles';
import {
  type Category,
  fetchCategories,
  fetchMedia,
  fetchRanking,
  type MediaInfo,
  type RankingEntry,
  type RankingGate,
  taipei,
  taipeiClock,
  taipeiDate,
  taipeiHour,
} from '@/lib/api';
import { count } from '@/lib/numbers';
import { rankingCategoryNote, rankingNotice } from '@/lib/ranking-notice.mts';
import { type RankingSearch, rankingHref, rankingQuery } from '@/lib/ranking-query.mts';
import { canonicalQuery, pageMetadata } from '@/lib/seo.mts';
import { table } from '@/lib/table-styles';

export const revalidate = 60;
// Labels added at /admin/media/ have no frozen roster and so no ranking.
const rankedCategories = (all: Category[]) => all.filter((c) => c.ranked !== false);
export async function generateMetadata({ searchParams }: { searchParams: Promise<RankingSearch> }) {
  const { category, order, gate } = rankingQuery(await searchParams);
  const categories = rankedCategories(await fetchCategories());
  const selected = categories.find((c) => c.key === category);
  const key = selected?.key ?? 'all';
  return pageMetadata(
    canonicalQuery('/ranking/', {
      category: key === 'all' ? undefined : key,
      order: order === 'growth' ? order : undefined,
      gate: gate === 'all' ? undefined : gate,
    }),
    `${key === 'all' ? '' : selected?.label + ' · '}${order === 'growth' ? '正在發酵的新聞關鍵字' : '新聞關鍵字排行榜'}`,
    '追蹤新聞熱門關鍵字、分數、爆發力與排名變動；透過文字雲與逐時趨勢，了解各媒體共同關注的話題。',
    true,
  );
}
type Search = RankingSearch;
type Col = 'tag' | 'change' | 'burst' | 'growth' | 'score' | 'count' | 'trend' | 'first' | 'peak' | 'media';
const COLS: Col[] = ['tag', 'burst', 'growth', 'change', 'score', 'count', 'trend', 'first', 'peak', 'media'];
const RELATED_SHOWN = 5;
const CLOUD_WORDS = 500;
/** Category chips that lead the row, last first (indexOf -1 keeps the API's order for the rest). */
const FRONT = new Map(['all', 'green', 'blue'].map((key, index) => [key, index]));
// The cloud draws the top of that list: enough to show the shape of the day; more only shrank the type below reading size.
const CLOUD_SHOWN = 120;

export default async function Home({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  // The footer's @notes/ranking makes the same request for the basis list.
  const { category, order, gate, limit } = rankingQuery(sp);
  const emerging = order === 'growth';
  // Header sort: 爆發力／分數 pick which ranking is fetched; the other columns
  // re-order the rows already shown. Numbers default to descending.
  const sort: Col = COLS.includes(sp.sort as Col) ? (sp.sort as Col) : order;
  const dir = sp.dir === 'asc' || sp.dir === 'desc' ? sp.dir : sort === 'tag' ? 'asc' : 'desc';
  const [categories, media, ranking, cloud] = await Promise.all([
    fetchCategories().then(rankedCategories),
    // Only for outlet names and icons; the ranking stands without them.
    fetchMedia().catch((): MediaInfo => ({})),
    // 首次出現／單日高峰 sort every matching keyword on the server, not just the rows shown.
    fetchRanking(category, order, limit, true, true, {
      gate,
      signals: true,
      archive: true,
      ...(sort === 'first' || sort === 'peak' ? { sort, dir } : {}),
    }).catch(() => null),
    fetchRanking(category, emerging ? 'growth' : 'score', CLOUD_WORDS, false, false, { gate }).catch(() => null),
  ]);
  const current = categories.find((c) => c.key === category);
  // These summaries skip trends, related tags and evidence, and share the
  // ranking fetch cache. Navigation reflects articles without optional gates.
  const [unrestricted, categoryRankings] = await Promise.all([
    ranking?.snapshot.available && gate !== 'all'
      ? fetchRanking(category, order, 1, false, false, { gate: 'all' }).catch(() => null)
      : ranking,
    Promise.all(
      categories.map(async (c) => ({
        ...c,
        ranking: await fetchRanking(c.key, 'burst', 1, false, false, { gate: 'all' }).catch(() => null),
      })),
    ),
  ]);
  const popular =
    ranking?.snapshot.available && emerging && !ranking.entries.length && !unrestricted?.entries.length
      ? (categoryRankings.find((c) => c.key === category)?.ranking ?? null)
      : null;
  const notice = rankingNotice({ category, order, gate, limit }, ranking, unrestricted, popular);
  // Keeps the header sort across category / "more" links; sortLink clears it
  // when returning to the fetched ranking's default order.
  const keep = sp.sort ? { sort: sort, dir } : {};
  const link = (patch: Partial<Search>) => rankingHref({ category, order, gate, limit, ...keep }, patch);
  const sortLink = (col: Col) => {
    const nextDir = sort === col ? (dir === 'asc' ? 'desc' : 'asc') : col === 'tag' ? 'asc' : 'desc';
    const fetched = col === 'growth' || (!emerging && (col === 'burst' || col === 'score')) ? col : order;
    const isDefault = col === fetched && nextDir === 'desc';
    return link({ order: fetched, ...(isDefault ? { sort: undefined, dir: undefined } : { sort: col, dir: nextDir }) });
  };
  const collator = new Intl.Collator('zh-Hant-TW-u-co-stroke');
  const key: Record<Col, (e: NonNullable<typeof ranking>['entries'][number]) => number | string> = {
    tag: (e) => e.tag,
    // New entries sort as the biggest climb; unknowns go last either way.
    change: (e) => (e.new ? Infinity : e.rank24h === null ? -Infinity : e.rank24h - e.rank),
    burst: (e) => e.burst ?? -Infinity,
    growth: (e) => e.signals?.growth ?? -Infinity,
    score: (e) => e.normalized,
    count: (e) => e.count,
    trend: (e) =>
      e.trend?.at(-1)?.average24h != null && e.trend[0]?.average24h != null
        ? e.trend.at(-1)!.average24h! - e.trend[0].average24h
        : -Infinity,
    first: (e) => (e.archive ? Date.parse(e.archive.firstAt) : -Infinity),
    peak: (e) => (e.archive?.peakDay ? Date.parse(e.archive.peakDay) : e.charted ? Date.parse(e.charted.maxHour) : -Infinity),
    media: (e) => Object.keys(e.media).length,
  };
  const rows = ranking
    ? [...ranking.entries].sort((a, b) => {
        const x = key[sort](a),
          y = key[sort](b);
        if (x === -Infinity || y === -Infinity) return x === y ? a.position - b.position : x === -Infinity ? 1 : -1;
        if (x === Infinity || y === Infinity)
          return x === y ? a.position - b.position : (x === Infinity ? -1 : 1) * (dir === 'asc' ? -1 : 1);
        const c = typeof x === 'string' ? collator.compare(x, y as string) : x - (y as number);
        return (dir === 'asc' ? c : -c) || a.position - b.position;
      })
    : [];
  // Ranks run without gaps inside one answer; say so when a row did not arrive instead of leaving a hole unexplained.
  const places = new Set(ranking?.entries.map((e) => e.position));
  const missing =
    sp.sort === 'first' || sp.sort === 'peak'
      ? []
      : Array.from({ length: Math.max(0, ...places) }, (_, i) => i + 1).filter((n) => !places.has(n));
  // Column definitions are in the footer's 資料來源與計算方式 (RankingMethod).
  const Th = ({ col, label, className = '' }: { col: Col; label: string; className?: string }) => (
    <th
      className={`whitespace-nowrap ${table.cell} ${className}`}
      aria-sort={sort === col ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <Link
        href={sortLink(col)}
        scroll={false}
        className={`inline-flex items-center gap-0.5 hover:text-brand-700 ${sort === col ? 'text-zinc-900 dark:text-zinc-100' : ''}`}
      >
        {label}
        <SortIndicator active={sort === col} descending={dir === 'desc'} />
      </Link>
    </th>
  );

  const showMore = ranking && limit < 200 && (ranking.matchedCount ?? ranking.entries.length) > ranking.entries.length && (
    <div className="border-t border-zinc-300 p-3 text-center text-sm dark:border-zinc-800">
      <Link href={link({ limit: String(limit + 50) })} scroll={false} className="text-brand-700 hover:underline dark:text-brand-400">
        <PendingLabel>顯示更多</PendingLabel>
      </Link>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      <TabRow
        label="排行模式"
        scroll={false}
        tabs={[
          ...(
            [
              { label: '熱門排行', value: 'burst' },
              { label: '正在發酵', value: 'growth' },
            ] as const
          ).map((mode) => ({
            href: link({ order: mode.value, sort: undefined, dir: undefined, limit: undefined }),
            label: mode.label,
            current: (mode.value === 'growth') === emerging,
          })),
          { href: '/ranking/new/', label: '新出現' },
        ]}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{emerging ? '正在發酵的新聞關鍵字' : '新聞關鍵字排行榜'}</h1>
          {ranking && (
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {taipeiHour(ranking.snapshot.hourStart)} 時段 · 比較範圍：{category === 'all' ? '' : `「${current?.label}」`}
              {ranking.snapshot.mediaCount ? `${count(ranking.snapshot.mediaCount)} 家固定名單` : '固定名單'} ·{' '}
              {ranking.snapshot.articleCount !== null ? `24 小時 ${ranking.snapshot.articleCount.toLocaleString()} 篇 · ` : ''}更新於{' '}
              {taipei(ranking.snapshot.computedAt)}
            </p>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {/* The same keywords by what they are: people, places, subjects. */}
          <Link
            href="/group/"
            className="inline-flex items-center text-brand-700 hover:underline pointer-coarse:min-h-11 dark:text-brand-400"
          >
            依標籤群組看 →
          </Link>
          {ranking?.snapshot.available && (
            <a href="#ranking-table" className="inline-flex items-center text-brand-700 hover:underline dark:text-brand-400">
              跳到排行表 ↓
            </a>
          )}
          <MethodLink />
        </p>
      </div>
      <FilterChips
        label="跨媒體門檻"
        showLabel
        items={(
          [
            { value: 'all', label: '不限媒體' },
            { value: 'early', label: '早期線索' },
            { value: 'broad', label: '多家跟進' },
          ] as const
        ).map((item) => ({ href: link({ gate: item.value, limit: undefined }), label: item.label, current: gate === item.value }))}
      />
      <FilterChips
        scrollOnPhone
        label="媒體分類"
        // The two camp lists right after 所有媒體: on a phone the row scrolls, and they are what most readers compare.
        items={[...categoryRankings]
          .sort((a, b) => (FRONT.get(a.key) ?? FRONT.size) - (FRONT.get(b.key) ?? FRONT.size))
          .map((c) => ({
            href: link({ category: c.key, limit: undefined }),
            label: c.label,
            current: c.key === category,
            note: rankingCategoryNote(c.ranking) ?? undefined,
          }))}
      />
      {cloud && (
        <PhoneDisclosure tablet label="查看關鍵字雲">
          <RankingWordCloud
            mode={emerging ? 'growth' : 'score'}
            terms={cloud.entries.slice(0, CLOUD_SHOWN).map((e) => ({
              tag: e.tag,
              score: e.normalized,
              burst: e.burst,
              growth: e.signals?.growth ?? null,
              count: e.count,
              media: Object.keys(e.media).length,
              isNew: e.new,
            }))}
          />
        </PhoneDisclosure>
      )}
      {ranking?.snapshot.available && (
        <div id="ranking-table" className="scroll-mt-20 space-y-1">
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
            符合條件 {count(ranking.matchedCount ?? ranking.entries.length)} 個關鍵字 ，名次是在這些關鍵字裡依
            {emerging ? '升溫量' : ranking.order === 'score' ? '分數' : '爆發力'}排的
            {missing.length > 0 && `；第 ${missing.join('、')} 名這次沒有收到資料，所以跳號`}
            {emerging && !!ranking.unknownGrowthCount && ` · ${count(ranking.unknownGrowthCount)} 個因缺少過往資料，暫不列入升溫榜`}
          </p>
          {/* The figures in plain words, next to the table; the full definitions stay in 資料來源與計算方式. */}
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
            {emerging ? (
              <div className="flex gap-1">
                <dt className="font-medium text-zinc-800 dark:text-zinc-200">升溫量</dt>
                <dd>比 3–48 小時前多出的分數，愈大升得愈快</dd>
              </div>
            ) : (
              <div className="flex gap-1">
                <dt className="font-medium text-zinc-800 dark:text-zinc-200">爆發力</dt>
                <dd>分數加上近 48 小時的升幅</dd>
              </div>
            )}
            <div className="flex gap-1">
              <dt className="font-medium text-zinc-800 dark:text-zinc-200">分數</dt>
              <dd>每家媒體都報一篇約 50 分，同一家多報分數遞減</dd>
            </div>
            <div className="flex gap-1">
              <dt className="font-medium text-zinc-800 dark:text-zinc-200">變動</dt>
              <dd>名次和 24 小時前相比</dd>
            </div>
            <div className="flex items-center gap-1">
              <dt className="font-medium text-brand-700 dark:text-brand-400">橘色</dt>
              <dd>正在升溫：數字、走勢、▲ 與文字雲裡的字</dd>
            </div>
          </dl>
        </div>
      )}
      {ranking?.snapshot.available && rows.length > 0 && (
        // Phones sort the cards with the table's own sort links; the current one flips direction.
        <nav aria-label="排序" className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 text-sm [scrollbar-width:none] sm:hidden">
          <span className="shrink-0 text-xs text-zinc-600 dark:text-zinc-400">排序</span>
          {(
            [
              [emerging ? 'growth' : 'burst', emerging ? '升溫量' : '爆發力'],
              ['change', '變動'],
              ['score', '分數'],
              ['count', '篇數'],
              ['media', '媒體家數'],
            ] as const
          ).map(([col, label]) => (
            <Link
              key={col}
              href={sortLink(col)}
              scroll={false}
              aria-current={sort === col ? 'true' : undefined}
              className={`${filterChipClass(sort === col)} shrink-0`}
            >
              {label}
              {sort === col && (dir === 'asc' ? ' ↑' : ' ↓')}
            </Link>
          ))}
        </nav>
      )}
      {ranking?.snapshot.available && rows.length > 0 && <RankingCards rows={rows} emerging={emerging} gate={gate} footer={showMore} />}
      {ranking?.snapshot.available && rows.length > 0 && (
        <TableScroller card className="hidden sm:block" label="關鍵字排行榜表格，可左右捲動" footer={showMore}>
          {/* At 1440 the table fits the 1280 px column: 首次出現 and 相似稿 show from 1536 px up. */}
          <table className="w-full min-w-[76rem] text-sm 2xl:min-w-[94rem]">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
              <tr>
                {/* On phones the rank moves into the sticky keyword cell. */}
                <th className={`hidden w-10 text-right sm:table-cell ${table.cell}`}>#</th>
                <Th col="tag" label="關鍵字" className={table.leadHead} />
                <Th col={emerging ? 'growth' : 'burst'} label={emerging ? '升溫量' : '爆發力'} className="w-24 text-right" />
                <Th col="change" label="變動" className="w-16 text-right" />
                <Th col="score" label="分數" className="w-20 text-right" />
                <Th col="count" label="篇數" className="w-16 text-right" />
                <Th col="trend" label="趨勢" className="w-28" />
                <Th col="first" label="首次出現" className="w-28 hidden 2xl:table-cell" />
                <Th col="peak" label="單日高峰" className="w-36" />
                <th className={`w-[17rem] whitespace-nowrap ${table.cell}`}>一起出現</th>
                <Th col="media" label="媒體" className="w-[22rem]" />
                <th className={`hidden 2xl:table-cell whitespace-nowrap ${table.cell}`}>相似稿</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {rows.map((e) => {
                const delta = e.rank24h === null ? null : e.rank24h - e.rank;
                const related = (e.related ?? []).slice(0, RELATED_SHOWN);
                return (
                  <tr key={e.tag} className={table.row}>
                    <td className={`hidden text-zinc-600 dark:text-zinc-400 sm:table-cell ${table.num}`}>{e.position}</td>
                    <td className={table.lead}>
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <div className={`${table.leadBox} flex items-center gap-2`}>
                          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-400 sm:hidden">
                            {e.position}
                          </span>
                          <Link
                            href={`/tag/${encodeURIComponent(e.tag)}`}
                            className={`${table.leadText} font-medium text-zinc-900 hover:underline dark:text-zinc-100`}
                          >
                            {e.tag}
                          </Link>
                        </div>
                        <TagDiscoveryBadges
                          isNew={e.new}
                          signals={e.signals}
                          firstCollection={e.firstCollection}
                          gate={gate}
                          className={table.leadExtra}
                        />
                      </div>
                    </td>
                    <td
                      className={`${table.num} ${isRising(e) ? 'font-medium text-brand-700 dark:text-brand-400' : 'text-zinc-600 dark:text-zinc-400'}`}
                    >
                      {emerging ? `+${e.signals?.growth?.toFixed(1) ?? '—'}` : (e.burst?.toFixed(1) ?? '—')}
                    </td>
                    <td
                      className={`${table.num} text-xs`}
                      title={delta === null || e.new ? undefined : `分數名次 ${e.rank}，24 小時前第 ${e.rank24h} 名`}
                    >
                      <RankChange entry={e} />
                    </td>
                    <td className={table.num}>{e.normalized.toFixed(1)}</td>
                    <td className={`${table.num} text-zinc-600 dark:text-zinc-400`}>{count(e.count)}</td>
                    <td className="px-2 py-1 sm:px-3">
                      <TrendLine entry={e} />
                    </td>
                    <ArchiveCells entry={e} />
                    <td
                      className={`max-w-0 truncate whitespace-nowrap text-[13px] ${table.cell}`}
                      title={
                        related.length
                          ? related.map((r) => `${r.tag} ${count(r.count)} 篇（${Math.round(r.share * 100)}%）`).join('\n')
                          : undefined
                      }
                    >
                      {related.length ? (
                        related.map((r, i) => (
                          <span key={r.tag}>
                            {i > 0 && <span className="text-zinc-600 dark:text-zinc-400">、</span>}
                            <Link
                              href={`/tag/${encodeURIComponent(r.tag)}`}
                              className="text-zinc-700 hover:text-brand-700 hover:underline dark:text-zinc-300 dark:hover:text-brand-400"
                            >
                              {r.tag}
                            </Link>
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-600 dark:text-zinc-400">—</span>
                      )}
                    </td>
                    <td className={`min-w-[14rem] ${table.cell}`}>
                      <MediaIcons tag={e.tag} media={e.media} info={media} />
                    </td>
                    <td className={`hidden 2xl:table-cell whitespace-nowrap ${table.cell}`}>
                      {e.drafts?.articles ? (
                        <DraftEvidence data={e.drafts} singleLine />
                      ) : (
                        <span className="text-xs text-zinc-600 dark:text-zinc-400">暫無比對資料</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroller>
      )}
      {!ranking && <LoadFailure noindex title="排行暫時無法載入" detail="資料來源沒有回應，不代表沒有上榜的關鍵字。可以重試一次。" />}
      {ranking && notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
        >
          <p>{notice.message}</p>
          {notice.action && (
            <Link
              href={link({
                gate: 'all',
                ...(notice.action === 'popular' ? { order: 'burst' } : {}),
                sort: undefined,
                dir: undefined,
                limit: undefined,
              })}
              scroll={false}
              className={primaryAction}
            >
              <PendingLabel>
                {notice.action === 'popular' ? '查看此分類熱門排行' : emerging ? '顯示此分類全部升溫關鍵字' : '顯示此分類全部關鍵字'}
              </PendingLabel>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** 爆發力 above 分數: the keyword is rising, the one thing the brand orange means on this page. */
const isRising = (e: RankingEntry) => e.burst !== null && e.burst > e.normalized;

function TrendLine({ entry: e, className }: { entry: RankingEntry; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 ${isRising(e) ? 'text-brand-700 dark:text-brand-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
      <Sparkline values={(e.trend ?? []).map((p) => p.average24h)} color="currentColor" className={className} />
    </span>
  );
}

/** ▲ / ▼ / ＝ against the full list 24 hours earlier. */
function RankChange({ entry: e }: { entry: RankingEntry }) {
  const delta = e.rank24h === null ? null : e.rank24h - e.rank;
  if (delta === null) return <span className="text-zinc-600 dark:text-zinc-400">—</span>;
  if (delta > 0) return <span className="text-brand-700 dark:text-brand-400">▲{delta}</span>;
  if (delta < 0) return <span className="text-zinc-600 dark:text-zinc-400">▼{-delta}</span>;
  return <span className="text-zinc-600 dark:text-zinc-400">＝</span>;
}

/**
 * Phones get one card per keyword instead of the wide table: rank, keyword and
 * its badges, the ranking figure with its 24-hour change, then score, article
 * count, outlets and the trend line, so nothing needs a sideways scroll.
 */
function RankingCards({
  rows,
  emerging,
  gate,
  footer,
}: {
  rows: RankingEntry[];
  emerging: boolean;
  gate: RankingGate;
  footer: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white sm:hidden dark:border-zinc-800 dark:bg-zinc-900">
      <p className="flex justify-between border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
        <span>名次・關鍵字（分數・篇數・媒體家數）</span>
        <span>{emerging ? '升溫量' : '爆發力'}・24 小時變動</span>
      </p>
      <ol className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {rows.map((e) => {
          const figure = emerging ? `+${e.signals?.growth?.toFixed(1) ?? '—'}` : (e.burst?.toFixed(1) ?? '—');
          const hot = isRising(e);
          return (
            <li key={e.tag} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-6 shrink-0 text-right text-sm tabular-nums text-zinc-600 dark:text-zinc-400">{e.position}</span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    href={`/tag/${encodeURIComponent(e.tag)}`}
                    className="min-w-0 truncate text-base font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {e.tag}
                  </Link>
                  <TagDiscoveryBadges isNew={e.new} signals={e.signals} firstCollection={e.firstCollection} gate={gate} />
                </div>
                <p className="mt-0.5 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                  分數 {e.normalized.toFixed(1)}・{count(e.count)} 篇・{Object.keys(e.media).length} 家
                </p>
              </div>
              <TrendLine entry={e} className="h-7 w-14" />
              <div className="w-14 shrink-0 text-right tabular-nums">
                <p className={`text-base ${hot ? 'font-semibold text-brand-700 dark:text-brand-400' : 'text-zinc-700 dark:text-zinc-300'}`}>
                  {figure}
                </p>
                <p className="text-xs">
                  <RankChange entry={e} />
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {footer}
    </div>
  );
}

/**
 * 首次出現 and 單日高峰 from the whole archive (tag_history). Until the hourly
 * job has counted a keyword, the peak falls back to this category's chart
 * record, which only goes back to 2026-09-28, and says so.
 */
function ArchiveCells({ entry: e }: { entry: RankingEntry }) {
  const a = e.archive;
  return (
    <>
      <td
        className={`hidden 2xl:table-cell whitespace-nowrap tabular-nums ${table.cell}`}
        title={
          a ? `現存收錄中第一篇帶這個關鍵字的報導刊登於 ${taipeiDate(a.firstAt)} ${taipeiClock(a.firstAt)}（台北時間）` : '尚未算出全部歷史'
        }
      >
        {a ? taipeiDate(a.firstAt) : <span className="text-zinc-600 dark:text-zinc-400">—</span>}
      </td>
      <td
        className={`whitespace-nowrap tabular-nums ${table.cell}`}
        title={
          a?.peakDay
            ? `全部歷史中報導最多的一天（台北時間）：${taipeiDate(a.peakDay)}，${count(a.peakCount)} 篇`
            : e.charted
              ? `全部歷史尚未算好。這是 2026/09/28 起本分類 24 小時篇數最多的時段：${taipeiHour(e.charted.maxHour)}，${count(e.charted.maxCount)} 篇`
              : '尚未算出全部歷史'
        }
      >
        {a?.peakDay ? (
          <>
            {taipeiDate(a.peakDay)}
            <span className="ml-1.5 text-xs text-zinc-600 dark:text-zinc-400">{count(a.peakCount)} 篇</span>
          </>
        ) : e.charted ? (
          <span className="text-zinc-600 dark:text-zinc-400">
            {taipeiDate(e.charted.maxHour)}
            <span className="ml-1.5 text-xs">09/28 起</span>
          </span>
        ) : (
          <span className="text-zinc-600 dark:text-zinc-400">—</span>
        )}
      </td>
    </>
  );
}
