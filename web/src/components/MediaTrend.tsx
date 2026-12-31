'use client';

import { lazy, useEffect, useState } from 'react';
import {
  type Calculation,
  comparison,
  DAY,
  formatTrend,
  type Metric,
  type Outlet,
  type Period,
  readTrend,
  sum,
  type Trend,
  totals,
  values,
} from '@/lib/media-trend.mts';
import { taipeiTime } from '@/lib/taipei-time';
import DeferredChart from './DeferredChart';
import TabButtons from './TabButtons';
import TrendPeriod, { trendInput } from './TrendPeriod';

const Plot = lazy(() => import('./MediaTrendPlot'));
const camps = [
  ['blue', '偏藍', '#3688e8'],
  ['green', '偏綠', '#0ca679'],
  ['other', '其他', '#89899a'],
] as const;
const colors = ['#347fdf', '#e47731', '#0ca679', '#a575de', '#db527c'];
const symbols = ['circle', 'rect', 'triangle', 'diamond', 'roundRect'];
const muted = 'text-xs leading-5 text-zinc-600 dark:text-zinc-400';

type Props = {
  title: string;
  trend: Trend;
  names: Record<string, string>;
  filters?: Record<string, string>;
  event?: boolean;
  unfiltered?: boolean;
  now: number;
};

export default function MediaTrend(props: Props) {
  const view = comparison(props.trend, props.now);
  if (!view.outlets.length || view.times.length < 2) return null;
  return <Comparison key={JSON.stringify([props.title, props.filters, view.period])} {...props} view={view} />;
}

// Keep stale or aborted responses out of a newly selected period.
function useSeries(period: Period, filters: Record<string, string> | undefined) {
  const [result, setResult] = useState<{ key: string; rows: Outlet[] | null }>();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([period, filters, attempt]);
  const { start, end, step } = period;
  useEffect(() => {
    if (!filters) return;
    const controller = new AbortController();
    readTrend({ start, end, step }, filters, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setResult({ key, rows });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, rows: null });
      });
    return () => controller.abort();
  }, [key, start, end, step, filters]);
  return { rows: result?.key === key ? result.rows : undefined, retry: () => retry((n) => n + 1) };
}

