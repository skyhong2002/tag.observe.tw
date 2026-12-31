'use client';

import { lazy, useEffect, useState } from 'react';
import { comparison, type Metric, sum, type Trend, totals, values } from '@/lib/media-trend.mts';
import { taipeiTime } from '@/lib/taipei-time';
import DeferredChart from './DeferredChart';
import TabButtons from './TabButtons';

const Plot = lazy(() => import('./MediaTrendPlot'));
const camps = [
  ['blue', '偏藍', '#3688e8'],
  ['green', '偏綠', '#0ca679'],
  ['other', '其他', '#89899a'],
] as const;
const colors = ['#347fdf', '#e47731', '#0ca679', '#a575de', '#db527c'];
const muted = 'text-xs leading-5 text-zinc-600 dark:text-zinc-400';

type Props = {
  title: string;
  trend: Trend;
  names: Record<string, string>;
  event?: boolean;
  unfiltered?: boolean;
  now: number;
};

export default function MediaTrend(props: Props) {
  const view = comparison(props.trend, props.now);
  if (!view.outlets.length || view.times.length < 2) return null;
  const key = [props.title, props.trend.since, props.trend.until, props.unfiltered, ...view.outlets.map((o) => o.media)];
  return <Comparison key={JSON.stringify(key)} {...props} view={view} />;
}

function Comparison({ title, trend, names, event, unfiltered, view }: Props & { view: ReturnType<typeof comparison> }) {
  const { times, outlets, first, end } = view;
  const [group, setGroup] = useState<'media' | 'camp'>('media');
  const [metric, setMetric] = useState<Metric>('count');
  const [picked, setPicked] = useState(() => outlets.slice(0, 4).map((o) => o.media));
  const [baseline, setBaseline] = useState<Trend | null>(null);
  const [failed, setFailed] = useState(false);
  const { since, until, unit } = trend;
  // The all-article denominator is the only additional search. Only readers
  // choosing this scale pay for it, once for the exact same window.
  useEffect(() => {
    if (metric !== 'within' || baseline) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ since, until, trend: '1', facets: '1', limit: '1' });
    setFailed(false);
    fetch('/api/v1/articles?' + params, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) })
      .then(async (response) => {
        const data: Trend | undefined = response.ok ? (await response.json()).facets?.trend : undefined;
        if (!data || data.unit !== unit || data.since !== since || data.until !== until) throw Error();
        if (!controller.signal.aborted) setBaseline(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [metric, baseline, since, until, unit]);
  const hourly = unit === 'hour';
  const stamp = (t: string) => taipeiTime(t, true).slice(5, hourly ? 16 : 10);
  const all = totals(outlets, times.length);
  const rows =
    group === 'camp'
      ? camps.map(([key, name, color]) => ({
          key,
          name,
          color,
          counts: totals(
            outlets.filter((o) => o.camp === key),
            times.length,
          ),
        }))
      : picked.map((key, i) => ({ key, name: names[key] ?? key, color: colors[i], counts: outlets.find((o) => o.media === key)!.counts }));
  const lines = rows.map((row) => {
    const base =
      metric === 'within'
        ? totals(
            baseline?.outlets
              .filter((o) => (group === 'camp' ? o.camp : o.media) === row.key)
              .map((o) => ({ ...o, counts: o.counts.slice(first, end) })) ?? [],
            times.length,
          )
        : all;
    return { ...row, data: values(metric, row.counts, base) };
  });
  const ratio = metric === 'share' || metric === 'within';
  const description = {
    count: '各時段收錄的報導篇數',
    cumulative: '從圖表起點累計的報導篇數',
    share: '該時段占全部符合條件報導的比例，選取媒體不影響分母',
    within: '該時段符合條件的篇數 ÷ 該媒體或群組同期全部收錄篇數',
  }[metric];
  return (
    <section id="media-trend" className="min-w-0 scroll-mt-20 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <span className={muted}>
          {taipeiTime(times[0], true).slice(0, hourly ? 16 : 10)} – {stamp(times[times.length - 1])} · 台北時間 · 僅列完整
          {hourly ? '小時' : '日'}
        </span>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <TabButtons
          label="比較對象"
          options={[
            ['media', '個別媒體'],
            ['camp', '媒體傾向'],
          ]}
          value={group}
          onChange={setGroup}
        />
        <TabButtons
          label="報導量單位"
          options={[['count', '篇數'], ['share', '報導份額'], event || unfiltered ? ['cumulative', '累計篇數'] : ['within', '媒體內占比']]}
          value={metric}
          onChange={setMetric}
        />
      </div>
      {group === 'media' && (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-1 font-medium text-brand-700 dark:text-brand-400">
            選擇媒體（已選 {picked.length} 家，最多 5 家）
          </summary>
          <div className="mt-2 grid max-h-56 grid-cols-2 gap-x-3 overflow-auto rounded-lg border border-zinc-200 p-3 sm:grid-cols-3 lg:grid-cols-4 dark:border-zinc-700">
            {outlets.map((o) => {
              const checked = picked.includes(o.media);
              return (
                <label key={o.media} className="flex min-h-11 items-center gap-2 has-disabled:opacity-60">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={checked ? picked.length === 1 : picked.length >= 5}
                    onChange={() => setPicked(checked ? picked.filter((k) => k !== o.media) : [...picked, o.media])}
                  />
                  {names[o.media] ?? o.media} <span className={muted}>{sum(o.counts)}</span>
                </label>
              );
            })}
          </div>
        </details>
      )}
      <div className="rounded-xl border border-zinc-200 px-3 py-4 sm:px-5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {lines.map((l) => (
            <li key={l.key} className="flex min-w-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.color }} />
              {l.name}
              <span className={muted}>{sum(l.counts).toLocaleString('zh-TW')} 篇</span>
            </li>
          ))}
        </ul>
        {metric === 'within' && !baseline ? (
          <p role="status" className="grid h-64 place-items-center text-sm">
            {failed ? '無法取得同期收錄量，請切換單位後重試。' : '讀取同期收錄量…'}
          </p>
        ) : (
          <DeferredChart className="h-64" label={title + '，' + description}>
            <Plot lines={lines} labels={times.map(stamp)} ratio={ratio} />
          </DeferredChart>
        )}
        <p className={muted}>
          {description}。{ratio && '分母為零時留空。'}
          {event ? '依事件所列報導去重統計，每日最多取 400 筆。' : '收錄可能不完整，零篇表示本站未收錄符合的報導。'}
        </p>
      </div>
      {!(metric === 'within' && !baseline) && (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-1">{hourly ? '逐時' : '每日'}數據</summary>
          <div className="max-h-72 overflow-auto">
            <table className="w-full whitespace-nowrap text-right tabular-nums">
              <thead className="sticky top-0 bg-zinc-100 dark:bg-zinc-900">
                <tr>
                  <th className="p-2 text-left">時間</th>
                  {lines.map((l) => (
                    <th key={l.key} className="p-2">
                      {l.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {times.map((t, i) => (
                  <tr key={t}>
                    <th className="p-2 text-left font-normal">{stamp(t)}</th>
                    {lines.map((l) => (
                      <td key={l.key} className="p-2">
                        {l.data[i] === null ? '—' : ratio ? l.data[i].toFixed(1) + '%' : l.data[i]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
