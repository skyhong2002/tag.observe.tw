import type { Metadata } from 'next';
import MyTabs from './MyTabs';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">我的新文易數</h1>
      <MyTabs />
      {/* Lists of follows and saves read best at a column width, with their buttons near the names;
          wide screens put a short guide to the reader pages beside them. */}
      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-6">
        <div className="min-w-0">{children}</div>
        <aside className="mt-8 hidden rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700 lg:mt-0 lg:block dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">這幾頁怎麼用</h2>
          <Guide />
        </aside>
        {/* Below that width the guide would follow every page's content in full: one line, open on request. */}
        <details className="group mt-8 rounded-xl border border-zinc-200 bg-zinc-50 text-sm text-zinc-700 lg:hidden dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 font-semibold text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:text-zinc-100 [&::-webkit-details-marker]:hidden">
            這幾頁怎麼用
            <span aria-hidden="true" className="transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="px-4 pb-4">
            <Guide />
          </div>
        </details>
      </div>
    </div>
  );
}

function Guide() {
  return (
    <dl className="mt-2 space-y-2">
      {[
        ['我的動態', '你追蹤的標籤、媒體、記者與事件最近的報導。'],
        ['追蹤清單', '在標籤、媒體、記者或事件頁按「追蹤」就會出現在這裡。'],
        ['收藏', '文章與事件按「收藏」後可以加註記，只有你看得到。'],
        ['閱讀報告', '查看近 30 天讀過的報導，管理閱讀紀錄。'],
        ['設定', '私人 RSS、閱讀紀錄、深淺色與個人 API 金鑰。'],
      ].map(([name, text]) => (
        <div key={name}>
          <dt className="font-medium">{name}</dt>
          <dd className="text-zinc-600 dark:text-zinc-400">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
