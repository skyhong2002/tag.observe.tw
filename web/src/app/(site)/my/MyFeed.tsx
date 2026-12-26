'use client';

import Link from 'next/link';
import { useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import EventId from '@/components/EventId';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SaveButton from '@/components/reader/SaveButton';
import SourceLink from '@/components/SourceLink';
import { quietAction } from '@/lib/action-styles';
import { attempt, notify } from '@/lib/notice';
import { count } from '@/lib/numbers';
import { type Follow, followHref, prefs, readerFetch, setHiddenMedia, when } from '@/lib/reader';
import { useLoad } from '@/lib/use-load';
import { card, Loading, note } from './ReaderGate';
import { OtherSideReports, useSuggestions } from './Suggestions';

type FeedArticle = {
  id: number;
  media: string;
  mediaTitle: string;
  title: string;
  url: string;
  publishedAt: string;
  tags: string[];
  matched: Follow[];
};
type FeedEvent = {
  id: number;
  title: string;
  tags: string[];
  firstTime: string;
  lastTime: string;
  active: boolean;
  headlines: Array<{ title: string; url: string; media: string; mediaTitle: string }>;
};
type Feed = { days: number; follows: Follow[]; articles: FeedArticle[]; events: FeedEvent[] };

const label = (f: Follow, a?: FeedArticle) =>
  f.kind === 'tag'
    ? `#${f.target}`
    : f.kind === 'media'
      ? (a?.mediaTitle ?? f.target)
      : f.kind === 'journalist'
        ? `記者 ${f.target}`
        : `事件 ${f.target}`;

// 我的動態: the last week from everything the reader follows (GET /auth/me/feed).
export default function MyFeed() {
  const { data: feed, error, reload } = useLoad('feed', () => readerFetch<Feed>('/auth/me/feed'));
  const { data: suggestions } = useSuggestions();
  const [hiding, setHiding] = useState('');
  const hidden = new Set(prefs.useValue()?.hiddenMedia ?? []);
  // An expired session is explained by the card above (ReaderGate).
  if (!feed && error) return error.status === 401 ? null : <ErrorState inline title="我的動態暫時無法載入" error={error} retry={reload} />;
  if (!feed) return <Loading />;
  if (!feed.follows.length)
    return (
      <EmptyState title="還沒有追蹤任何東西" actions={[{ href: '/my/following/', label: '挑幾個開始追蹤' }]}>
        <p>追蹤標籤、媒體、記者或事件後，它們最近的報導會集中在這裡。</p>
      </EmptyState>
    );
  const show = async (media: string) => {
    await setHiddenMedia(media, false);
    await reload();
  };
  const hide = async ({ media, mediaTitle }: FeedArticle) => {
    const key = `hide:${media}`;
    setHiding(media);
    if (await attempt(key, `沒有隱藏${mediaTitle}`, () => setHiddenMedia(media, true))) {
      notify({
        key,
        tone: 'info',
        text: `已隱藏${mediaTitle}，動態與私人 RSS 都不再顯示。`,
        action: { label: '復原', run: () => show(media) },
      });
      await reload();
    }
    setHiding('');
  };
  const articles = feed.articles.filter((a) => !hidden.has(a.media));
  return (
    <div className="space-y-8">
      {error && error.status !== 401 && <ErrorState inline title="沒有更新成功，下面是稍早的內容" error={error} retry={reload} />}
      {feed.events.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">追蹤的事件</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {feed.events.map((e) => (
              <li key={e.id} className={`${card} pt-3`}>
                <p className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className={`h-2 w-2 rounded-full ${e.active ? 'bg-zinc-500' : 'bg-zinc-400'}`} aria-hidden="true" />
                  {e.active ? '進行中' : '已沉寂'} · 最近更新 {when(e.lastTime)}
                </p>
                <EventId id={e.id} tags={e.tags} className="mt-1 block" />
                <Link href={`/eve/${e.id}/`} className="block font-medium hover:underline">
                  <Phrases text={e.title} words={e.tags} />
                </Link>
                <ul className="mt-2 space-y-1">
                  {e.headlines.slice(1).map((h) => (
                    <li key={h.url} className="text-xs text-zinc-600 dark:text-zinc-400">
                      【{h.mediaTitle}】<Phrases text={h.title} words={e.tags} />
                      <div>
                        <SourceLink url={h.url} showUrl />
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="text-lg font-semibold">
          近 {feed.days} 天的報導
          <span className="ml-2 text-sm font-normal text-zinc-600 dark:text-zinc-400">{count(articles.length)} 篇</span>
        </h2>
        {!articles.length ? (
          <p className={note}>
            這段期間沒有符合追蹤條件的報導。
            {feed.articles.length > 0 && '有報導的媒體都被你隱藏了，可以到設定取消。'}
            <Link href="/my/following/" className="ml-1 text-brand-700 underline dark:text-brand-400">
              多追蹤幾個
            </Link>
          </p>
        ) : (
          <NewsList className="mt-3 text-sm">
            {articles.map((a) => (
              <li key={a.id} className="news-row py-2.5">
                <p className="news-meta flex flex-wrap items-center gap-x-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <Link href={`/media/${encodeURIComponent(a.media)}/`} className="font-medium hover:underline">
                    {a.mediaTitle}
                  </Link>
                  <time dateTime={a.publishedAt}>{when(a.publishedAt)}</time>
                  {a.matched.map((f) => (
                    <Link key={`${f.kind}:${f.target}`} href={followHref(f)} className="hover:text-brand-700 hover:underline">
                      {label(f, a)}
                    </Link>
                  ))}
                </p>
                <h3 className="text-base font-medium leading-6">
                  <Link href={`/article/${a.id}/`} className="news-headline block hover:underline">
                    <Phrases text={a.title} words={a.tags} />
                  </Link>
                </h3>
                <div className="flex items-center justify-between gap-x-3 max-sm:flex-wrap">
                  <span className="min-w-0">
                    <SourceLink url={a.url} showUrl />
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <SaveButton kind="article" id={a.id} className="!min-h-7 !px-2 !text-xs pointer-coarse:!min-h-11" />
                    <button
                      type="button"
                      disabled={hiding !== ''}
                      onClick={() => hide(a)}
                      title={`我的動態與私人 RSS 不再顯示${a.mediaTitle}（可在設定取消）`}
                      className={quietAction}
                    >
                      {hiding === a.media ? '隱藏中…' : '隱藏這家'}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </NewsList>
        )}
      </section>
      {suggestions?.reading?.otherSide && <OtherSideReports other={suggestions.reading.otherSide} />}
    </div>
  );
}
