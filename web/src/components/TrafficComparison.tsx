'use client';

import { useEffect, useState } from 'react';
import FilterSuggestInput from '@/components/FilterSuggestInput';
import MediaHoverLink from '@/components/MediaHoverLink';
import MediaIcon from '@/components/MediaIcon';
import MethodLink from '@/components/MethodLink';
import SortIndicator from '@/components/SortIndicator';
import TabButtons from '@/components/TabButtons';
import TableScroller, { RowDetails } from '@/components/TableScroller';
import TaiwanShareEditor from '@/components/TaiwanShareEditor';
import TrafficSparkline from '@/components/TrafficSparkline';
import { taipei } from '@/lib/api';
import { mediaNames } from '@/lib/media-names.mts';
import { trafficNumber } from '@/lib/media-traffic.mts';
import { useSession } from '@/lib/session';
import { table } from '@/lib/table-styles';
import { dayText, taipeiDayLabel } from '@/lib/taipei-time';
import {
  type ComparisonData,
  type ComparisonOutlet,
  channelLabels,
  channelShares,
  collectionPoint,
  countryName,
  dailyOutput,
  type MediaOutput,
  overrideTitle,
  percent,
  radarText,
  shortMonth,
  type TaiwanShareOverride,
  type TrafficPoint,
  taiwanBoundText,
  taiwanShare,
  taiwanSortValue,
  taiwanVisits,
  type WeeklyArticles,
  withPerArticle,
} from '@/lib/traffic-comparison.mts';

const control = 'min-h-11 rounded-lg border border-zinc-300 bg-transparent px-2 text-sm dark:border-zinc-700';
type Sort = 'traffic' | 'taiwan' | 'readers' | 'perArticle' | 'twRank' | 'radar' | 'articles' | 'week' | 'name';
type View = 'value' | 'change';

/** Similarweb's rank among all sites in Taiwan; only sites whose largest audience is in Taiwan have one. */
const taiwanRank = (outlet: ComparisonOutlet) =>
  outlet.trafficProfile?.countryRank?.code === 'TW' ? outlet.trafficProfile.countryRank.rank : null;
const radarPosition = (outlet: ComparisonOutlet) =>
  outlet.radar?.rank ?? outlet.radar?.bucket ?? (outlet.radar?.bucketLowerBound != null ? outlet.radar.bucketLowerBound + 1 : null);
