'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import MediaIcon from '@/components/MediaIcon';
import SuggestInput, { type Suggestion } from '@/components/SuggestInput';
import { primaryAction } from '@/lib/action-styles';
import { attempt } from '@/lib/notice';
import { FOLLOW_NOUN, type Follow, type FollowKind, followHref, follows, setFollow } from '@/lib/reader';
import { suggestJson, typingPause } from '@/lib/suggest-request';
import { button, card, field, Loading } from '../ReaderGate';
import { SuggestionPills } from '../Suggestions';

const KINDS: FollowKind[] = ['tag', 'media', 'journalist', 'event'];

// Outlet names for the box, fetched when the page opens so outlets match as
// soon as they are typed, without a round trip.
const outlets = async () =>
  Object.entries(await suggestJson<Record<string, { title?: string }>>('/api/v1/media')).map(([media, value]) => ({
    media,
    name: value.title ?? media,
  }));
const day = (iso: string) => new Date(iso).toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' });

type Found = Follow & { label: string; hint: string; icon?: string };
const KIND_ORDER: FollowKind[] = ['tag', 'media', 'journalist', 'event'];

/** Everything followable that matches: a few keywords, outlets, journalists and events,
 *  always in that order. Each source shows as soon as it answers (`emit`): outlets at
 *  once from the list already here, the rest after a pause in typing. Rejects when a
 *  source failed, so the box can say its list is not complete. */
async function followSuggestions(typed: string, signal: AbortSignal, emit: (items: Found[]) => void): Promise<Found[]> {
  const needle = typed.toLocaleLowerCase();
  const found: Record<FollowKind, Found[]> = { tag: [], media: [], journalist: [], event: [] };
  const all = () => KIND_ORDER.flatMap((kind) => found[kind]);
  const fill = async <T,>(kind: FollowKind, source: Promise<T>, toItems: (value: T) => Found[]) => {
    const value = await source;
    if (signal.aborted) return;
    found[kind] = toItems(value);
    emit(all());
  };
  const remote = typingPause(signal);
  const ask = async <T,>(path: string) => {
    await remote;
    return suggestJson<T>(path);
  };
  const results = await Promise.allSettled([
    fill('media', outlets(), (list) =>
      list
        .filter((outlet) => outlet.name.toLocaleLowerCase().includes(needle) || outlet.media.includes(needle))
        .slice(0, 3)
        .map((outlet) => ({ kind: 'media' as const, target: outlet.media, label: outlet.name, hint: '媒體', icon: outlet.media })),
    ),
    fill(
      'tag',
      ask<{ tags: Array<{ tag: string; articles: number }> }>(`/api/v1/tags/suggest?${new URLSearchParams({ q: typed })}`),
      (data) =>
        data.tags.slice(0, 4).map((row) => ({
          kind: 'tag' as const,
          target: row.tag,
          label: `#${row.tag}`,
          hint: `標籤 · ${row.articles.toLocaleString('zh-TW')} 篇`,
        })),
    ),
    fill(
      'journalist',
      ask<{ bylines: Array<{ name: string; articles: number; outlets: Array<{ media: string; name: string }> }> }>(
        `/api/v1/bylines?${new URLSearchParams({ q: typed, kind: 'person', hours: '168' })}`,
      ),
      (data) =>
        data.bylines.slice(0, 3).map((entry) => ({
          kind: 'journalist' as const,
          target: entry.name,
          label: entry.name,
          hint: `記者 · ${entry.outlets[0]?.name ?? ''} ${entry.articles.toLocaleString('zh-TW')} 篇`,
          icon: entry.outlets[0]?.media,
        })),
    ),
    fill(
      'event',
      ask<{ threads: Array<{ id: number; tags: string[]; lastTime: string }> }>(
        `/api/v1/events/threads/suggest?${new URLSearchParams({ q: typed, limit: '3' })}`,
      ),
      (data) =>
        data.threads.map((thread) => ({
          kind: 'event' as const,
          target: String(thread.id),
          label: thread.tags.join('、'),
          hint: `事件 · ${day(thread.lastTime)}`,
        })),
    ),
  ]);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
  return all();
}