const allArticles = {};
function Comparison({ title, names, event = false, unfiltered, view, filters, now }: Props & { view: ReturnType<typeof comparison> }) {
  const [group, setGroup] = useState<'media' | 'camp'>('media');
  const [metric, setMetric] = useState<Metric>('count');
  const [picked, setPicked] = useState<string[]>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [period, setPeriod] = useState(view.period);
  const [width, setWidth] = useState(1);
  const [calc, setCalc] = useState<Calculation>('average');
  const { start, end, step } = period;
  const hourly = step !== DAY;
  const length = (end - start) / step;
  const times = Array.from({ length }, (_, i) => new Date(start + i * step).toISOString());
  const stamp = (t: string) => taipeiTime(t, true).slice(5, hourly ? 16 : 10);
  const size = metric === 'cumulative' ? 1 : width;
  const ratio = metric === 'share' || metric === 'within';
  const from = start - (size - 1) * step;
  const local = event || (step === view.period.step && from >= view.period.start && end <= view.period.end);
  const range = { start: local ? Math.max(view.period.start, from) : from, end, step };
  const first = (start - range.start) / step;
  const source = useSeries(range, local ? undefined : filters);
  const baseline = useSeries(range, metric === 'within' ? allArticles : undefined);
  const offset = (range.start - view.period.start) / step;
  const data = local ? view.outlets.map((o) => ({ ...o, counts: o.counts.slice(offset, offset + first + length) })) : source.rows;
  const error = data === null || (metric === 'within' && baseline.rows === null);
  const ready = data && (metric !== 'within' || baseline.rows);
  const volume = (o: { counts: number[] }) => sum(o.counts.slice(first));
  const outlets = (data ?? []).filter((o) => volume(o) > 0).sort((a, b) => volume(b) - volume(a) || a.media.localeCompare(b.media));
  const available = picked?.filter((key) => outlets.some((o) => o.media === key));
  const chosen = available?.length ? available : outlets.slice(0, 4).map((o) => o.media);
  const all = totals(data ?? [], first + length);
  const rows =
    group === 'camp'
      ? camps.map(([key, name, color]) => ({
          key,
          name,
          color,
          counts: totals(
            (data ?? []).filter((o) => o.camp === key),
            first + length,
          ),
        }))
      : chosen.map((key, i) => ({ key, name: names[key] ?? key, color: colors[i], counts: outlets.find((o) => o.media === key)!.counts }));
  const lines = rows.map((row, i) => {
    const base =
      metric === 'within'
        ? totals(
            (baseline.rows ?? []).filter((o) => (group === 'camp' ? o.camp : o.media) === row.key),
            first + length,
          )
        : all;
    return { ...row, id: group + ':' + row.key, symbol: symbols[i], data: values(metric, row.counts, base, first, size, calc) };
  });
  const visible = lines.filter((l) => !hidden.includes(l.id));
  const shown = visible.length ? visible : lines;
  const span = hourly ? '小時' : '天';
  const windows = (hourly ? [3, 6, 12, 24] : [3, 7, 14, 30]).filter((n) => !event || n * step <= end - view.period.start);
  const description = {
    count: size === 1 ? '各時段收錄的報導篇數' : `含當期的 ${size} ${span}移動${calc === 'average' ? '平均' : '加總'}`,
    cumulative: '從圖表起點累計的報導篇數',
    share: '占全部符合條件報導的比例，隱藏媒體不影響分母',
    within: '符合條件的篇數 ÷ 該媒體或群組同期全部收錄篇數',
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
      <div className="flex flex-wrap items-center gap-2">
        <TrendPeriod
          initial={view.period}
          now={now}
          event={event}
          onChange={(p) => {
            if (p.step !== step || (event && width * p.step > p.end - view.period.start)) setWidth(1);
            setPeriod(p);
          }}
        />
        {metric !== 'cumulative' && windows.length > 0 && (
          <>
            <select aria-label="移動窗口" className={trendInput} value={width} onChange={(e) => setWidth(Number(e.target.value))}>
              <option value={1}>{hourly ? '每小時原值' : '每日原值'}</option>
              {windows.map((n) => (
                <option value={n} key={n}>
                  {n} {span}窗口
                </option>
              ))}
            </select>
            {width > 1 && !ratio && (
              <select className={trendInput} aria-label="計算方式" value={calc} onChange={(e) => setCalc(e.target.value as Calculation)}>
                <option value="average">移動平均</option>
                <option value="sum">移動加總</option>
              </select>
            )}
          </>
        )}
        {group === 'media' && outlets.length > 1 && (
          <details className="text-sm open:w-full">
            <summary className="w-fit cursor-pointer px-2 py-2 font-medium text-brand-700 dark:text-brand-400">選擇媒體</summary>
            <p className={muted}>最多 5 家，依圖表期間的總篇數排序。</p>
            <div className="mt-2 grid max-h-56 grid-cols-2 gap-x-3 overflow-auto rounded-lg border border-zinc-200 p-3 sm:grid-cols-3 lg:grid-cols-4 dark:border-zinc-700">
              {outlets.map((o) => {
                const checked = chosen.includes(o.media);
                return (
                  <label key={o.media} className="flex min-h-11 items-center gap-2 has-disabled:opacity-60">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={checked ? chosen.length === 1 : chosen.length >= 5}
                      onChange={() => {
                        setPicked(checked ? chosen.filter((k) => k !== o.media) : [...chosen, o.media]);
                        setHidden((keys) => keys.filter((id) => id !== 'media:' + o.media));
                      }}
                    />
                    {names[o.media] ?? o.media} <span className={muted}>{volume(o)}</span>
                  </label>
                );
              })}
            </div>
          </details>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm">
          趨勢讀取失敗。
          <button
            type="button"
            className="underline"
            onClick={() => {
              if (data === null) source.retry();
              if (baseline.rows === null) baseline.retry();
            }}
          >
            重試
          </button>
        </p>
      ) : !ready ? (
        <p role="status" className="grid h-64 place-items-center text-sm">
          讀取報導趨勢…
        </p>
      ) : !outlets.length ? (
        <p role="status" className="text-sm">
          這段期間沒有收錄符合的報導。
        </p>
      ) : (
        <>
          <div className="rounded-xl border border-zinc-200 px-3 py-4 sm:px-5 dark:border-zinc-800 dark:bg-zinc-900/50">
            <ul className="mb-2 flex flex-wrap gap-x-5 text-sm">
              {lines.map((l) => {
                const active = shown.includes(l);
                return (
                  <li key={l.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      disabled={active && shown.length === 1}
                      title={active && shown.length === 1 ? '至少保留一條線' : active ? '隱藏這條線' : '顯示這條線'}
                      className="flex min-h-10 items-center gap-1.5 aria-[pressed=false]:opacity-60 hover:underline"
                      onClick={() => {
                        const keep = hidden.filter((k) => !lines.some((line) => line.id === k));
                        const off = lines.filter((line) => (line === l ? active : !shown.includes(line)));
                        setHidden([...keep, ...off.map((line) => line.id)]);
                      }}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: active ? l.color : '#a1a1aa' }} />
                      <span className={active ? '' : 'line-through'}>{l.name}</span>
                      <span className={muted}>
                        <span className="sr-only">期間合計</span>
                        {volume(l).toLocaleString('zh-TW')} 篇
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <DeferredChart className="h-64" label={title + '，' + description}>
              <Plot lines={shown} labels={times.map(stamp)} ratio={ratio} />
            </DeferredChart>
            <p className={muted}>
              {ratio && size > 1 && `最近 ${size} ${span}合計，`}
              {description}。{event && first < size - 1 && '事件起始資料不足時留空。'}
              {ratio && '分母為零時留空。'}
              {event ? '依事件所列報導去重統計，每日最多取 400 筆。' : '收錄可能不完整，零篇表示本站未收錄符合的報導。'}
            </p>
          </div>

          <details className="text-sm">
            <summary className="w-fit cursor-pointer py-1">{hourly ? '逐時' : '每日'}數據</summary>
            <div className="max-h-72 overflow-auto">
              <table className="w-full whitespace-nowrap text-right tabular-nums">
                <thead className="sticky top-0 bg-zinc-100 dark:bg-zinc-900">
                  <tr>
                    <th className="p-2 text-left">時間</th>
                    {shown.map((l) => (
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
                      {shown.map((l) => (
                        <td key={l.key} className="p-2">
                          {formatTrend(l.data[i], ratio)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