/** Change against the source's previous available month; null when either month is missing. */
function monthChange(points: TrafficPoint[] | undefined, months: string[], month: string) {
  const before = months[months.indexOf(month) - 1];
  const now = points?.find((p) => p.month === month)?.traffic;
  const then = before ? points?.find((p) => p.month === before)?.traffic : null;
  return now != null && then ? { change: (now - then) / then, small: then < 100000 } : null;
}
function Change({ value }: { value: number | null }) {
  return (
    <span
      className={
        value == null
          ? 'text-zinc-600 dark:text-zinc-400'
          : value > 0
            ? 'font-medium text-zinc-900 dark:text-zinc-100'
            : value < 0
              ? 'text-zinc-600 dark:text-zinc-400'
              : ''
      }
    >
      {value == null
        ? '—'
        : new Intl.NumberFormat('zh-TW', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' }).format(value)}
    </span>
  );
}

export default function TrafficComparison({
  data,
  weekly,
  output,
  initial,
}: {
  data: ComparisonData;
  /** Past 7 days' articles per media id (/api/v1/media-stats). */
  weekly: Record<string, WeeklyArticles>;
  /** Articles per media id on its measured host (/api/v1/media-output); empty before the first count. */
  output: Record<string, MediaOutput>;
  initial: Record<string, string | undefined>;
}) {
  const [trafficMonth, setTrafficMonth] = useState(
    data.trafficMonths.includes(initial.month ?? '') ? initial.month! : (data.trafficMonths.at(-1) ?? ''),
  );
  const crawlMonth = data.crawlMonths.at(-1) ?? null;
  const [query, setQuery] = useState(initial.q ?? '');
  const [sort, setSort] = useState<Sort>(
    ['traffic', 'taiwan', 'readers', 'perArticle', 'twRank', 'radar', 'articles', 'week', 'name'].includes(initial.sort ?? '')
      ? (initial.sort as Sort)
      : 'traffic',
  );
  const admin = useSession()?.user?.role === 'admin';
  // Corrections saved on this page since it loaded; null means cleared.
  const [edits, setEdits] = useState<Record<string, TaiwanShareOverride | null>>({});
  const taiwanOf = (o: ComparisonOutlet) => taiwanShare(o.trafficProfile, o.media && o.media in edits ? edits[o.media] : o.taiwanOverride);
  // Default to the largest audiences. Preserve explicit links to changes.
  const [view, setView] = useState<View>(initial.view === 'change' ? 'change' : 'value');
  const [ascending, setAscending] = useState(initial.dir === 'asc');
  const recentTrafficMonths = data.trafficMonths.filter((month) => month <= trafficMonth).slice(-3);
  const trafficAt = (outlet: ComparisonOutlet) => outlet.traffic.find((p) => p.month === trafficMonth);
  const readersAt = (outlet: ComparisonOutlet) => taiwanVisits(trafficAt(outlet)?.traffic, taiwanOf(outlet));
  const weekAt = (outlet: ComparisonOutlet) => (outlet.media ? weekly[outlet.media] : undefined);
  // Same figure as /media/'s 每篇分攤造訪, following the chosen month and any correction made here.
  const perArticleOf = (outlet: ComparisonOutlet) => {
    const readers = readersAt(outlet);
    return readers && withPerArticle({ ...readers, month: trafficMonth, title: '' }, dailyOutput(output, outlet, weekAt(outlet)));
  };
  const perArticleAt = (outlet: ComparisonOutlet) => perArticleOf(outlet)?.perArticle;
  const articlesAt = (outlet: ComparisonOutlet) => (crawlMonth ? collectionPoint(outlet, crawlMonth).articles : null);
  const needle = query.trim().toLocaleLowerCase();
  const filtered = data.outlets.filter((o) => `${o.name} ${o.domain ?? ''} ${o.media ?? ''}`.toLocaleLowerCase().includes(needle));
  const trafficValue = (o: ComparisonOutlet) =>
    view === 'change' ? (monthChange(o.traffic, data.trafficMonths, trafficMonth)?.change ?? null) : (trafficAt(o)?.traffic ?? null);
  const metric = (o: ComparisonOutlet): number | string | null => {
    if (sort === 'name') return o.name;
    if (sort === 'articles') return articlesAt(o);
    if (sort === 'week') return weekAt(o)?.last7d ?? null;
    if (sort === 'perArticle') return readersAt(o)?.below ? null : (perArticleAt(o)?.visits ?? null);
    if (sort === 'taiwan') return taiwanSortValue(taiwanOf(o));
    // An upper bound (Taiwan outside the top five) is not a figure to rank by.
    if (sort === 'readers') return readersAt(o)?.below ? null : (readersAt(o)?.visits ?? null);
    if (sort === 'twRank') return taiwanRank(o) == null ? null : -(taiwanRank(o) as number);
    // Smaller Radar positions are more popular, so negate them: descending lists the most popular first.
    if (sort === 'radar') return radarPosition(o) == null ? null : -(radarPosition(o) as number);
    return trafficValue(o);
  };
  filtered.sort((a, b) => {
    const x = metric(a),
      y = metric(b);
    if (x == null || y == null) return x == null && y == null ? a.name.localeCompare(b.name, 'zh-Hant') : x == null ? 1 : -1;
    return (ascending ? 1 : -1) * (typeof x === 'string' ? x.localeCompare(y as string, 'zh-Hant') : x - (y as number));
  });
  useEffect(() => {
    const params = new URLSearchParams({ sort, dir: ascending ? 'asc' : 'desc' });
    if (trafficMonth && trafficMonth !== data.trafficMonths.at(-1)) params.set('month', trafficMonth);
    if (query) params.set('q', query);
    params.set('view', view);
    window.history.replaceState(null, '', `/media/traffic/?${params}`);
  }, [trafficMonth, sort, ascending, query, view, data.trafficMonths]);
  const chooseSort = (value: Sort) => {
    setAscending(sort === value ? !ascending : value === 'name');
    setSort(value);
  };
  const trend =
    recentTrafficMonths.length > 1
      ? `走勢 ${Number(recentTrafficMonths[0].slice(4))}→${Number(recentTrafficMonths.at(-1)?.slice(4))}月`
      : '';
  // One line per header; the month and basis of each column are in its hover text.
  const columns = [
    { key: 'name', label: '媒體', sub: '' },
    {
      key: 'articles',
      label: crawlMonth ? `${Number(crawlMonth.slice(4))}月收錄` : '本站收錄',
      sub: crawlMonth ? `${shortMonth(crawlMonth)} 本站收錄篇數` : '本站收錄篇數',
    },
    { key: 'week', label: '7 天', sub: '近 7 天本站收錄篇數' },
    {
      key: 'traffic',
      label: view === 'change' ? '月造訪變化' : '月造訪',
      sub: ['Similarweb', trafficMonth && shortMonth(trafficMonth), view === 'change' ? '較上月' : '月造訪次數', trend]
        .filter(Boolean)
        .join(' · '),
    },
    { key: 'taiwan', label: '台灣占比', sub: '占造訪量比例 · 最新一期' },
    {
      key: 'readers',
      label: '台灣月造訪',
      sub: [trafficMonth && shortMonth(trafficMonth), '月造訪量 × 台灣占比'].filter(Boolean).join(' · '),
    },
    {
      key: 'perArticle',
      label: '每篇分攤造訪',
      sub: '台灣月造訪 ÷ 當月發稿量（news sitemap 與本站收錄取大者）· 含首頁與舊文，是指數不是讀者數',
    },
    { key: 'twRank', label: '全台排名', sub: 'Similarweb · 在台灣所有網站中的名次 · 最新一期' },
    { key: 'channel', label: '主要導流', sub: '最新一期' },
    { key: 'radar', label: 'Radar 全球', sub: 'Cloudflare Radar 全球排名' },
  ] as const;

  return (
    <section aria-label="媒體流量與收錄清單" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <FilterSuggestInput
          aria-label="搜尋媒體或網域"
          type="search"
          value={query}
          items={data.outlets.map((o) => ({ value: o.name, media: o.media ?? undefined, hint: o.domain ?? undefined }))}
          onValueChange={setQuery}
          placeholder="搜尋媒體或網域"
          wrapperClassName="w-full sm:w-64"
          className={`${control} w-full px-3`}
        />
        <TabButtons
          label="流量顯示方式"
          options={[
            ['value', '月造訪'],
            ['change', '月變化'],
          ]}
          value={view}
          onChange={setView}
        />
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          月份
          <select
            aria-label="Similarweb 月份"
            className={control}
            value={trafficMonth}
            disabled={!data.trafficMonths.length}
            onChange={(e) => {
              setTrafficMonth(e.target.value);
            }}
          >
            {!data.trafficMonths.length && <option value="">尚無資料</option>}
            {data.trafficMonths.toReversed().map((month) => (
              <option key={month} value={month}>
                {shortMonth(month)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="meta-dots text-xs text-zinc-600 dark:text-zinc-400">
        {trafficMonth && filtered.length > 0 && (
          <span role="status">
            {filtered.filter((o) => trafficValue(o) != null).length} / {filtered.length} 家
            {view === 'change' ? '可比較月變化' : '有月造訪資料'}
          </span>
        )}
        <span>整站估算，無法排除非新聞流量</span>
        <span>
          <MethodLink />
        </span>
        {data.generatedAt && <span>收錄統計更新 {taipei(data.generatedAt)}</span>}
      </p>
      <TableScroller compact={[3, 5, 4]} phoneRows={30} unit="家" card label="媒體流量表格，可左右捲動">
        {/* Ten columns: slightly closer together, so all of them fit a 1440 px screen. */}
        <table className="w-full min-w-[40rem] text-sm tabular-nums sm:[&_:is(th,td)]:px-2">
          <thead className="text-xs text-zinc-600 dark:text-zinc-400">
            <tr>
              {columns.map(({ key, label, sub }) => (
                <th
                  scope="col"
                  key={key}
                  aria-sort={key === 'channel' ? undefined : sort === key ? (ascending ? 'ascending' : 'descending') : 'none'}
                  title={sub || undefined}
                  className={key === 'name' ? `${table.leadHead} text-left` : `${table.cell} text-right`}
                >
                  {key === 'channel' ? (
                    <span className="font-medium whitespace-nowrap">{label}</span>
                  ) : (
                    <button type="button" onClick={() => chooseSort(key)} className="min-h-8 font-medium whitespace-nowrap">
                      {label} <SortIndicator active={sort === key} descending={!ascending} />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((outlet) => {
              const shared = outlet.sharedWith && `與${outlet.sharedWith}共用 ${outlet.domain}；整個網域的數字只列在${outlet.sharedWith}`;
              const growth = monthChange(outlet.traffic, data.trafficMonths, trafficMonth);
              const point = trafficAt(outlet),
                count = articlesAt(outlet);
              const profile = outlet.trafficProfile;
              const tw = taiwanOf(outlet);
              const readers = readersAt(outlet);
              const week = weekAt(outlet),
                shareOut = perArticleOf(outlet),
                perArticle = shareOut?.perArticle;
              const channels = channelShares(profile);
              const visitsAtProfile = profile && outlet.traffic.find((p) => p.month === profile.month)?.traffic;
              const taiwanTitle =
                overrideTitle(tw) ??
                (profile &&
                  (tw && 'share' in tw && visitsAtProfile
                    ? `${shortMonth(profile.month)} 台灣估算約 ${Math.round(visitsAtProfile * tw.share).toLocaleString('zh-TW')} 次造訪`
                    : tw && 'below' in tw
                      ? `台灣不在前五大來源國家，占比${taiwanBoundText(tw.below)}`
                      : undefined));
              const identity = (
                <>
                  {outlet.media ? (
                    <MediaIcon media={outlet.media} title={outlet.name} size={20} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800"
                    >
                      {outlet.name.slice(0, 1)}
                    </span>
                  )}
                  <span className="flex min-w-0 items-baseline sm:gap-2 whitespace-nowrap max-sm:flex-col">
                    <span className={`${table.leadText} font-medium`}>{outlet.name}</span>
                    <span className={`domain ${table.leadExtra} ${table.leadText} shrink-[3] text-xs text-zinc-600 dark:text-zinc-400`}>
                      {outlet.domain ??
                        (outlet.media && mediaNames[outlet.media]?.status === 'historical' ? '歷史來源・原網域已停用' : '網域待確認')}
                      {outlet.sourceKind === 'discovery' && ' · 文章發現來源'}
                    </span>
                  </span>
                </>
              );
              return (
                <tr key={outlet.key} data-media={outlet.key} className={`${table.row} border-t border-zinc-200 dark:border-zinc-800`}>
                  <td className={`${table.lead} py-1.5`}>
                    <div className={table.leadBox}>
                      {outlet.media ? (
                        <MediaHoverLink
                          media={outlet.media}
                          title={outlet.name}
                          icon={false}
                          className="flex items-center gap-2 hover:underline"
                        >
                          {identity}
                        </MediaHoverLink>
                      ) : (
                        <div className="flex items-center gap-2" title={outlet.name}>
                          {identity}
                        </div>
                      )}
                    </div>
                    <RowDetails name={outlet.name} />
                  </td>
                  <td className={`${table.num} py-1.5`}>{count == null ? '—' : count.toLocaleString('zh-TW')}</td>
                  <td
                    className={`${table.num} py-1.5 ${week && !week.full ? 'text-zinc-600 dark:text-zinc-400' : ''}`}
                    title={week && !week.full ? '開始收錄還不滿 7 天，數字只涵蓋那幾天' : undefined}
                  >
                    {week ? week.last7d.toLocaleString('zh-TW') : '—'}
                  </td>
                  <td
                    className={`${table.num} py-1.5`}
                    title={
                      shared ??
                      (point?.fromSheet
                        ? `${shortMonth(trafficMonth)} 為 GeneHong 試算表的數值（Similarweb 以百萬計、取到小數兩位）`
                        : outlet.trafficFetchedAt && `${taipeiDayLabel(outlet.trafficFetchedAt)} 更新`)
                    }
                  >
                    <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                      <TrafficSparkline traffic={outlet.traffic} months={recentTrafficMonths} label="Similarweb 估算月造訪量" />
                      <span className="min-w-16">
                        {view === 'change' ? (
                          <>
                            <Change value={growth?.change ?? null} />
                            {growth?.small && <span className="block text-xs font-normal text-zinc-600 dark:text-zinc-400">基數小</span>}
                          </>
                        ) : (
                          trafficNumber(point?.traffic ?? null)
                        )}
                      </span>
                    </div>
                  </td>
                  <td className={`${table.num} py-1.5 whitespace-nowrap`} title={shared ?? taiwanTitle}>
                    {tw && 'override' in tw && tw.override && (
                      <span className="mr-1 rounded bg-amber-100 px-1 text-xs text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        人工校訂
                      </span>
                    )}
                    {tw == null ? '—' : 'share' in tw ? percent(tw.share) : taiwanBoundText(tw.below, 'symbol')}
                    {admin && outlet.media && (
                      <TaiwanShareEditor
                        media={outlet.media}
                        name={outlet.name}
                        share={tw}
                        onSaved={(override) => setEdits((current) => ({ ...current, [outlet.media as string]: override }))}
                      />
                    )}
                  </td>
                  <td
                    className={`${table.num} py-1.5 whitespace-nowrap`}
                    title={
                      shared ??
                      (readers && tw
                        ? 'share' in tw
                          ? `月造訪量 × 台灣占比 ${percent(tw.share)}`
                          : '台灣不在前五大來源國家，最多約此數'
                        : undefined)
                    }
                  >
                    {readers == null ? '—' : `${readers.below ? '< ' : ''}${trafficNumber(readers.visits)}`}
                  </td>
                  <td
                    className={`${table.num} py-1.5 whitespace-nowrap ${readers?.below ? 'text-zinc-600 dark:text-zinc-400' : ''}`}
                    title={shared ?? perArticle?.title ?? shareOut?.perArticleNote}
                  >
                    {perArticle ? `${readers?.below ? '< ' : ''}${trafficNumber(perArticle.visits)}` : '—'}
                  </td>
                  <td
                    className={`${table.num} py-1.5 whitespace-nowrap`}
                    title={
                      shared ??
                      (profile?.countryRank && profile.countryRank.code !== 'TW'
                        ? `主要讀者在${countryName(profile.countryRank.code)}（當地第 ${profile.countryRank.rank.toLocaleString('zh-TW')} 名），沒有台灣名次`
                        : undefined)
                    }
                  >
                    {outlet.sharedWith || taiwanRank(outlet) == null
                      ? '—'
                      : `第 ${(taiwanRank(outlet) as number).toLocaleString('zh-TW')} 名`}
                  </td>
                  <td
                    className={`${table.num} py-1.5 whitespace-nowrap`}
                    title={
                      shared ?? (channels.length ? channels.map(([c, v]) => `${channelLabels[c]} ${percent(v)}`).join('、') : undefined)
                    }
                  >
                    {channels.length ? `${channelLabels[channels[0][0]]} ${percent(channels[0][1])}` : '—'}
                  </td>
                  <td
                    className={`${table.num} py-1.5 whitespace-nowrap`}
                    title={
                      shared ??
                      (outlet.radar &&
                        `${outlet.radar.rank != null ? '精確名次' : '排名級距'}・資料期末 ${dayText(outlet.radar.dateEnd)}・${taipeiDayLabel(outlet.radar.fetchedAt)} 更新`)
                    }
                  >
                    {radarText(outlet.radar)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!filtered.length && <p className="p-8 text-center text-sm text-zinc-600 dark:text-zinc-400">沒有符合條件的媒體。</p>}
      </TableScroller>
    </section>
  );
}
