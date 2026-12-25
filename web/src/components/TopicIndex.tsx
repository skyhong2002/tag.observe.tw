import Link from 'next/link';
import { filterChipClass } from '@/components/FilterChips';
import FoldToggle, { FoldLabel } from '@/components/FoldToggle';
import FormSuggestInput from '@/components/FormSuggestInput';
import LoadFailure from '@/components/LoadFailure';
import MediaIcon from '@/components/MediaIcon';
import MediaSidebar from '@/components/MediaSidebar';
import MethodLink from '@/components/MethodLink';
import { TopicMethod } from '@/components/MethodNotes';
import NewsList from '@/components/NewsList';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import SectionTabs from '@/components/SectionTabs';
import TopicCard, { foldedTopics, kindNoun, topicHref, topicMediaHref } from '@/components/TopicCard';
import TopicCheckStatus from '@/components/TopicCheckStatus';
import { secondaryAction } from '@/lib/action-styles';
import { count } from '@/lib/numbers';
import {
  type FeedTopic,
  fetchTopicSearch,
  fetchTopics,
  kindCount,
  ofKind,
  PageDataError,
  type TopicKind,
  type TopicMedia,
  type TopicSearch,
  type TopicTagCount,
} from '@/lib/pages';
import { taipeiDayLabel as taipeiDate } from '@/lib/taipei-time';
import { gapLabel, kindLine, raceRounds, raceSummary, statusLine } from '@/lib/topic-race.mts';
import { groupByUpdate, updatedAtOf } from '@/lib/topic-update.mts';

const unknownUpdate = '更新時間不明（本站收錄前已發布）';

export type TopicIndexParams = { tag?: string | string[]; q?: string | string[] };
const param = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 50) || undefined;

/** The 議題表 (/topic/) and 專題 (/feature/) index: one layout, two kinds.
 *  A keyword (?tag=) or title filter (?q=) stays within that page’s kind. Old ?coverage= / ?backlog= links are ignored. */
// The footer's method notes (@notes/topic, @notes/feature) quote these counts; the
// requests match the page's own, so they are fetched once per render.
async function topicData(kind: TopicKind, searchParams: TopicIndexParams) {
  const tag = param(searchParams.tag);
  const q = param(searchParams.q);
  const [data, found] = await Promise.all([fetchTopics(120, kind), tag || q ? fetchTopicSearch({ tag, q, kind }) : null]);
  // Outlets with none of this kind yet (only known once the API sends counts).
  const media = (data?.media ?? []).filter((m) => kindCount(m, kind) !== 0);
  const tagCounts = data?.tags ?? found?.tags ?? [];
  return { tag, q, data, found, media, tagCounts };
}

export async function TopicNotes({ kind, searchParams }: { kind: TopicKind; searchParams: TopicIndexParams }) {
  const { data, media, tagCounts } = await topicData(kind, searchParams);
  return <TopicMethod kind={kind} mediaCount={data ? media.length : null} tagCount={tagCounts.length} />;
}

