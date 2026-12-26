import Link from 'next/link';
import LoadFailure from '@/components/LoadFailure';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import { pageMetadata } from '@/lib/seo.mts';
import { fetchWritingArticles, fetchWritingOverview, share, TITLE_TAG_LABEL, TITLE_TAGS, type TitleTag } from '@/lib/writing';
import { DayPicker, daysQuery, writingDays } from '../DayPicker';
import OutletTable from '../OutletTable';
import WritingList from '../WritingList';

export const revalidate = 300;
export const metadata = pageMetadata(
  '/writing/titles/',
  '標題用詞 · 看寫法',
  '各家媒體標題使用懸念詞（「1事」「原因曝」）、情緒反應詞與攻擊性動詞的比例。',
);

type Query = { days?: string; tag?: string; media?: string; before?: string };

export default async function WritingTitlesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const days = writingDays(query.days);
  const tag: TitleTag = (TITLE_TAGS as readonly string[]).includes(query.tag ?? '') ? (query.tag as TitleTag) : '懸念';
  const media = query.media?.slice(0, 32);
  const [overview, list] = await Promise.all([
    fetchWritingOverview(days),
    fetchWritingArticles({ tag, media, days, limit: 30, before: query.before }),
  ]);
  const keep = { days: days === 30 ? undefined : String(days) };
  const href = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...keep, ...extra }).filter((e): e is [string, string] => !!e[1]));
    return `/writing/titles/${q.size ? `?${q}` : ''}#articles`;
  };
  const totals = overview?.totals;
  const mediaName = overview?.media.find((m) => m.media === media)?.name ?? media;
  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">標題用詞</h1>
        <SectionTabs here="/writing/titles/" query={daysQuery(days)} />
        <div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
            <DayPicker days={days} path="/writing/titles/" params={{ tag: tag === '懸念' ? undefined : tag, media }} />
            <MethodLink />
          </div>
        </div>
      </header>

      {!overview || !totals ? (
        <LoadFailure noindex title="統計暫時無法載入" />
      ) : (
        <>
          <section aria-label="總覽" className="grid gap-3 sm:grid-cols-3 max-sm:gap-1.5">
            {TITLE_TAGS.map((t) => (
              <Link
                key={t}
                href={href({ tag: t, media })}
                aria-current={t === tag ? 'true' : undefined}
                className={`rounded-lg p-4 max-sm:grid max-sm:grid-cols-[4rem_1fr] max-sm:items-center max-sm:gap-x-3 max-sm:p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${t === tag ? 'bg-brand-50 dark:bg-brand-950/40' : ''}`}
              >
                <p className="text-sm font-medium">{TITLE_TAG_LABEL[t].label}</p>
                <p className="mt-1 text-2xl max-sm:row-start-2 max-sm:mt-0 max-sm:text-lg font-semibold tabular-nums">
                  {share(totals.titleTags[t], totals.articles)}
                </p>
                <p className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  {TITLE_TAG_LABEL[t].hint}
                </p>
              </Link>
            ))}
          </section>
          <section aria-labelledby="outlets" className="space-y-3">
            <h2 id="outlets" className="text-lg font-semibold">
              各媒體
            </h2>
            <OutletTable
              caption="各媒體標題用詞的比例"
              path="/writing/titles/"
              query={Object.fromEntries(Object.entries(keep).filter((e): e is [string, string] => !!e[1]))}
              rows={overview.media.map((m) => ({ media: m.media, name: m.name, articles: m.articles, values: m.titleTags }))}
              columns={TITLE_TAGS.map((t) => ({
                key: t,
                label: TITLE_TAG_LABEL[t].label,
                hint: TITLE_TAG_LABEL[t].hint,
                filter: { tag: t },
              }))}
            />
          </section>
        </>
      )}

      <section aria-labelledby="articles" className="space-y-2">
        <h2 id="articles" className="scroll-mt-24 text-lg font-semibold">
          標題含「{TITLE_TAG_LABEL[tag].label}」用詞的報導
        </h2>
        {media && (
          <p className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            <span className="rounded bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">媒體：{mediaName}</span>
            <Link href={href({ tag: tag === '懸念' ? undefined : tag })} className="text-brand-700 hover:underline dark:text-brand-400">
              清除條件
            </Link>
          </p>
        )}
        {list ? (
          <WritingList articles={list.articles} evidence={false} />
        ) : (
          <LoadFailure title="報導清單暫時無法載入" detail="資料來源沒有回應，不代表沒有符合條件的報導。可以重試一次。" />
        )}
        {list?.next && (
          <p className="pt-2 text-sm">
            <Link href={href({ tag, media, before: String(list.next) })} className="text-brand-700 hover:underline dark:text-brand-400">
              更早的報導 →
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
