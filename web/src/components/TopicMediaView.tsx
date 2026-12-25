import Link from 'next/link';
import { notFound } from 'next/navigation';
import Breadcrumb from '@/components/Breadcrumb';
import FoldToggle, { FoldLabel } from '@/components/FoldToggle';
import MediaIcon from '@/components/MediaIcon';
import MethodLink from '@/components/MethodLink';
import NewsList from '@/components/NewsList';
import SourceLink from '@/components/SourceLink';
import TopicCard, { foldedTopics, kindNoun } from '@/components/TopicCard';
import TopicCheckStatus from '@/components/TopicCheckStatus';
import { count as total } from '@/lib/numbers';
import { fetchTopicMedia, kindCount, type MediaTopic, ofKind, type TopicKind } from '@/lib/pages';
import { pageMetadata } from '@/lib/seo.mts';
import { updatedAtOf } from '@/lib/topic-update.mts';

export async function topicMediaMetadata(media: string, kind: TopicKind) {
  // Match the visible list's request so Next can share its fetch with metadata.
  const data = await fetchTopicMedia(media, 200, kind);
  const noun = kindNoun(kind);
  const title = data ? `${data.title}的${noun}` : noun;
  const hasTopics = data?.topics.some((topic) => ofKind(topic, kind));
  return {
    ...pageMetadata(`/${kind}/${encodeURIComponent(media)}/`, title, `瀏覽${title}，查看原站${noun}入口、相關報導與更新情況。`),
    ...(!hasTopics ? { robots: { index: false, follow: true } } : {}),
  };
}

/** One outlet's 議題 or 專題, child topics indented under their parent. */
export default async function TopicMediaView({ media, kind }: { media: string; kind: TopicKind }) {
  const noun = kindNoun(kind);
  const data = await fetchTopicMedia(media, 200, kind);
  if (!data) notFound();
  const all = data.topics.filter((t) => ofKind(t, kind));
  // Children belong under their parent, even if the API also lists them flat.
  const nestedIds = new Set(all.flatMap((t) => (t.children ?? []).map((c) => c.id)));
  const topics = all.filter((t) => !nestedIds.has(t.id));
  // 已停更 is a 議題 state; a 專題 never "stops".
  const ended = kind === 'topic' ? topics.filter((t) => t.status === 'ended') : [];
  const live = topics.filter((t) => !ended.includes(t));
  // The API sends them most recently updated first, unknown last. What each
  // section means is in the footer notes (TopicMethod outlet).
  const sections = [
    { key: 'recent', label: kind === 'topic' ? '近期更新' : '依最後更新', items: live.filter((t) => updatedAtOf(t)) },
    { key: 'ended', label: '已停更', items: ended },
    { key: 'unknown', label: '更新時間不明', items: live.filter((t) => !updatedAtOf(t)) },
  ].filter((s) => s.items.length);
  const covered = all.filter((t) => t.coverage).length;
  const count = kindCount(data, kind);
  const base = kind === 'feature' ? '/feature/' : '/topic/';
  const folded = foldedTopics(sections.flatMap((s) => s.items));
  const card = (t: MediaTopic) => (
    <TopicCard
      key={t.id}
      topic={t}
      media={data.media}
      mediaTitle={data.title}
      kind={kind}
      folded={folded.has(t.id)}
      nested={
        t.children?.length ? (
          <ul className="mt-1 divide-y divide-zinc-100 border-l-2 border-zinc-200 pl-3 dark:divide-zinc-800 dark:border-zinc-800">
            {t.children.map(card)}
          </ul>
        ) : undefined
      }
    />
  );
  return (
    <div className="space-y-5">
      <Breadcrumb items={[{ href: base, label: kind === 'feature' ? '專題' : '議題表' }]} current={data.title} />
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <MediaIcon media={data.media} title={data.title} size={24} />
          {data.title}的{noun}
        </h1>
        <SourceLink url={data.link} label="官方入口" showUrl className="mt-2" />
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {data.title}官方入口上的{noun}
          {kind === 'feature' && (
            <>
              ，另見
              <Link href={`/topic/${encodeURIComponent(data.media)}/`} className="underline underline-offset-2">
                {data.title}的議題
              </Link>
            </>
          )}{' '}
          <MethodLink className="text-xs" />
        </p>
        <p className="mt-1 text-xs">
          <TopicCheckStatus check={data.check} />
          {count != null && (
            <span className="text-zinc-600 dark:text-zinc-400">
              {' '}
              · 累計追蹤 {total(count)} 個{noun}
            </span>
          )}
          <span className="text-zinc-600 dark:text-zinc-400"> · {covered} 個對應到站內標籤</span>
        </p>
      </div>
      <div className="fold space-y-5">
        {folded.size > 0 && <FoldToggle id="more-topics" label={`顯示其餘 ${folded.size} 個${noun}`} />}
        {sections.map((s) => (
          <section
            key={s.key}
            aria-labelledby={`${s.key}-heading`}
            className={s.items.every((t) => folded.has(t.id)) ? 'fold-rest' : undefined}
          >
            <h2
              id={`${s.key}-heading`}
              className="flex items-baseline gap-2 border-b border-zinc-300 pb-1 font-semibold dark:border-zinc-800"
            >
              {s.label}
              <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{s.items.length} 個</span>
            </h2>
            <NewsList>{s.items.map(card)}</NewsList>
          </section>
        ))}
        {folded.size > 0 && <FoldLabel id="more-topics" rest={folded.size} unit={`個${noun}`} />}
      </div>
      {topics.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">這家媒體目前沒有抓到{noun}。</p>}
    </div>
  );
}
