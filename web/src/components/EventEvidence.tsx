'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { taipei } from '../lib/api';
import type { Article, EvidenceGroup, EvidenceResponse } from '../lib/evidence-types.mts';
import SourceLink from './SourceLink';

type Match = EvidenceGroup['matches'][number];
const pageSize = 12;
const muted = 'text-zinc-600 dark:text-zinc-400';
const accent = 'text-brand-700 dark:text-brand-400';
const action = `inline-flex min-h-11 items-center rounded-md px-2 font-medium hover:underline ${accent}`;

function ArticleSource({ article }: { article: Article }) {
  // Some historical articles no longer have a public reading page.
  return /^https?:\/\//i.test(article.url) ? (
    <div>
      <SourceLink
        url={article.url}
        label={article.title}
        className="text-sm whitespace-normal! font-medium text-zinc-950! hover:underline dark:text-zinc-100!"
      />
      <div>
        <SourceLink url={article.url} showUrl />
      </div>
    </div>
  ) : (
    <span className="font-medium">{article.title}</span>
  );
}

function TopicRow({ match, articles, shared }: { match: Match; articles: Map<number, Article>; shared: Set<string> }) {
  const { topic, reasons, uncertainties, articleIds } = match;
  // The matcher puts the strongest supporting headlines first. Don't repeat
  // the entire news list for each recurring hourly topic.
  const examples = articleIds
    .slice(0, 3)
    .map((id) => articles.get(id))
    .filter((a) => a !== undefined);
  return (
    <div className="space-y-1 rounded-lg bg-brand-50 px-3 py-2 dark:bg-brand-950/40">
      <div className={`flex flex-wrap items-center gap-x-2 text-xs ${accent}`}>
        <span className="font-semibold">有影 AI 議題</span>
        <time className="tabular-nums" dateTime={topic.hourAt}>
          議題時段 {taipei(topic.hourAt).replace(/:00$/, ' 時')}
        </time>
        <SourceLink url={topic.source} label="有影原文" className="text-xs" />
      </div>
      <p className="font-semibold">{topic.title}</p>
      {topic.videos.map((video) => (
        <div key={video.url} className="flex flex-wrap items-center gap-x-2">
          <SourceLink
            url={video.url}
            label={['YouTube 代表影片', video.channel, video.title].filter(Boolean).join(' · ')}
            className="min-h-11! whitespace-normal! font-medium text-brand-800! underline underline-offset-4 dark:text-brand-300!"
          />
          <span className={`text-xs ${muted}`}>
            {shared.has(video.url) && '同一影片出現在多則議題中 · '}
            {video.publishedAt ? <time dateTime={video.publishedAt}>影片發布於 {taipei(video.publishedAt)}</time> : '影片發布時間未知'}
          </span>
        </div>
      ))}
      {!topic.videos.length && <p className={`text-xs ${muted}`}>未提供代表影片連結</p>}
      <p className="text-[13px] leading-relaxed">
        {examples.length > 1 ? '首篇對照的配對原因' : '配對原因'}：{reasons.join('、')}
      </p>
      {uncertainties.length > 0 && <p className={`text-[13px] leading-relaxed ${muted}`}>待確認：{uncertainties.join('、')}</p>}
      {examples.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-[13px] font-medium">
            代表對照報導（
            {articleIds.length > examples.length ? `列出 ${examples.length} 篇，共 ${articleIds.length} 篇` : `${examples.length} 篇`}）
          </summary>
          <ul className="space-y-2 pb-1">
            {examples.map((a) => (
              <li key={a.id}>
                <p className={`text-xs ${muted}`}>
                  {a.outlet} · <time dateTime={a.publishedAt}>{taipei(a.publishedAt)}</time>
                </p>
                <ArticleSource article={a} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Timeline({ group }: { group: EvidenceGroup }) {
  const [onlyTopics, setOnlyTopics] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const list = useRef<HTMLOListElement>(null);
  const videos = new Set<string>();
  const shared = new Set<string>();
  for (const { topic } of group.matches) {
    for (const video of topic.videos) {
      if (videos.has(video.url)) shared.add(video.url);
      videos.add(video.url);
    }
  }
  const articles = new Map(group.articles.map((a) => [a.id, a]));
  const rows = [
    ...group.matches.map((match) => ({ key: `t-${match.topic.id}`, at: Date.parse(match.topic.hourAt), match })),
    ...(onlyTopics ? [] : group.articles.map((article) => ({ key: `a-${article.id}`, at: Date.parse(article.publishedAt), article }))),
  ].sort((a, b) => b.at - a.at);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 id="evidence-timeline" tabIndex={-1} className="scroll-mt-20 font-semibold" aria-live="polite">
          {group.label}
        </h3>
        {group.matches.length > 0 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={onlyTopics}
              onChange={(e) => {
                setOnlyTopics(e.target.checked);
                setLimit(pageSize);
              }}
            />
            只看有影議題
          </label>
        )}
      </div>
      <p className={`text-xs ${muted}`}>
        {group.articles.length} 篇新聞 · {group.matches.length} 則議題 · 台北時間，由新到舊
      </p>
      <ol ref={list} className="mt-3 ml-1.5 space-y-4 border-l border-zinc-300 pl-4 dark:border-zinc-700">
        {rows.slice(0, limit).map((row) => (
          <li key={row.key} tabIndex={-1} className="relative scroll-mt-20">
            <span
              aria-hidden="true"
              className={`absolute top-1.5 -left-[21.5px] size-2.5 rounded-full ${'match' in row ? 'bg-brand-600' : 'bg-zinc-400'}`}
            />
            {'match' in row ? (
              <TopicRow match={row.match} articles={articles} shared={shared} />
            ) : (
              <>
                <p className={`flex flex-wrap gap-x-2 text-xs ${muted}`}>
                  <span>{row.article.outlet}</span>
                  <time className="tabular-nums" dateTime={row.article.publishedAt}>
                    刊登於 {taipei(row.article.publishedAt)}
                  </time>
                </p>
                <ArticleSource article={row.article} />
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
        {limit < rows.length && (
          <button
            type="button"
            className={action}
            onClick={() => {
              setLimit(limit + pageSize);
              requestAnimationFrame(() => {
                const first = list.current?.children[limit];
                if (first instanceof HTMLElement) first.focus();
              });
            }}
          >
            再看 {Math.min(pageSize, rows.length - limit)} 筆（剩 {rows.length - limit} 筆）
          </button>
        )}
        <a href="#evidence" className={`ml-auto ${action}`}>
          回到子事件 ↑
        </a>
      </div>
    </div>
  );
}

export function EvidenceResults({ data, retry }: { data: EvidenceResponse; retry?: ReactNode }) {
  const [index, setIndex] = useState(0);
  const groups = [...data.groups].sort((a, b) => Number(!a.matches.length) - Number(!b.matches.length));
  if (data.unmatched.length) {
    groups.push({ id: 'unmatched', label: '未歸入子事件的報導', articles: data.unmatched, matches: [] });
  }
  if (!groups.length) return <p role="status">這個事件還沒有可供比對的新聞。</p>;
  const current = groups[index];
  const status = {
    unavailable: '暫時無法取得有影議題，仍可瀏覽新聞。',
    empty: '這段期間查無有影議題。',
    partial: '有影議題可能不完整，建議稍後再試。',
    ok: !data.groups.length
      ? '新聞線索不足，暫時無法分出子事件。'
      : !groups[0].matches.length
        ? '目前沒有足夠線索把新聞與有影議題配對。'
        : '',
  };
  return (
    <div className="space-y-4">
      <div className={`space-y-1 text-[13px] leading-relaxed ${muted}`}>
        <p>
          以新聞標題比對前後 24 小時的 YouTube 影片議題（由「有影」以 AI
          彙整），可能誤配或漏配。同場活動的不同進展也可能被分在一起。議題時段由有影彙整，並非影片發布時間。先後順序不代表引用關係。
        </p>
        {data.dates.length > 0 && (
          <p>
            比對日期（台北）：{data.dates.join('、')}
            {data.truncated && '。最多納入 300 篇新聞，以主要標籤重疊較多者優先，同分取最新。最多比對報導較多的 3 天。'}
          </p>
        )}
        <p role="status" className="font-medium text-zinc-900 dark:text-zinc-100">
          {status[data.status]}
          {data.stale && '有影資料使用先前快取，可能尚未更新。'}
        </p>
        {(data.status === 'unavailable' || data.status === 'partial' || data.stale) && retry && <div>建議一分鐘後再試。{retry}</div>}
      </div>
      <div className={groups.length > 1 ? 'grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)] md:gap-6' : ''}>
        {groups.length > 1 && (
          <>
            <label className="grid min-w-0 grid-cols-1 gap-1 font-medium md:hidden">
              切換子事件（共 {data.groups.length} 個）
              <select
                value={index}
                onChange={(event) => setIndex(Number(event.target.value))}
                className="min-h-11 w-full min-w-0 truncate rounded-lg border border-zinc-300 bg-white pl-3 dark:border-zinc-600 dark:bg-zinc-900"
              >
                {groups.map((g, i) => (
                  <option value={i} key={g.id}>
                    {g.label} · {g.articles.length} 篇新聞 · {g.matches.length} 則議題
                  </option>
                ))}
              </select>
            </label>
            <nav aria-label="切換子事件" className="sticky top-20 hidden max-h-[65vh] space-y-1 self-start overflow-y-auto p-1 md:block">
              <p className={`px-3 pb-1 text-xs ${muted}`}>切換子事件（共 {data.groups.length} 個）</p>
              {groups.map((g, i) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={i === index}
                  onClick={() => {
                    setIndex(i);
                    requestAnimationFrame(() => document.getElementById('evidence-timeline')?.focus());
                  }}
                  className={`block w-full rounded-lg border p-3 text-left ${i === index ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40' : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                >
                  <span className="block font-medium">{g.label}</span>
                  <span className={`text-xs ${muted}`}>
                    {g.articles.length} 篇新聞 · {g.matches.length} 則議題
                  </span>
                </button>
              ))}
            </nav>
          </>
        )}
        <Timeline key={current.id} group={current} />
      </div>
      <p className={`border-t border-zinc-200 pt-2 text-xs leading-relaxed dark:border-zinc-700 ${muted}`}>
        資料來源：
        <SourceLink
          url="https://youtube.observe.tw/"
          label="有影儀表板 youtube.observe.tw"
          className="text-xs whitespace-normal! underline"
        />
        。影片著作權屬原頻道。
      </p>
    </div>
  );
}

function Panel({ threadId }: { threadId: number }) {
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<EvidenceResponse | 'failed' | null>(null);

  useEffect(() => {
    if (!open || result) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 12000);
    fetch(`/event-evidence/${threadId}/`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Evidence unavailable');
        const data: EvidenceResponse = await response.json();
        if (!Array.isArray(data.groups) || !Array.isArray(data.unmatched)) throw new Error('Invalid evidence');
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setResult('failed');
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, result, threadId]);

  const retry = (
    <button
      type="button"
      className={action}
      onClick={() => {
        toggle.current?.focus();
        setResult(null);
      }}
    >
      重新載入
    </button>
  );
  return (
    <section
      id="evidence"
      className="scroll-mt-20 rounded-xl border border-zinc-300 bg-white text-sm wrap-anywhere dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2>
        <button
          type="button"
          ref={toggle}
          aria-expanded={open}
          aria-controls="evidence-results"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800"
        >
          <span className="text-base font-semibold">同一事件，各家新聞與 YouTube 怎麼說？</span>
          <span className={`shrink-0 font-medium ${accent}`}>
            {open ? '收合' : '展開子事件'} <span aria-hidden="true">{open ? '−' : '＋'}</span>
          </span>
        </button>
      </h2>
      <div id="evidence-results" hidden={!open} className="px-4 pb-4">
        {!result ? (
          <p role="status">正在整理新聞與有影議題…</p>
        ) : result === 'failed' ? (
          <p role="alert">暫時無法載入子事件，仍可閱讀本頁原有報導。{retry}</p>
        ) : (
          <EvidenceResults data={result} retry={retry} />
        )}
      </div>
    </section>
  );
}

export default function EventEvidence({ threadId }: { threadId: number }) {
  return <Panel key={threadId} threadId={threadId} />;
}
