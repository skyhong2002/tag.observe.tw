'use client';

import Link from 'next/link';
import { useState } from 'react';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { primaryAction, secondaryAction } from '@/lib/action-styles';
import { taipei } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import AdminGate, { adminFetch, note } from '../AdminGate';
import AdminLoad from '../AdminLoad';

type Article = {
  id: number;
  title: string;
  url: string;
  mediaName: string;
  publishedAt: string;
  relations: { kind: 'tagged' | 'retold'; label: string; evidence: string | null; version: string | null; platform: string | null }[];
};
type Result = { articles: Article[]; next: number | null };

export default function TagArticles({ initialTag }: { initialTag: string }) {
  return (
    <AdminGate next={`/admin/tags/?${new URLSearchParams({ view: 'relations', tag: initialTag })}`}>
      <Browser key={initialTag} tag={initialTag} />
    </AdminGate>
  );
}

function Browser({ tag }: { tag: string }) {
  const [before, setBefore] = useState<number | null>(null);
  const path = `/auth/admin/tags/${encodeURIComponent(tag)}/articles${before ? `?before=${before}` : ''}`;
  const { data, error, reload } = useLoad(tag && path, async () => (tag ? adminFetch<Result>(path) : null));
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">標籤與文章的關係</h2>
      <p className={note}>
        「文章標籤」表示文章附有這個標籤；「被轉述」表示開頭轉述此對象的貼文或節目內容，有保留判斷依據的才會列出原句。單有標籤不代表此對象曾發言，也不代表是作者。
      </p>
      <form action="/admin/tags/" className="mt-3 flex flex-wrap gap-2">
        <input type="hidden" name="view" value="relations" />
        <input
          name="tag"
          aria-label="查詢文章關係的標籤"
          defaultValue={tag}
          maxLength={60}
          required
          placeholder="例如 台積電、沈政男"
          className="min-h-9 rounded border border-zinc-300 px-3 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button className={primaryAction} type="submit">
          查詢
        </button>
      </form>
      {tag && (
        <p className={note}>
          目前標籤：{tag} ·{' '}
          <Link className="text-brand-700 underline dark:text-brand-400" href={`/admin/tags/?tag=${encodeURIComponent(tag)}`}>
            編輯共用分類
          </Link>
        </p>
      )}
      {tag && !data && <AdminLoad what={`「${tag}」的文章關係`} error={error} retry={reload} />}
      {data && !data.articles.length && <p className={note}>沒有符合的文章關係。</p>}
      <NewsList className="mt-3">
        {data?.articles.map((a) => (
          <li key={a.id} className="news-row py-3 text-sm">
            <Link className="font-medium hover:underline" href={`/article/${a.id}/`}>
              <Phrases text={a.title} words={[tag]} />
            </Link>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {a.mediaName}　{taipei(a.publishedAt)}
            </p>
            <SourceLink url={a.url} label="原文" showUrl />
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {a.relations.map((r) => (
                <li key={r.kind}>
                  <span className="mr-2 inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">{r.label}</span>
                  {r.platform && <span className="mr-2 text-xs text-zinc-500 dark:text-zinc-400">{r.platform}</span>}
                  {r.evidence && <span className="break-words text-zinc-600 dark:text-zinc-400">{r.evidence}</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </NewsList>
      {data?.next && (
        <button type="button" onClick={() => setBefore(data.next)} className={`${secondaryAction} mt-3`}>
          更早的文章
        </button>
      )}
      {before && (
        <button type="button" onClick={() => setBefore(null)} className="ml-3 mt-3 min-h-9 text-sm underline">
          回到最新
        </button>
      )}
    </section>
  );
}
