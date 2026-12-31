'use client';
import { useState } from 'react';
import { DAY, dailyPeriod, type Period } from '@/lib/media-trend.mts';
import { taipeiDayKey } from '@/lib/taipei-time';

export const trendInput =
  'min-h-10 min-w-0 field-sizing-content rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const day = (ms: number) => taipeiDayKey(new Date(ms).toISOString());

export default function TrendPeriod({
  initial,
  now,
  event,
  onChange,
}: {
  initial: Period;
  now: number;
  event: boolean;
  onChange: (p: Period) => void;
}) {
  const [preset, setPreset] = useState('original');
  const [error, setError] = useState('');
  const daily = initial.step === DAY;
  const lastDay = day(Math.min(initial.end, now) - DAY);
  const choices = event
    ? (daily ? [3, 7, 14] : [6, 12, 24, 48]).filter((n) => n * initial.step < initial.end - initial.start)
    : [7, 14, 30, 90];
  const unit = event && !daily ? '小時' : '天';
  return (
    <>
      <select
        aria-label="圖表期間"
        className={trendInput}
        value={preset}
        onChange={(e) => {
          const value = e.target.value;
          setPreset(value);
          setError('');
          if (value === 'original') onChange(initial);
          else if (value !== 'custom') {
            const step = event ? initial.step : DAY;
            const end = event ? initial.end : Date.parse(lastDay + 'T00:00:00+08:00') + DAY;
            onChange({ start: end - Number(value) * step, end, step });
          }
        }}
      >
        <option value="original">{event ? '事件期間' : '依頁面期間'}</option>
        {choices.map((n) => (
          <option key={n} value={n}>
            {n} {unit}
          </option>
        ))}
        {(!event || daily) && <option value="custom">自訂日期</option>}
      </select>
      {preset === 'custom' && (
        <form
          className="flex flex-wrap items-center gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const p = dailyPeriod(String(data.get('from')), String(data.get('to')), now);
            if (!p || (event && (p.start < initial.start || p.end > initial.end))) {
              setError(event ? '請選擇事件期間內的完整日期。' : '請選擇最多 90 個完整日，迄日最晚為昨天。');
              return;
            }
            setError('');
            onChange(p);
          }}
        >
          <input
            aria-label="圖表起日"
            type="date"
            className={trendInput}
            name="from"
            required
            min={event ? day(initial.start) : undefined}
            max={event ? lastDay : day(now - DAY)}
            defaultValue={day(Math.min(initial.start, initial.end - DAY))}
          />
          <span>至</span>
          <input
            aria-label="圖表迄日"
            type="date"
            className={trendInput}
            name="to"
            required
            min={event ? day(initial.start) : undefined}
            max={event ? lastDay : day(now - DAY)}
            defaultValue={lastDay}
          />
          <button type="submit" className="min-h-10 px-2 font-medium text-brand-700 dark:text-brand-400">
            套用
          </button>
          {error && <span role="alert">{error}</span>}
        </form>
      )}
    </>
  );
}