export default async function TopicIndex({ kind, searchParams }: { kind: TopicKind; searchParams: TopicIndexParams }) {
  const noun = kindNoun(kind);
  const base = kind === 'feature' ? '/feature/' : '/topic/';
  const { tag, q, data, found, media, tagCounts } = await topicData(kind, searchParams);
  // Nothing at all came back: the segment's error.tsx, not a page that says there is nothing.
  if (!data && !found) throw new PageDataError(`The ${kind} index`);
  // Older API builds have no merged feed; fall back to each outlet's latest.
  const feed: FeedTopic[] = (
    data?.feed ?? (data?.media ?? []).flatMap((m) => (m.latest ? [{ ...m.latest, media: m.media, mediaTitle: m.title, icon: m.icon }] : []))
  ).filter((t) => ofKind(t, kind) && t.status !== 'ended');
  // The API sends the feed most recently updated first.
  const groups = groupByUpdate(feed, new Date());
  const folded = foldedTopics(groups.flatMap((g) => g.items));
  const tagHref = (t: string) => `${base}?${new URLSearchParams({ tag: t })}`;
  return (
    <div className="space-y-5">
      {/* A keyword filter stays within its kind, so the tabs drop it. */}
      <SectionTabs here={kind === 'topic' ? '/topic/' : '/feature/'} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{kind === 'feature' ? '專題' : '議題表'}</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {kind === 'feature' ? '媒體一次做完的新聞包：長文、互動網頁或整套系列。' : '媒體為發展中的新聞開的專頁，有新報導就持續加進去。'}{' '}
          <MethodLink className="text-xs" />
        </p>
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-8">
        <MediaSidebar label={data ? `依媒體瀏覽（${media.length} 家）` : '依媒體瀏覽'}>
          {data ? <MediaList media={media} kind={kind} /> : <LoadFailure title="媒體清單暫時無法載入" />}
        </MediaSidebar>
        <div className="mt-5 min-w-0 space-y-6 lg:col-start-1 lg:row-start-1 lg:mt-0">
          <KeywordBar
            kind={kind}
            // The chosen keyword counts what is listed under it, so the chip and the list cannot disagree.
            tags={tagCounts.map((t) => (t.tag === tag && !q && found ? { ...t, [kind]: stillUpdating(found.topics) } : t))}
            active={tag}
            q={q}
            base={base}
            tagHref={tagHref}
          />
          {tag || q ? (
            <SearchResults kind={kind} found={found} tag={tag} q={q} />
          ) : (
            <div className="fold space-y-6">
              {folded.size > 0 && <FoldToggle id="more-topics" label={`顯示其餘 ${folded.size} 個${noun}`} />}
              {groups.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">目前沒有最近更新的{noun}。</p>}
              {groups.map((g) => (
                <section
                  key={g.key}
                  aria-labelledby={`group-${g.key}`}
                  className={g.items.every((t) => folded.has(t.id)) ? 'fold-rest' : undefined}
                >
                  <h2
                    id={`group-${g.key}`}
                    className="flex items-baseline gap-2 border-b border-zinc-300 pb-1 font-semibold dark:border-zinc-800"
                  >
                    {g.key === 'unknown' ? unknownUpdate : g.label}
                    <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{g.items.length} 個</span>
                  </h2>
                  <NewsList>
                    {g.items.map((t) => (
                      <TopicCard
                        key={t.id}
                        topic={t}
                        media={t.media}
                        mediaTitle={t.mediaTitle}
                        showMedia
                        kind={kind}
                        href={topicHref(t.media, t.id, kind)}
                        folded={folded.has(t.id)}
                      />
                    ))}
                  </NewsList>
                </section>
              ))}
              {folded.size > 0 && <FoldLabel id="more-topics" rest={folded.size} unit={`個${noun}`} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** The number on a keyword: topics still being updated. A 專題 never "stops", so all of them count. */
const stillUpdating = (topics: FeedTopic[]) => topics.filter((t) => t.status !== 'ended').length;

const SHOWN_TAGS = 12;
/** Keywords and title search for the current kind. */
function KeywordBar({
  kind,
  tags,
  active,
  q,
  base,
  tagHref,
}: {
  kind: TopicKind;
  tags: TopicTagCount[];
  active?: string;
  q?: string;
  base: string;
  tagHref: (tag: string) => string;
}) {
  // A tag from the URL that is not among the common ones still shows as selected.
  const chips: Array<Pick<TopicTagCount, 'tag'> & Partial<TopicTagCount>> =
    active && !tags.some((t) => t.tag === active) ? [{ tag: active }, ...tags] : tags;
  // Two or three rows; the rest folded so the list does not fill a phone screen.
  const shown = chips.slice(0, SHOWN_TAGS);
  const more = chips.slice(SHOWN_TAGS);
  const chip = (t: (typeof chips)[number]) => {
    const on = t.tag === active;
    return (
      <li key={t.tag}>
        <Link
          prefetch={false}
          href={on ? base : tagHref(t.tag)}
          aria-current={on ? 'page' : undefined}
          title={kind === 'topic' ? `${t[kind]} 個仍在更新的議題` : `${t[kind]} 個專題`}
          className={`inline-flex items-baseline gap-1 ${filterChipClass(on)}`}
        >
          {t.tag}
          {t[kind] != null && <span className={`text-xs ${on ? 'text-white' : 'text-zinc-600 dark:text-zinc-400'}`}>{t[kind]}</span>}
        </Link>
      </li>
    );
  };
  return (
    <section aria-label={`${kindNoun(kind)}關鍵字與搜尋`} className="space-y-2">
      {(active || q) && (
        <div className="text-right">
          <Link href={base} className="text-xs text-zinc-600 hover:underline dark:text-zinc-400">
            清除篩選 ×
          </Link>
        </div>
      )}
      {chips.length > 0 && (
        <PhoneDisclosure label={active ? `關鍵字 · ${active}` : `依關鍵字瀏覽（${chips.length}）`}>
          <p className="mb-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            依關鍵字瀏覽，數字是{kind === 'topic' ? '仍在更新的議題數' : '專題數'}
          </p>
          {shown.length > 0 && <ul className="flex flex-wrap gap-1.5 text-xs">{shown.map(chip)}</ul>}
          {more.length > 0 && (
            <details open={more.some((t) => t.tag === active)} className="text-xs">
              <summary className="cursor-pointer text-zinc-600 hover:text-brand-700 dark:text-zinc-400">
                更多關鍵字（{more.length}）
              </summary>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">{more.map(chip)}</ul>
            </details>
          )}
        </PhoneDisclosure>
      )}
      <form action={base} className="flex max-w-md gap-2">
        {active && <input type="hidden" name="tag" value={active} />}
        <FormSuggestInput
          key={q ?? ''}
          source={{ kind: 'topics', topicKind: kind }}
          name="q"
          defaultValue={q ?? ''}
          maxLength={50}
          aria-label={`搜尋${kindNoun(kind)}名稱`}
          placeholder={`搜尋${kindNoun(kind)}名稱`}
          wrapperClassName="min-w-0 flex-1"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-transparent px-3 text-sm dark:border-zinc-700"
        />
        <button type="submit" className={secondaryAction}>
          搜尋
        </button>
      </form>
    </section>
  );
}

const KIND_BADGE: Record<TopicKind, string> = {
  topic: 'border-brand-300 text-brand-700 dark:border-brand-800 dark:text-brand-300',
  feature: 'border-zinc-300 text-zinc-800 dark:border-zinc-800 dark:text-zinc-300',
};

/** The current kind for a keyword or title filter: for a keyword, outlets in the order
 *  they opened one (TagRace); for a title filter alone, one block per outlet (the API sends them grouped). */
function SearchResults({ found, tag, q, kind }: { found: TopicSearch | null; tag?: string; q?: string; kind: TopicKind }) {
  if (!found)
    return (
      <LoadFailure noindex title="篩選結果暫時無法載入" detail={`資料來源沒有回應，不代表沒有符合的${kindNoun(kind)}。可以重試一次。`} />
    );
  const label = [tag && `「${tag}」`, q && `名稱含「${q}」`].filter(Boolean).join('、');
  const ended = found.topics.length - stillUpdating(found.topics);
  const outlets: Array<{ media: string; title: string; items: FeedTopic[] }> = [];
  for (const t of found.topics) {
    const last = outlets.at(-1);
    if (last?.media === t.media) last.items.push(t);
    else outlets.push({ media: t.media, title: t.mediaTitle, items: [t] });
  }
  return (
    <section aria-labelledby="results-heading" className="space-y-4">
      <div>
        <h2 id="results-heading" className="font-semibold">
          {label}
        </h2>
        <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
          {found.total
            ? `${count(found.mediaCount)} 家媒體的 ${count(found.counts[kind])} 個${kindNoun(kind)}`
            : `沒有符合的${kindNoun(kind)}。`}
          {found.topics.length < found.total && `，列出前 ${count(found.topics.length)} 個`}
          {/* The keyword's own number leaves the stopped ones out: say how many the list adds. */}
          {ended > 0 &&
            (tag && !q
              ? `，其中 ${count(ended)} 個已停更（關鍵字旁的數字只算仍在更新的 ${count(found.topics.length - ended)} 個）`
              : `，其中 ${count(ended)} 個已停更`)}
          {tag && (
            <>
              {' · '}
              <Link
                prefetch={false}
                href={`/tag/${encodeURIComponent(tag)}`}
                className="text-brand-700 hover:underline dark:text-brand-400"
              >
                看「{tag}」的報導
              </Link>
            </>
          )}
        </p>
      </div>
      {tag ? (
        <TagRace topics={found.topics} />
      ) : (
        outlets.map((o) => (
          <section key={o.media} aria-label={o.title}>
            <h3 className="flex items-center gap-1.5 border-b border-zinc-300 pb-1 text-sm font-semibold dark:border-zinc-800">
              <MediaIcon media={o.media} title={o.title} />
              {o.title}
              <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{o.items.length} 個</span>
            </h3>
            <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {o.items.map((t) => {
                const k = t.kind ?? 'topic';
                const updated = updatedAtOf(t);
                return (
                  <li key={t.id} className="flex items-baseline gap-2 py-1.5">
                    <span className={`shrink-0 rounded border px-1 text-xs leading-4 ${KIND_BADGE[k]}`}>{kindNoun(k)}</span>
                    <span className="min-w-0 flex-1">
                      <Link prefetch={false} href={topicHref(t.media, t.id, k)} className="hover:underline">
                        {t.title}
                      </Link>
                      <span className="ml-2 whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400">
                        {updated ? `最後更新 ${taipeiDate(updated)}` : unknownUpdate}
                        {t.status === 'ended' && ' · 已停更'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </section>
  );
}

const STATUS_BADGE = {
  active: 'border-zinc-300 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300',
  ended: 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400',
};

/** A keyword across outlets: who opened a 議題/專題 for it first, which kind
 *  each made, and whose 議題 is still updating. One row per outlet, its items
 *  (and their names) under it. */
function TagRace({ topics }: { topics: FeedTopic[] }) {
  if (!topics.length) return null;
  const rounds = raceRounds(topics);
  const dated = rounds.filter((r) => r.start);
  // Headings only when there is more than one list to tell apart.
  const roundLabel = (r: (typeof rounds)[number]) =>
    !r.start
      ? '開始時間不明（本站收錄前已發布）'
      : dated.length === 1
        ? `${taipeiDate(r.start)} 起`
        : r === dated.at(-1)
          ? `最近一輪（${taipeiDate(r.start)} 起）`
          : `較早一輪（${taipeiDate(r.start)}–${taipeiDate(r.end ?? r.start)}）`;
  const summary = raceSummary(topics);
  const status = statusLine(summary);
  return (
    <div className="space-y-4">
      <ul className="space-y-0.5 text-sm text-zinc-700 dark:text-zinc-300">
        <li>{kindLine(summary)}</li>
        {status && <li>{status}</li>}
      </ul>
      {rounds.map((r) => (
        <section key={r.start ?? 'undated'} aria-label={rounds.length > 1 ? roundLabel(r) : undefined}>
          {rounds.length > 1 && <h3 className="mb-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400">{roundLabel(r)}</h3>}
          <ol className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {r.outlets.map((o, i) => {
              const gap = r.outlets.length > 1 ? gapLabel(o.gapDays, i) : null;
              return (
                <li key={o.media} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-400" aria-hidden>
                      {o.start ? i + 1 : ''}
                    </span>
                    <Link
                      prefetch={false}
                      href={topicMediaHref(o.media, o.items[0].kind ?? 'topic')}
                      className="flex min-w-0 items-center gap-1.5 font-semibold hover:underline"
                    >
                      <MediaIcon media={o.media} title={o.mediaTitle} />
                      <span className="truncate">{o.mediaTitle}</span>
                    </Link>
                    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400">
                      {o.start ? (
                        <>
                          <time dateTime={o.start}>{taipeiDate(o.start)} 開始</time>
                          {gap && (
                            <span
                              className={`rounded px-1 leading-4 ${
                                i === 0
                                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300'
                                  : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                              }`}
                            >
                              {gap}
                            </span>
                          )}
                        </>
                      ) : (
                        '本站收錄前已發布'
                      )}
                    </span>
                  </div>
                  <ul className="mt-1 space-y-1 pl-7 text-sm">
                    {o.items.map((t) => {
                      const k = t.kind ?? 'topic';
                      const st = t.status === 'ended' ? 'ended' : 'active';
                      const updated = updatedAtOf(t);
                      return (
                        <li key={t.id} className="flex items-baseline gap-2">
                          <span className={`shrink-0 rounded border px-1 text-xs leading-4 ${KIND_BADGE[k]}`}>{kindNoun(k)}</span>
                          <span className="min-w-0 flex-1">
                            <Link prefetch={false} href={topicHref(t.media, t.id, k)} className="hover:underline">
                              {t.title}
                            </Link>
                            <span className="ml-2 inline-flex flex-wrap items-baseline gap-x-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                              {o.items.length > 1 && t.start && <span>{taipeiDate(t.start)} 開始</span>}
                              {k === 'topic' && (
                                <span className={`rounded border px-1 text-xs leading-4 ${STATUS_BADGE[st]}`}>
                                  {st === 'ended' ? '已停更' : '進行中'}
                                </span>
                              )}
                              {k === 'topic' && updated && <span>最後更新 {taipeiDate(updated)}</span>}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function MediaList({ media, kind }: { media: TopicMedia[]; kind: TopicKind }) {
  return (
    <nav aria-label="依媒體瀏覽" className="rounded-xl border border-zinc-200 p-3 text-sm sm:col-span-2 dark:border-zinc-800">
      <h2 className="font-semibold">依媒體瀏覽</h2>
      <ul className="mt-2 max-h-[70vh] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
        {media.map((m) => {
          const problem = !m.check || m.check.stale || m.check.status === 'failed' || m.check.status === 'partial';
          const count = kindCount(m, kind);
          return (
            <li key={m.media}>
              <Link prefetch={false} href={topicMediaHref(m.media, kind)} className="flex items-center gap-2 py-1.5 hover:underline">
                <MediaIcon media={m.media} title={m.title} />
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
                {count != null && <span className="text-xs text-zinc-600 dark:text-zinc-400">{count}</span>}
                <span className={`h-2 w-2 shrink-0 rounded-full ${problem ? 'bg-amber-500' : 'bg-zinc-500'}`} aria-hidden />{' '}
                <span className="text-xs">{problem ? '待查' : '正常'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <details className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
        <summary className="cursor-pointer">更新狀態詳情</summary>
        <ul className="mt-2 space-y-1">
          {media.map((m) => (
            <li key={m.media}>
              <a href={m.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                {m.title} ↗
              </a>{' '}
              <TopicCheckStatus check={m.check} />
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}