// Everything the reader follows, by kind, with a way to stop following, a box
// that finds anything followable (keywords, outlets, journalists, events; picking
// one follows it at once, Enter alone follows the text as a tag), and suggested capsules to follow with one click.
export default function Following() {
  const { value: list, error, reload } = follows.useLoad();
  const [text, setText] = useState('');
  const [found, setFound] = useState(new Map<string, Follow>());
  const followedKey = (list ?? []).map((f) => `${f.kind}:${f.target}`).join('|');
  useEffect(() => {
    // Asked again, and any failure told, once the reader types.
    outlets().catch(() => {});
  }, []);
  const suggest = useCallback(
    async (typed: string, signal: AbortSignal, partial: (items: Suggestion[]) => void): Promise<Suggestion[]> => {
      const followed = new Set(followedKey.split('|'));
      const show = (items: Found[]) => {
        setFound(new Map(items.map((item) => [`${item.kind}:${item.target}`, { kind: item.kind, target: item.target }])));
        return items.map((item) => {
          const key = `${item.kind}:${item.target}`;
          return {
            key,
            label: item.label,
            hint: followed.has(key) ? `已追蹤 · ${item.hint}` : item.hint,
            icon: item.icon ? <MediaIcon media={item.icon} size={14} /> : undefined,
          };
        });
      };
      return show(await followSuggestions(typed, signal, (items) => partial(show(items))));
    },
    [followedKey],
  );
  if (list === undefined && error)
    return error.status === 401 ? null : <ErrorState inline title="追蹤清單暫時無法載入" error={error} retry={reload} />;
  if (list === undefined) return <Loading />;
  const run = (follow: Follow, on: boolean) => {
    const name = follow.label ?? follow.target;
    return attempt(`follow:${follow.kind}:${follow.target}`, on ? `沒有追蹤「${name}」` : `沒有取消追蹤「${name}」`, () =>
      setFollow(follow, on),
    );
  };
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (text.trim() && (await run({ kind: 'tag', target: text.trim() }, true))) setText('');
        }}
      >
        <SuggestInput
          value={text}
          onValueChange={setText}
          suggest={suggest}
          limit={13}
          onPick={async (item) => {
            const follow = found.get(item.key);
            if (follow && (await run(follow, true))) setText('');
          }}
          wrapperClassName="w-full max-w-md"
          maxLength={60}
          placeholder="搜尋標籤、媒體、記者或事件"
          aria-label="搜尋要追蹤的標籤、媒體、記者或事件"
          className={`${field} w-full`}
        />
        <button type="submit" className={primaryAction} disabled={!text.trim()}>
          追蹤為標籤
        </button>
      </form>
      <SuggestionPills />
      {!list?.length && (
        <EmptyState title="還沒有追蹤任何東西" actions={[{ href: '/ranking/', label: '看熱門關鍵字' }]}>
          <p>點上面的推薦或搜尋一個，也可以在標籤、媒體、記者、事件頁按「追蹤」。</p>
        </EmptyState>
      )}
      {KINDS.map((kind) => {
        const ofKind = (list ?? []).filter((f) => f.kind === kind);
        return ofKind.length ? (
          <section key={kind}>
            <h2 className="font-semibold">
              {FOLLOW_NOUN[kind]}
              <span className="ml-2 text-sm font-normal text-zinc-600 dark:text-zinc-400">{ofKind.length}</span>
            </h2>
            <ul className={`${card} mt-2 divide-y divide-zinc-200 dark:divide-zinc-800`}>
              {ofKind.map((f) => (
                <li key={f.target} className="flex items-center justify-between gap-3 px-3 py-2">
                  <Link href={followHref(f)} className="min-w-0 hover:underline">
                    {kind === 'tag' ? (
                      `#${f.target}`
                    ) : kind === 'event' ? (
                      // An event is named by its keywords when the follow kept them; the number is only a fallback.
                      f.label ? (
                        <>
                          {f.label}
                          <span className="ml-2 text-xs text-zinc-600 dark:text-zinc-400">事件 #{f.target}</span>
                        </>
                      ) : (
                        `事件 #${f.target}`
                      )
                    ) : (
                      (f.label ?? f.target)
                    )}
                  </Link>
                  <button type="button" className={button} onClick={() => run(f, false)}>
                    取消追蹤
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}
