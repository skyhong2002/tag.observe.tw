'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CAMP_FILL, CAMP_LABEL } from '@/components/CampBar';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { count } from '@/lib/numbers';
import { readerFetch, savePrefs, when } from '@/lib/reader';
import { asRequestError } from '@/lib/request';
import { useLoad } from '@/lib/use-load';
import { button, card, Loading, primary } from '../ReaderGate';

type Camp = 'blue' | 'green' | 'other';
type Report = {
  enabled: boolean;
  days: number;
  total: number;
  media: Array<{ media: string; title: string; count: number; camp: 'blue' | 'green' | null }>;
  camps: Record<Camp, number>;
  countries: Array<{ country: string; count: number }>;
  tags: Array<{ tag: string; count: number }>;
  daily: Array<{ day: string; count: number }>;
  recent: Array<{ id: number; media: string; mediaTitle: string; title: string; url: string; readAt: string }>;
};
const CAMPS: Camp[] = ['green', 'other', 'blue'];
const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

// 閱讀報告: opt-in. Only articles opened on this site (/article/<id>/) while
// signed in are counted; turning it off deletes the record (app/src/reader/routes.ts).
export default function Reading() {
  const { data: report, error, reload } = useLoad('report', () => readerFetch<Report>('/auth/me/history/report'));
  const [busy, setBusy] = useState(false);
  /** Why the last button did nothing; the report itself stays. */
  const [problem, setProblem] = useState('');
  const run = async (what: string, action: () => Promise<unknown>) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
      await reload();
    } catch (err) {
      setProblem(`${what}。${asRequestError(err).message}`);
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (on: boolean) => {
    if (!on && !confirm('關閉後會刪除目前所有閱讀紀錄，確定嗎？')) return;
    await run(on ? '閱讀紀錄沒有開啟' : '閱讀紀錄沒有關閉，紀錄也還在', () => savePrefs({ history: on }));
  };
  const clear = async () => {
    if (!confirm('刪除所有閱讀紀錄？閱讀報告會從零開始。')) return;
    await run('閱讀紀錄沒有清除', () => readerFetch('/auth/me/history', { method: 'DELETE' }));
  };
  // An expired session is explained by the card above (ReaderGate).
  if (!report && error)
    return error.status === 401 ? null : <ErrorState inline title="閱讀報告暫時無法載入" error={error} retry={reload} />;
  if (!report) return <Loading />;
  const on = report.enabled;
  const outlets = report.media.toSorted((a, b) => b.count - a.count);
  const top = outlets[0]?.count || 1;
  return (
    <div className="space-y-8">
      <section className={`${card} p-4`}>
        <p className="font-medium">閱讀紀錄：{on ? '開啟' : '關閉'}</p>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          開啟後，你登入時在本站打開的文章頁會記下來（只有你看得到），用來統計近 {report.days}{' '}
          天讀了哪些媒體、陣營與主題。到原站閱讀不會被記錄。關閉時會一併刪除所有紀錄。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {on ? (
            <>
              <button type="button" className={button} disabled={busy} onClick={() => toggle(false)}>
                關閉並刪除紀錄
              </button>
              <button type="button" className={button} disabled={busy || !report.total} onClick={clear}>
                只清除紀錄
              </button>
            </>
          ) : (
            <button type="button" className={primary} disabled={busy} onClick={() => toggle(true)}>
              開啟閱讀紀錄
            </button>
          )}
        </div>
        {problem && (
          <p role="alert" className="mt-3 text-red-700 dark:text-red-400">
            {problem}
          </p>
        )}
      </section>

      {error && error.status !== 401 && <ErrorState inline title="報告沒有更新，下面是稍早的內容" error={error} retry={reload} />}
      {on && !report.total && (
        <EmptyState title="還沒有紀錄" actions={[{ href: '/article/', label: '看最新文章' }]}>
          <p>之後登入時在本站打開文章頁，就會出現在這裡。</p>
        </EmptyState>
      )}
      {report.total > 0 && (
        <>
          <section>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">近 {report.days} 天讀了</p>
            <p className="text-4xl font-semibold tabular-nums">
              {count(report.total)}
              <span className="ml-1 text-base font-normal text-zinc-600 dark:text-zinc-400">篇，來自 {report.media.length} 家媒體</span>
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold">陣營分布</h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">依本站的媒體標籤（偏藍／偏綠），其餘算「其他」。</p>
            <div
              className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded"
              role="img"
              aria-label={CAMPS.map((c) => `${CAMP_LABEL[c]} ${pct(report.camps[c], report.total)}%`).join('、')}
            >
              {CAMPS.filter((c) => report.camps[c]).map((c) => (
                <span
                  key={c}
                  className={CAMP_FILL[c]}
                  style={{ width: `${pct(report.camps[c], report.total)}%` }}
                  title={`${CAMP_LABEL[c]} ${count(report.camps[c])} 篇`}
                />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {CAMPS.map((c) => (
                <li key={c} className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-sm ${CAMP_FILL[c]}`} aria-hidden="true" />
                  {CAMP_LABEL[c]}{' '}
                  <span className="tabular-nums text-zinc-600 dark:text-zinc-400">
                    {count(report.camps[c])} 篇（{pct(report.camps[c], report.total)}%）
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid gap-8 md:grid-cols-2">
            <section>
              <h2 className="text-lg font-semibold">媒體</h2>
              <ul className="mt-3 space-y-1.5 text-sm">
                {outlets.slice(0, 15).map((m) => (
                  <li
                    key={m.media}
                    className="grid grid-cols-[minmax(0,8rem)_3rem_1fr_3rem] items-center gap-2"
                    title={`${m.title} ${count(m.count)} 篇`}
                  >
                    <Link href={`/media/${encodeURIComponent(m.media)}/`} className="content-center min-h-11 truncate hover:underline">
                      {m.title}
                    </Link>
                    <span className="flex items-center gap-1 text-xs">
                      <span aria-hidden="true" className={`size-2 rounded-sm ${CAMP_FILL[m.camp ?? 'other']}`} />
                      {CAMP_LABEL[m.camp ?? 'other']}
                    </span>
                    <span
                      className="h-2 rounded-r bg-brand-600 dark:bg-brand-500"
                      style={{ width: `${Math.max(4, (m.count / top) * 100)}%` }}
                    />
                    <span className="text-right tabular-nums text-zinc-600 dark:text-zinc-400">{count(m.count)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2 className="text-lg font-semibold">常讀主題</h2>
              <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                {report.tags.map((t) => (
                  <li key={t.tag}>
                    <Link
                      href={`/tag/${encodeURIComponent(t.tag)}/`}
                      className="inline-flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 hover:text-brand-700 dark:bg-zinc-800"
                    >
                      #{t.tag}
                      <span className="text-xs tabular-nums text-zinc-600 dark:text-zinc-400">{count(t.count)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <h2 className="mt-6 text-lg font-semibold">來源國家</h2>
              <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
                {report.countries.map((c) => `${c.country} ${pct(c.count, report.total)}%`).join('、')}
              </p>
            </section>
          </div>

          <section>
            <h2 className="text-lg font-semibold">最近讀過</h2>
            <NewsList className="mt-3 text-sm">
              {report.recent.map((r) => (
                <li key={r.id} className="news-row py-2">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    {r.mediaTitle} · {when(r.readAt)} 讀
                  </p>
                  <Link href={`/article/${r.id}/`} className="news-title block font-medium hover:underline">
                    <Phrases text={r.title} />
                  </Link>
                  <SourceLink url={r.url} showUrl />
                </li>
              ))}
            </NewsList>
          </section>
        </>
      )}
    </div>
  );
}
