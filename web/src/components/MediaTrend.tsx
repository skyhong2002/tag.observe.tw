'use client';

import { lazy, useEffect, useId, useState } from 'react';
import {
  type Calculation,
  comparison,
  DAY,
  formatTrend,
  type Metric,
  type Outlet,
  outletStyles,
  type Period,
  rankedOutlets,
  readTrend,
  sum,
  type Trend,
  totals,
  values,
} from '@/lib/media-trend.mts';
import { taipeiTime } from '@/lib/taipei-time';
import DeferredChart from './DeferredChart';
import MediaIcon from './MediaIcon';
import TabButtons from './TabButtons';
import TrendStroke from './TrendStroke';

const Plot = lazy(() => import('./MediaTrendPlot'));
const camps = [
  ['blue', '偏藍', '#3688e8'],
  ['green', '偏綠', '#0ca679'],
  ['other', '其他', '#89899a'],
] as const;
const symbols = ['circle', 'rect', 'triangle', 'diamond', 'roundRect'];
const muted = 'text-xs leading-5 text-zinc-600 dark:text-zinc-400';

const trendInput =
  'min-h-10 min-w-0 field-sizing-content rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';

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
  if (!view.times.length || (props.event && !view.outlets.length)) return null;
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
function Comparison({ title, names, event = false, unfiltered, view, filters }: Props & { view: ReturnType<typeof comparison> }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.theme === 'dark');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  const [group, setGroup] = useState<'media' | 'camp'>('media');
  const withinAvailable = !event && !unfiltered;
  const [metric, setMetric] = useState<Metric>(withinAvailable ? 'within' : 'count');
  const pickerId = useId();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>();
  const [hidden, setHidden] = useState<string[]>([]);
  const {
    times,
    period: { start, end, step },
  } = view;
  const hourly = step !== DAY;
  const length = times.length;
  // A daily point already spans 24 hours. Events have no history before their first point.
  const [width, setWidth] = useState(hourly && (!event || length > 24) ? 24 : 1);
  const countCalc = useState<Calculation>('average');
  const withinCalc = useState<Calculation>('average');
  const [calc, setCalc] = metric === 'within' ? withinCalc : countCalc;
  const stamp = (t: string) => taipeiTime(t, true).slice(5, hourly ? 16 : 10);
  const size = metric === 'cumulative' ? 1 : width;
  const ratio = metric === 'share' || metric === 'within';
  // Only extend the input for rolling calculations. The page sets the visible range.
  const first = event ? 0 : size - 1;
  const range = { start: start - first * step, end, step };
  const source = useSeries(range, first ? filters : undefined);
  const baseline = useSeries(range, metric === 'within' ? allArticles : undefined);
  const data = first ? source.rows : view.outlets;
  const error = data === null || (metric === 'within' && baseline.rows === null);
  const ready = data && (metric !== 'within' || baseline.rows);
  const volume = (o: { counts: number[] }) => sum(o.counts.slice(first));
  const outlets = rankedOutlets(data ?? [], first);
  const canPick = group === 'media' && outlets.length > 0;
  const available = picked?.filter((key) => outlets.some((o) => o.media === key));
  // An explicitly empty selection must not restore the default four.
  const chosen = picked?.length === 0 ? picked : available?.length ? available : outlets.slice(0, 4).map((o) => o.media);
  const all = totals(data ?? [], first + length);
  const styles = outletStyles(chosen, dark);
  const rows =
    group === 'camp'
      ? camps.map(([key, name, color]) => ({
          key,
          name,
          color,
          dash: undefined,
          counts: totals(
            (data ?? []).filter((o) => o.camp === key),
            first + length,
          ),
        }))
      : chosen.map((key, i) => ({ key, name: names[key] ?? key, ...styles[i], counts: outlets.find((o) => o.media === key)!.counts }));
  const lines = rows.map((row, i) => {
    const base =
      metric === 'within'
        ? totals(
            (baseline.rows ?? []).filter((o) => (group === 'camp' ? o.camp : o.media) === row.key),
            first + length,
          )
        : all;
    return {
      ...row,
      media: group === 'media' ? row.key : undefined,
      id: group + ':' + row.key,
      symbol: symbols[i % symbols.length],
      data: values(metric, row.counts, base, first, size, calc),
    };
  });
  const visible = lines.filter((l) => !hidden.includes(l.id));
  const shown = visible.length ? visible : lines;
  const span = hourly ? '小時' : '天';
  const windows = (hourly ? [3, 6, 12, 24] : [3, 7, 14, 30]).filter((n) => !event || n <= length);
  const metricName = { count: '篇數', cumulative: '累計篇數', share: '報導份額', within: '媒體內占比' }[metric];
  const calculation = metric === 'share' || calc === 'weighted' ? '加權平均' : calc === 'sum' ? '移動加總' : '移動平均';
  const windowLabel = size === 1 ? '' : `，${size} ${span}${calculation}`;
  return (
    <section id="media-trend" className="min-w-0 scroll-mt-20 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <span className={muted}>
          {taipeiTime(times[0], true).slice(0, hourly ? 16 : 10)} – {stamp(times[times.length - 1])} · 台北時間
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TabButtons
            label="比較對象"
            options={[
              ['media', '個別媒體'],
              ['camp', '媒體傾向'],
            ]}
            value={group}
            onChange={setGroup}
          />
          {canPick && (
            <button
              type="button"
              aria-controls={pickerId}
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((open) => !open)}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 px-1 text-sm font-medium text-brand-700 hover:underline dark:text-brand-400"
            >
              <span aria-hidden="true" className="text-xs">
                {pickerOpen ? '▼' : '▶'}
              </span>
              選擇媒體
            </button>
          )}
        </div>
        <TabButtons
          label="報導量單位"
          options={[['count', '篇數'], ['share', '報導份額'], withinAvailable ? ['within', '媒體內占比'] : ['cumulative', '累計篇數']]}
          value={metric}
          onChange={setMetric}
        />
        {metric !== 'cumulative' && windows.length > 0 && (
          <div className="flex items-center gap-2">
            <select aria-label="移動窗口" className={trendInput} value={width} onChange={(e) => setWidth(Number(e.target.value))}>
              <option value={1}>{hourly ? '每小時原值' : '每日原值'}</option>
              {windows.map((n) => (
                <option value={n} key={n}>
                  {n} {span}窗口
                </option>
              ))}
            </select>
            {width > 1 && metric !== 'share' && (
              <select className={trendInput} aria-label="計算方式" value={calc} onChange={(e) => setCalc(e.target.value as Calculation)}>
                <option value="average">移動平均</option>
                {metric === 'within' ? <option value="weighted">加權平均</option> : <option value="sum">移動加總</option>}
              </select>
            )}
          </div>
        )}
        {canPick && (
          <div
            id={pickerId}
            hidden={!pickerOpen}
            className="grid max-h-56 w-full grid-cols-2 gap-x-3 overflow-y-auto text-sm sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]"
          >
            {outlets.map((o) => {
              const checked = chosen.includes(o.media);
              const name = names[o.media] ?? o.media;
              return (
                <label
                  key={o.media}
                  className="flex min-h-8 min-w-0 cursor-pointer items-center gap-1.5 px-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    className="size-3.5 shrink-0 cursor-pointer accent-brand-700 dark:accent-brand-500"
                    onChange={() => {
                      setPicked(checked ? chosen.filter((k) => k !== o.media) : [...chosen, o.media]);
                      setHidden((keys) => keys.filter((id) => id !== 'media:' + o.media));
                    }}
                  />
                  <MediaIcon media={o.media} title={name} size={16} />
                  <span className="min-w-0 leading-4 wrap-anywhere sm:truncate" title={name}>
                    {name}
                  </span>
                  <span className={muted}>{volume(o)}</span>
                </label>
              );
            })}
          </div>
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
      ) : !(data ?? view.outlets).length ? (
        <p role="status" className="text-sm">
          這段期間沒有收錄符合的報導。
        </p>
      ) : group === 'media' && picked?.length === 0 ? (
        <p role="status" className={muted}>
          請選擇媒體以查看趨勢。
        </p>
      ) : !ready ? (
        <p role="status" className="grid h-64 place-items-center text-sm">
          讀取報導趨勢…
        </p>
      ) : (
        <>
          <div className="rounded-xl border border-zinc-200 px-3 py-4 sm:px-5 dark:border-zinc-800 dark:bg-zinc-900/50">
            <ul className="mb-2 flex max-h-40 flex-wrap gap-x-4 overflow-y-auto text-sm">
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
                      <TrendStroke color={active ? l.color : '#a1a1aa'} dash={l.dash} />
                      {l.media && <MediaIcon media={l.media} title={l.name} size={16} />}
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
            <DeferredChart className="h-64" label={title + '，' + metricName + windowLabel}>
              <Plot dark={dark} lines={shown} labels={times.map(stamp)} ratio={ratio} />
            </DeferredChart>
          </div>
          {!hourly && (
            <details className="text-sm">
              <summary className="w-fit cursor-pointer py-1">每日數據</summary>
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
          )}
        </>
      )}
    </section>
  );
}
